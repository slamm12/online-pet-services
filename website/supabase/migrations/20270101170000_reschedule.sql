-- Rescheduling: customers move their own visit, or ask the shop first. Owners and staff can move any visit.

alter table public.branches add column moves text not null default 'auto' check (moves in ('auto', 'approve'));

-- The new time a customer asked for. Both times are kept until the shop answers.
alter table public.visits
  add column ask_starts_at timestamptz,
  add column ask_ends_at timestamptz,
  add column ask_busy_until timestamptz,
  add constraint visits_ask_check check (num_nulls(ask_starts_at, ask_ends_at, ask_busy_until) in (0, 3)
    and (ask_starts_at is null or (ask_ends_at > ask_starts_at and ask_busy_until >= ask_ends_at)));
create index on public.visits (branch_id, ask_starts_at) where ask_starts_at is not null;

alter table public.emails drop constraint emails_kind_check,
  add constraint emails_kind_check check (kind in ('booked', 'shop_new', 'late', 'cancelled', 'reminder', 'moved', 'shop_moved', 'shop_ask', 'move_declined'));

-- Now also counts the times customers asked for.
create or replace function private.has_room(p_branch uuid, p_from timestamptz, p_to timestamptz, p_skip uuid default null) returns boolean
language sql stable set search_path = '' as $$
  with near as (
    select v.id, v.starts_at, v.busy_until from public.visits v
    where v.branch_id = p_branch and v.starts_at < p_to and v.busy_until > p_from
      and v.id is distinct from p_skip and private.takes_place(v.status, v.hold_until)
    union all
    select v.id, v.ask_starts_at, v.ask_busy_until from public.visits v
    where v.branch_id = p_branch and v.ask_starts_at is not null and v.ask_starts_at < p_to and v.ask_busy_until > p_from
      and v.id is distinct from p_skip and v.status = 'booked'
  ), moments as (
    select p_from as at union select n.starts_at from near n where n.starts_at > p_from
  )
  select not exists (
    select 1 from moments m
    where (select count(distinct n.id) from near n where n.starts_at <= m.at and n.busy_until > m.at)
      >= (select b.capacity from public.branches b where b.id = p_branch)
  )
$$;

create or replace function private.guard_visit() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_time boolean := private.takes_place(new.status, new.hold_until);
  v_ask boolean;
begin
  -- Only a booked visit can wait for an answer about a new time.
  if new.status <> 'booked' then
    new.ask_starts_at := null; new.ask_ends_at := null; new.ask_busy_until := null;
  end if;
  v_ask := new.ask_starts_at is not null;
  if tg_op = 'UPDATE' and private.takes_place(old.status, old.hold_until) and new.branch_id = old.branch_id then
    v_time := v_time and (new.starts_at, new.busy_until) is distinct from (old.starts_at, old.busy_until);
    v_ask := v_ask and (new.ask_starts_at, new.ask_busy_until) is distinct from (old.ask_starts_at, old.ask_busy_until);
  end if;
  if not (v_time or v_ask) then return new; end if;
  perform 1 from public.branches b where b.id = new.branch_id for update;
  if (v_time and not private.has_room(new.branch_id, new.starts_at, new.busy_until, new.id))
     or (v_ask and not private.has_room(new.branch_id, new.ask_starts_at, new.ask_busy_until, new.id)) then
    raise exception 'time_taken';
  end if;
  return new;
end $$;

-- The same as before, and it can leave out the visit that is being moved.
drop function private.open_times(uuid, int, date, date, boolean);
create function private.open_times(p_branch uuid, p_minutes int, p_from date, p_to date, p_staff boolean, p_skip uuid default null) returns setof timestamptz
language sql stable set search_path = '' as $$
  select t.starts
  from public.branches b
  cross join lateral generate_series(
    greatest(p_from, (now() at time zone 'Asia/Manila')::date)::timestamp,
    least(p_to, (now() at time zone 'Asia/Manila')::date + case when p_staff then 365 else b.ahead_days end)::timestamp,
    interval '1 day') d(day)
  cross join lateral private.hours_on(b.id, d.day::date) h
  cross join lateral generate_series(h.opens, h.closes - p_minutes, 30) m(minute)
  cross join lateral (select (d.day + make_interval(mins => m.minute)) at time zone 'Asia/Manila' as starts) t
  where b.id = p_branch
    and t.starts >= now() + case when p_staff then interval '-30 minutes' else make_interval(hours => b.lead_hours) end
    and not private.is_blocked(b.id, t.starts, t.starts + make_interval(mins => p_minutes))
    and private.has_room(b.id, t.starts, t.starts + make_interval(mins => p_minutes + b.clean_minutes), p_skip)
  order by t.starts
$$;

-- ---------- helpers ----------

create function private.times_for(p_visit public.visits, p_from date, p_to date, p_staff boolean) returns setof timestamptz
language sql stable set search_path = '' as $$
  select t from private.open_times(p_visit.branch_id, (extract(epoch from p_visit.ends_at - p_visit.starts_at) / 60)::int, p_from, p_to, p_staff, p_visit.id) t
  where t <> p_visit.starts_at or p_visit.status <> 'booked'
$$;

-- Waits for anyone else booking this branch, then checks that the new time is still open.
create function private.check_time(p_visit public.visits, p_start timestamptz, p_staff boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare v_day date := (p_start at time zone 'Asia/Manila')::date;
begin
  perform 1 from public.branches b where b.id = p_visit.branch_id for update;
  if not exists (select 1 from private.times_for(p_visit, v_day, v_day, p_staff) t where t = p_start) then raise exception 'time_taken'; end if;
end $$;

-- Queues an email about one visit. The same news can happen twice, so the time is part of the key.
create function private.tell(p_visit public.visits, p_kind text) returns void
language sql security definer set search_path = '' as $$
  insert into public.emails (booking_id, visit_id, kind, recipient, once_key)
  select b.id, p_visit.id, p_kind, x.recipient, p_kind || ':' || p_visit.id || ':' || extract(epoch from clock_timestamp())
  from public.bookings b join public.branches r on r.id = b.branch_id
  cross join lateral (select case when p_kind like 'shop%' then r.notice_email else b.customer_email end as recipient) x
  where b.id = p_visit.booking_id and x.recipient <> ''
$$;

create function private.move_visit(p_visit public.visits, p_start timestamptz) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update public.visits v set status = 'booked', hold_until = null, starts_at = p_start, ends_at = p_start + (v.ends_at - v.starts_at), busy_until = p_start + (v.busy_until - v.starts_at),
    ask_starts_at = null, ask_ends_at = null, ask_busy_until = null where v.id = p_visit.id;
  -- A reminder about the old time must not go out.
  update public.emails e set status = 'failed', error = 'The visit was rescheduled' where e.visit_id = p_visit.id and e.kind = 'reminder' and e.status = 'waiting';
  perform private.tell(p_visit, 'moved');
end $$;

-- ---------- customers, called by the website's server with the secret of the booking link ----------

create function private.my_visit(p_token text, p_visit uuid) returns public.visits
language plpgsql security definer set search_path = '' as $$
declare v public.visits;
begin
  select x.* into v from public.visits x join public.bookings b on b.id = x.booking_id where x.id = p_visit and b.token = p_token for update of x;
  if not found or v.status <> 'booked' then raise exception 'not_found'; end if;
  if v.ask_starts_at is not null then raise exception 'already_asked'; end if;
  if v.starts_at < now() + make_interval(hours => (select b.cutoff_hours from public.branches b where b.id = v.branch_id)) or v.starts_at <= now() then raise exception 'too_late'; end if;
  return v;
end $$;

create function public.customer_move_times(p_token text, p_visit uuid) returns setof timestamptz
language plpgsql security definer set search_path = '' as $$
declare v public.visits := private.my_visit(p_token, p_visit); v_today date := (now() at time zone 'Asia/Manila')::date;
begin
  return query select private.times_for(v, v_today, v_today + 365, false);
end $$;

-- Returns 'moved', or 'asked' when the shop answers first.
create function public.customer_move(p_token text, p_visit uuid, p_start timestamptz) returns text
language plpgsql security definer set search_path = '' as $$
declare v public.visits := private.my_visit(p_token, p_visit);
begin
  perform private.check_time(v, p_start, false);
  if (select b.moves from public.branches b where b.id = v.branch_id) = 'approve' then
    update public.visits x set ask_starts_at = p_start, ask_ends_at = p_start + (x.ends_at - x.starts_at), ask_busy_until = p_start + (x.busy_until - x.starts_at) where x.id = v.id;
    perform private.tell(v, 'shop_ask');
    return 'asked';
  end if;
  perform private.move_visit(v, p_start);
  perform private.tell(v, 'shop_moved');
  return 'moved';
end $$;

-- ---------- owners and staff ----------

-- What a staff login may do besides seeing the calendar. Owners may do everything.
--   checkin: check in pets and save payments. manage: add, change and cancel bookings, block time. contact: see customers' names,
--   mobile numbers and emails. dash: see the dashboard and income. list: see and download the customer list.
alter table public.members add column can text[] not null default '{checkin,manage,contact}' check (can <@ '{checkin,manage,contact,dash,list}');
create function private.can(p_branch uuid, p_what text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.members m join public.branches b on b.shop_id = m.shop_id
    where m.user_id = (select auth.uid()) and b.id = p_branch and (m.role = 'owner' or (m.branch_id = b.id and p_what = any (m.can))))
$$;
create function private.check_can(p_branch uuid, p_what text) returns void
language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.check_branch(p_branch);
  if not private.can(p_branch, p_what) then raise exception 'not_allowed'; end if;
end $$;

create function private.staff_visit(p_visit uuid, p_what text) returns public.visits
language plpgsql security definer set search_path = '' as $$
declare v public.visits;
begin
  select * into v from public.visits x where x.id = p_visit for update;
  perform private.check_can(v.branch_id, p_what);
  return v;
end $$;

create function public.staff_move_times(p_visit uuid, p_from date, p_to date) returns setof timestamptz
language plpgsql security definer set search_path = '' as $$
declare v public.visits := private.staff_visit(p_visit, 'manage');
begin
  return query select private.times_for(v, p_from, least(p_to, p_from + 120), true);
end $$;

-- A visit the shop cancelled, or one paid too late, gets a new time here too.
create function public.staff_move(p_visit uuid, p_start timestamptz) returns void
language plpgsql security definer set search_path = '' as $$
declare v public.visits := private.staff_visit(p_visit, 'manage');
begin
  if v.status not in ('booked', 'cancelled', 'late') then raise exception 'bad_choice'; end if;
  perform private.check_time(v, p_start, true);
  perform private.move_visit(v, p_start);
end $$;

-- The shop's answer. After a no, the customer keeps the old time.
create function public.answer_move(p_visit uuid, p_yes boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare v public.visits := private.staff_visit(p_visit, 'manage');
begin
  if v.ask_starts_at is null or (p_yes and v.ask_starts_at <= now()) then raise exception 'bad_choice'; end if;
  if p_yes then
    perform private.move_visit(v, v.ask_starts_at);
  else
    update public.visits x set ask_starts_at = null, ask_ends_at = null, ask_busy_until = null where x.id = v.id;
    perform private.tell(v, 'move_declined');
  end if;
end $$;

-- A visit can now be cancelled, booked again and cancelled again, so each email has its own key.
create or replace function public.cancel_visit(p_visit uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare v public.visits := private.staff_visit(p_visit, 'manage');
begin
  if v.status <> 'booked' then raise exception 'bad_choice'; end if;
  update public.visits x set status = 'cancelled' where x.id = p_visit;
  perform private.tell(v, 'cancelled');
end $$;

create or replace function public.save_rules(p_branch uuid, p_data jsonb) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.check_branch_owner(p_branch);
  update public.branches b set disclaimer = p_data ->> 'disclaimer', accepts = p_data ->> 'accepts', email_message = p_data ->> 'email_message',
    kg_max = (p_data ->> 'kg_max')::int, allow_biters = (p_data ->> 'allow_biters')::boolean, capacity = (p_data ->> 'capacity')::int,
    clean_minutes = (p_data ->> 'clean_minutes')::int, lead_hours = (p_data ->> 'lead_hours')::int, ahead_days = (p_data ->> 'ahead_days')::int,
    cutoff_hours = (p_data ->> 'cutoff_hours')::int, moves = p_data ->> 'moves' where b.id = p_branch;
end $$;

revoke all on function private.open_times, private.times_for, private.check_time, private.tell, private.move_visit, private.my_visit, private.staff_visit, private.can, private.check_can from public, anon, authenticated;
revoke all on function public.customer_move_times, public.customer_move, public.staff_move_times, public.staff_move, public.answer_move from public, anon, authenticated, service_role;
grant execute on function public.customer_move_times, public.customer_move to service_role;
grant execute on function public.staff_move_times, public.staff_move, public.answer_move to authenticated;
