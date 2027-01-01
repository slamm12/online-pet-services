-- Shop settings: what owners can change by themselves. Staff cannot.

alter table public.shops
  add column button_color text not null default '#111111' check (button_color ~ '^#[0-9a-f]{6}$'),
  add column button_text text not null default '#ffffff' check (button_text ~ '^#[0-9a-f]{6}$'),
  add column page_color text not null default '#ffffff' check (page_color ~ '^#[0-9a-f]{6}$'),
  add column text_color text not null default '#111111' check (text_color ~ '^#[0-9a-f]{6}$'),
  -- A file in the "shop-photos" bucket, such as SHOP-ID/abc.jpg
  add column logo text not null default '';
alter table public.branches add column photos text[] not null default '{}' check (cardinality(photos) <= 5);

-- Everyone can see these pictures, because they are on the booking page. Only the website's server can add or delete them.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
  values ('shop-photos', 'shop-photos', true, 2000000, '{image/jpeg}') on conflict (id) do nothing;

create function private.check_owner(p_shop uuid) returns void
language plpgsql stable security definer set search_path = '' as $$
begin
  if p_shop is null or not exists (select 1 from public.members m where m.user_id = (select auth.uid()) and m.shop_id = p_shop and m.role = 'owner') then
    raise exception 'not_found';
  end if;
end $$;
create function private.check_branch_owner(p_branch uuid) returns uuid
language plpgsql stable security definer set search_path = '' as $$
declare v_shop uuid := (select b.shop_id from public.branches b where b.id = p_branch);
begin
  perform private.check_owner(v_shop);
  return v_shop;
end $$;

-- A shop can only use pictures from its own folder.
create function private.check_pictures(p_shop uuid, p_paths text[]) returns void
language plpgsql immutable set search_path = '' as $$
begin
  if exists (select 1 from unnest(p_paths) x where x <> '' and x !~ ('^' || p_shop || '/[0-9a-f-]{36}\.jpg$')) then raise exception 'bad_choice'; end if;
end $$;

create function public.save_business(p_shop uuid, p_data jsonb) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.check_owner(p_shop);
  perform private.check_pictures(p_shop, array[p_data ->> 'logo']);
  update public.shops s set name = trim(p_data ->> 'name'), description = p_data ->> 'description', logo = p_data ->> 'logo',
    button_color = p_data ->> 'button_color', button_text = p_data ->> 'button_text', page_color = p_data ->> 'page_color', text_color = p_data ->> 'text_color'
    where s.id = p_shop;
end $$;

-- Returns how many booked visits are now outside the open hours. They stay booked.
create function public.save_branch(p_branch uuid, p_data jsonb) returns int
language plpgsql security definer set search_path = '' as $$
declare
  v_shop uuid := private.check_branch_owner(p_branch);
  v_photos text[] := array(select jsonb_array_elements_text(p_data -> 'photos'));
begin
  perform private.check_pictures(v_shop, v_photos);
  if exists (select 1 from jsonb_array_elements(p_data -> 'hours') h
    where jsonb_typeof(h) <> 'null' and not coalesce((h ->> 0)::int >= 0 and (h ->> 1)::int <= 1440 and (h ->> 0)::int < (h ->> 1)::int, false)) then
    raise exception 'bad_choice';
  end if;
  update public.branches b set name = trim(p_data ->> 'name'), address = trim(p_data ->> 'address'), map_url = trim(p_data ->> 'map_url'), phone = trim(p_data ->> 'phone'),
    notice_email = lower(trim(p_data ->> 'notice_email')), info = p_data ->> 'info', hours = p_data -> 'hours', photos = v_photos where b.id = p_branch;
  delete from public.special_days d where d.branch_id = p_branch;
  insert into public.special_days (branch_id, start_date, end_date, opens, closes)
    select p_branch, x.start_date, x.end_date, x.opens, x.closes
    from jsonb_to_recordset(p_data -> 'special') x(start_date date, end_date date, opens int, closes int);
  return (select count(*) from public.visits v
    where v.branch_id = p_branch and v.status = 'booked' and v.starts_at > now() and not exists (
      select 1 from private.hours_on(p_branch, (v.starts_at at time zone 'Asia/Manila')::date) h
      where ((v.starts_at at time zone 'Asia/Manila')::date + make_interval(mins => h.opens)) at time zone 'Asia/Manila' <= v.starts_at
        and ((v.starts_at at time zone 'Asia/Manila')::date + make_interval(mins => h.closes)) at time zone 'Asia/Manila' >= v.ends_at));
end $$;

-- The lists are saved as they are on the page: new ones are added, missing ones are removed. Bookings keep their own copy of names and prices.
create function public.save_services(p_branch uuid, p_data jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare r record;
begin
  perform private.check_branch_owner(p_branch);
  update public.branches b set kg_small = (p_data ->> 'kg_small')::int, kg_big = (p_data ->> 'kg_big')::int,
    big_minutes = (p_data ->> 'big_minutes')::int, xl_minutes = (p_data ->> 'xl_minutes')::int where b.id = p_branch;
  delete from public.services s where s.branch_id = p_branch and s.id::text not in (select coalesce(x ->> 'id', '') from jsonb_array_elements(p_data -> 'services') x);
  for r in select x.value as v, x.ordinality as n from jsonb_array_elements(p_data -> 'services') with ordinality x loop
    update public.services s set name = r.v ->> 'name', description = r.v ->> 'description', minutes = (r.v ->> 'minutes')::int,
      price_small = (r.v ->> 'price_small')::int, price_big = (r.v ->> 'price_big')::int, price_xl = (r.v ->> 'price_xl')::int,
      knots_some = (r.v ->> 'knots_some')::int, knots_heavy = (r.v ->> 'knots_heavy')::int, hidden = (r.v ->> 'hidden')::boolean, position = r.n
      where s.branch_id = p_branch and s.id::text = r.v ->> 'id';
    if not found then
      insert into public.services (branch_id, name, description, minutes, price_small, price_big, price_xl, knots_some, knots_heavy, hidden, position)
        values (p_branch, r.v ->> 'name', r.v ->> 'description', (r.v ->> 'minutes')::int, (r.v ->> 'price_small')::int, (r.v ->> 'price_big')::int,
          (r.v ->> 'price_xl')::int, (r.v ->> 'knots_some')::int, (r.v ->> 'knots_heavy')::int, (r.v ->> 'hidden')::boolean, r.n);
    end if;
  end loop;
  delete from public.extras e where e.branch_id = p_branch and e.id::text not in (select coalesce(x ->> 'id', '') from jsonb_array_elements(p_data -> 'extras') x);
  for r in select x.value as v, x.ordinality as n from jsonb_array_elements(p_data -> 'extras') with ordinality x loop
    update public.extras e set name = r.v ->> 'name', price = (r.v ->> 'price')::int, minutes = (r.v ->> 'minutes')::int, position = r.n
      where e.branch_id = p_branch and e.id::text = r.v ->> 'id';
    if not found then
      insert into public.extras (branch_id, name, price, minutes, position) values (p_branch, r.v ->> 'name', (r.v ->> 'price')::int, (r.v ->> 'minutes')::int, r.n);
    end if;
  end loop;
end $$;

create function public.save_rules(p_branch uuid, p_data jsonb) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.check_branch_owner(p_branch);
  update public.branches b set disclaimer = p_data ->> 'disclaimer', accepts = p_data ->> 'accepts', email_message = p_data ->> 'email_message',
    kg_max = (p_data ->> 'kg_max')::int, allow_biters = (p_data ->> 'allow_biters')::boolean, capacity = (p_data ->> 'capacity')::int,
    clean_minutes = (p_data ->> 'clean_minutes')::int, lead_hours = (p_data ->> 'lead_hours')::int, ahead_days = (p_data ->> 'ahead_days')::int,
    cutoff_hours = (p_data ->> 'cutoff_hours')::int where b.id = p_branch;
end $$;

create function public.save_form(p_shop uuid, p_data jsonb) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.check_owner(p_shop);
  if jsonb_typeof(p_data -> 'questions') is distinct from 'array' or length(p_data::text) > 40000 then raise exception 'bad_choice'; end if;
  update public.shops s set questions = p_data -> 'questions', terms = p_data ->> 'terms' where s.id = p_shop;
end $$;

revoke all on function private.check_owner, private.check_branch_owner, private.check_pictures from public, anon, authenticated;
revoke all on function public.save_business, public.save_branch, public.save_services, public.save_rules, public.save_form from public, anon, service_role;
-- Each one checks that the person owns the shop.
grant execute on function public.save_business, public.save_branch, public.save_services, public.save_rules, public.save_form to authenticated;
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
-- Check-in: the shop checks size and knots, the customer says yes or no to additional charges, and the shop saves what was paid.

alter table public.branches
  add column some_minutes int not null default 15 check (some_minutes >= 0),
  add column heavy_minutes int not null default 30 check (heavy_minutes >= 0);

alter table public.visits
  -- The rest of the price list, copied when booking, like base_price.
  add column price_big int not null default 0,
  add column price_xl int not null default 0,
  add column knots_some int not null default 0,
  add column knots_heavy int not null default 0,
  -- What the shop saw at check-in, and what it costs.
  add column seen_size text check (seen_size in ('small', 'big', 'xl')),
  add column seen_knots text check (seen_knots in ('none', 'some', 'heavy')),
  add column size_charge int not null default 0 check (size_charge >= 0),
  add column knots_charge int not null default 0 check (knots_charge >= 0),
  -- The customer said no to the charges, and the shop grooms at the base price.
  add column base_only boolean not null default false,
  add column answered_at timestamptz,
  -- What is left to pay at the shop, and how it was paid. Money at the shop does not go through this website.
  add column shop_due int not null default 0 check (shop_due >= 0),
  add column shop_paid text check (shop_paid in ('qr', 'cash')),
  add column shop_paid_at timestamptz,
  -- "Note for next time". Only the shop sees it.
  add column note text not null default '' check (length(note) <= 1000),
  add column told_at timestamptz;
update public.visits v set price_big = s.price_big, price_xl = s.price_xl, knots_some = s.knots_some, knots_heavy = s.knots_heavy
  from public.services s where s.branch_id = v.branch_id and s.name = v.service_name;

-- started: being groomed. ready: waiting to be picked up. declined: said no to the charges. ended: not groomed.
alter table public.visits drop constraint visits_status_check,
  add constraint visits_status_check check (status in ('held', 'booked', 'started', 'ready', 'declined', 'done', 'no_show', 'cancelled', 'late', 'ended'));
alter table public.emails drop constraint emails_kind_check,
  add constraint emails_kind_check check (kind in ('booked', 'shop_new', 'late', 'cancelled', 'reminder', 'moved', 'shop_moved', 'shop_ask', 'move_declined', 'ready', 'ended'));

create or replace function private.takes_place(p_status text, p_hold_until timestamptz) returns boolean
language sql stable set search_path = '' as $$
  select p_status in ('booked', 'started', 'ready', 'declined', 'done', 'no_show') or (p_status = 'held' and p_hold_until > now())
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
  -- The pet is in the shop already, so a longer visit is always saved. The check-in page warns about the next booking.
  if tg_op = 'UPDATE' and new.status in ('started', 'ready') and old.starts_at = new.starts_at and private.takes_place(old.status, old.hold_until) then return new; end if;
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

create or replace function private.new_booking(
  p_branch uuid, p_service uuid, p_extras uuid[], p_size text, p_start timestamptz, p_source text
) returns public.bookings
language plpgsql security definer set search_path = '' as $$
declare
  v_service public.services;
  v_booking public.bookings;
  v_extras jsonb;
  v_extras_total int;
  v_minutes int;
  v_day date := (p_start at time zone 'Asia/Manila')::date;
  v_online boolean := p_source = 'online';
begin
  select * into v_service from public.services s where s.id = p_service and s.branch_id = p_branch and not (v_online and s.hidden);
  if not found or p_size not in ('small', 'big', 'xl', 'unsure') then
    raise exception 'bad_choice';
  end if;
  v_minutes := private.visit_minutes(p_service, p_extras, p_size);
  -- Wait for anyone else booking this branch, so the answer below is up to date.
  perform 1 from public.branches b where b.id = p_branch for update;
  if not exists (select 1 from private.open_times(p_branch, v_minutes, v_day, v_day, not v_online) t where t = p_start) then
    raise exception 'time_taken';
  end if;
  select coalesce(jsonb_agg(jsonb_build_object('name', e.name, 'price', e.price) order by e.position), '[]'), coalesce(sum(e.price), 0)
    into v_extras, v_extras_total
    from public.extras e where e.id = any (p_extras) and e.branch_id = p_branch;
  insert into public.bookings (branch_id, source, amount)
    values (p_branch, p_source, case when v_online then v_service.price_small + v_extras_total else 0 end)
    returning * into v_booking;
  insert into public.visits (booking_id, branch_id, starts_at, ends_at, busy_until, status, hold_until, service_name, base_price, extras, size, price_big, price_xl, knots_some, knots_heavy)
    select v_booking.id, p_branch, p_start, p_start + make_interval(mins => v_minutes),
      p_start + make_interval(mins => v_minutes + b.clean_minutes),
      case when v_online then 'held' else 'booked' end, case when v_online then now() + interval '10 minutes' end,
      v_service.name, v_service.price_small, v_extras, p_size, v_service.price_big, v_service.price_xl, v_service.knots_some, v_service.knots_heavy
    from public.branches b where b.id = p_branch;
  return v_booking;
end $$;

create or replace function public.save_services(p_branch uuid, p_data jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare r record;
begin
  perform private.check_branch_owner(p_branch);
  update public.branches b set kg_small = (p_data ->> 'kg_small')::int, kg_big = (p_data ->> 'kg_big')::int,
    big_minutes = (p_data ->> 'big_minutes')::int, xl_minutes = (p_data ->> 'xl_minutes')::int,
    some_minutes = (p_data ->> 'some_minutes')::int, heavy_minutes = (p_data ->> 'heavy_minutes')::int where b.id = p_branch;
  delete from public.services s where s.branch_id = p_branch and s.id::text not in (select coalesce(x ->> 'id', '') from jsonb_array_elements(p_data -> 'services') x);
  for r in select x.value as v, x.ordinality as n from jsonb_array_elements(p_data -> 'services') with ordinality x loop
    update public.services s set name = r.v ->> 'name', description = r.v ->> 'description', minutes = (r.v ->> 'minutes')::int,
      price_small = (r.v ->> 'price_small')::int, price_big = (r.v ->> 'price_big')::int, price_xl = (r.v ->> 'price_xl')::int,
      knots_some = (r.v ->> 'knots_some')::int, knots_heavy = (r.v ->> 'knots_heavy')::int, hidden = (r.v ->> 'hidden')::boolean, position = r.n
      where s.branch_id = p_branch and s.id::text = r.v ->> 'id';
    if not found then
      insert into public.services (branch_id, name, description, minutes, price_small, price_big, price_xl, knots_some, knots_heavy, hidden, position)
        values (p_branch, r.v ->> 'name', r.v ->> 'description', (r.v ->> 'minutes')::int, (r.v ->> 'price_small')::int, (r.v ->> 'price_big')::int,
          (r.v ->> 'price_xl')::int, (r.v ->> 'knots_some')::int, (r.v ->> 'knots_heavy')::int, (r.v ->> 'hidden')::boolean, r.n);
    end if;
  end loop;
  delete from public.extras e where e.branch_id = p_branch and e.id::text not in (select coalesce(x ->> 'id', '') from jsonb_array_elements(p_data -> 'extras') x);
  for r in select x.value as v, x.ordinality as n from jsonb_array_elements(p_data -> 'extras') with ordinality x loop
    update public.extras e set name = r.v ->> 'name', price = (r.v ->> 'price')::int, minutes = (r.v ->> 'minutes')::int, position = r.n
      where e.branch_id = p_branch and e.id::text = r.v ->> 'id';
    if not found then
      insert into public.extras (branch_id, name, price, minutes, position) values (p_branch, r.v ->> 'name', (r.v ->> 'price')::int, (r.v ->> 'minutes')::int, r.n);
    end if;
  end loop;
end $$;

-- ---------- what owners and staff do at the shop ----------

-- Starts grooming, and makes the visit as long as this size and these knots need.
create function private.start_visit(p_visit public.visits, p_base_only boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_branch public.branches := (select b from public.branches b where b.id = p_visit.branch_id);
  v_booking public.bookings := (select b from public.bookings b where b.id = p_visit.booking_id);
  v_size int := case p_visit.seen_size when 'big' then greatest(0, p_visit.price_big - p_visit.base_price) when 'xl' then greatest(0, p_visit.price_xl - p_visit.base_price) else 0 end;
  v_knots int := case p_visit.seen_knots when 'some' then p_visit.knots_some when 'heavy' then p_visit.knots_heavy else 0 end;
  v_base int := case when v_booking.paid_at is null then p_visit.base_price + coalesce((select sum((x ->> 'price')::int) from jsonb_array_elements(p_visit.extras) x), 0) else 0 end;
  v_minutes int;
begin
  if p_base_only then v_size := 0; v_knots := 0; end if;
  v_minutes := greatest(5, (extract(epoch from p_visit.ends_at - p_visit.starts_at) / 60)::int
    - case p_visit.size when 'small' then 0 when 'xl' then v_branch.xl_minutes else v_branch.big_minutes end
    + case p_visit.seen_size when 'small' then 0 when 'xl' then v_branch.xl_minutes else v_branch.big_minutes end
    + case p_visit.seen_knots when 'some' then v_branch.some_minutes when 'heavy' then v_branch.heavy_minutes else 0 end);
  update public.visits v set status = 'started', base_only = p_base_only, size_charge = v_size, knots_charge = v_knots, shop_due = v_base + v_size + v_knots,
    ends_at = v.starts_at + make_interval(mins => v_minutes), busy_until = v.starts_at + make_interval(mins => v_minutes + v_branch.clean_minutes)
    where v.id = p_visit.id;
end $$;

-- The customer heard the full price and said yes or no.
create function public.check_in(p_visit uuid, p_size text, p_knots text, p_yes boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare v public.visits := private.staff_visit(p_visit, 'checkin');
begin
  if v.status <> 'booked' or p_yes is null or p_size is null or p_size not in ('small', 'big', 'xl') or p_knots is null or p_knots not in ('none', 'some', 'heavy') then raise exception 'bad_choice'; end if;
  update public.visits x set seen_size = p_size, seen_knots = p_knots, answered_at = now(), status = 'declined' where x.id = p_visit returning * into v;
  if p_yes then perform private.start_visit(v, false); end if;
end $$;

-- After a no: groom at the base price, end the visit, or check the pet again.
create function public.after_no(p_visit uuid, p_do text) returns void
language plpgsql security definer set search_path = '' as $$
declare v public.visits := private.staff_visit(p_visit, 'checkin');
begin
  if v.status <> 'declined' then raise exception 'bad_choice'; end if;
  case p_do
    when 'base' then perform private.start_visit(v, true);
    when 'again' then update public.visits x set status = 'booked' where x.id = p_visit;
    when 'end' then
      update public.visits x set status = 'ended' where x.id = p_visit;
      perform private.tell(v, 'ended');
    else raise exception 'bad_choice';
  end case;
end $$;

-- Saves that the customer paid at the shop, or takes that back with null.
create function public.shop_paid(p_visit uuid, p_how text) returns void
language plpgsql security definer set search_path = '' as $$
declare v public.visits := private.staff_visit(p_visit, 'checkin');
begin
  if v.status not in ('started', 'ready') or v.shop_due = 0 then raise exception 'bad_choice'; end if;
  update public.visits x set shop_paid = p_how, shop_paid_at = case when p_how is not null then now() end where x.id = p_visit;
end $$;

-- Grooming is finished. Says if an email goes out.
create function public.finish_visit(p_visit uuid, p_note text, p_email boolean) returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  v public.visits := private.staff_visit(p_visit, 'checkin');
  v_email boolean := p_email and exists (select 1 from public.bookings b where b.id = v.booking_id and b.customer_email <> '');
begin
  if v.status <> 'started' then raise exception 'bad_choice'; end if;
  update public.visits x set status = 'ready', note = trim(p_note), told_at = case when v_email then now() end where x.id = p_visit;
  if v_email then perform private.tell(v, 'ready'); end if;
  return v_email;
end $$;

-- No-show, picked up, and taking those back.
create or replace function public.set_visit_status(p_visit uuid, p_status text) returns void
language plpgsql security definer set search_path = '' as $$
declare v public.visits := private.staff_visit(p_visit, 'checkin');
begin
  if not (case p_status
    when 'no_show' then v.status = 'booked' and v.starts_at <= now()
    when 'booked' then v.status = 'no_show'
    when 'done' then v.status = 'ready' and (v.shop_due = 0 or v.shop_paid is not null)
    when 'ready' then v.status = 'done'
    else false end) then raise exception 'bad_choice'; end if;
  update public.visits x set status = p_status where x.id = p_visit;
end $$;

revoke all on function private.start_visit from public, anon, authenticated;
revoke all on function public.check_in, public.after_no, public.shop_paid, public.finish_visit from public, anon, service_role;
grant execute on function public.check_in, public.after_no, public.shop_paid, public.finish_visit to authenticated;
-- Several pets in one booking. Each pet has its own visit, with its own service and time. One payment covers all of them.

-- The order in which the pets were added.
alter table public.visits add column created_at timestamptz not null default now();

-- Adds one pet's visit to a booking, and its price to what is paid online.
create function private.add_visit(
  p_booking public.bookings, p_service uuid, p_extras uuid[], p_size text, p_start timestamptz, p_hold_until timestamptz
) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_service public.services;
  v_extras jsonb;
  v_extras_total int;
  v_minutes int;
  v_day date := (p_start at time zone 'Asia/Manila')::date;
  v_online boolean := p_booking.source = 'online';
begin
  select * into v_service from public.services s where s.id = p_service and s.branch_id = p_booking.branch_id and not (v_online and s.hidden);
  if not found or p_size not in ('small', 'big', 'xl', 'unsure') then raise exception 'bad_choice'; end if;
  v_minutes := private.visit_minutes(p_service, p_extras, p_size);
  -- Wait for anyone else booking this branch, so the answer below is up to date.
  perform 1 from public.branches b where b.id = p_booking.branch_id for update;
  if not exists (select 1 from private.open_times(p_booking.branch_id, v_minutes, v_day, v_day, not v_online) t where t = p_start) then
    raise exception 'time_taken';
  end if;
  select coalesce(jsonb_agg(jsonb_build_object('name', e.name, 'price', e.price) order by e.position), '[]'), coalesce(sum(e.price), 0)
    into v_extras, v_extras_total
    from public.extras e where e.id = any (p_extras) and e.branch_id = p_booking.branch_id;
  insert into public.visits (booking_id, branch_id, starts_at, ends_at, busy_until, status, hold_until, service_name, base_price, extras, size, price_big, price_xl, knots_some, knots_heavy)
    select p_booking.id, b.id, p_start, p_start + make_interval(mins => v_minutes), p_start + make_interval(mins => v_minutes + b.clean_minutes),
      case when v_online then 'held' else 'booked' end, p_hold_until,
      v_service.name, v_service.price_small, v_extras, p_size, v_service.price_big, v_service.price_xl, v_service.knots_some, v_service.knots_heavy
    from public.branches b where b.id = p_booking.branch_id;
  if v_online then
    update public.bookings b set amount = b.amount + v_service.price_small + v_extras_total where b.id = p_booking.id;
  end if;
end $$;

create or replace function private.new_booking(
  p_branch uuid, p_service uuid, p_extras uuid[], p_size text, p_start timestamptz, p_source text
) returns public.bookings
language plpgsql security definer set search_path = '' as $$
declare v_booking public.bookings;
begin
  -- First wait for the branch. Saving the booking first would make two customers wait for each other.
  perform 1 from public.branches b where b.id = p_branch for update;
  insert into public.bookings (branch_id, source) values (p_branch, p_source) returning * into v_booking;
  perform private.add_visit(v_booking, p_service, p_extras, p_size, p_start, case when p_source = 'online' then now() + interval '10 minutes' end);
  select * into v_booking from public.bookings b where b.id = v_booking.id;
  return v_booking;
end $$;

-- The booking, if pets can still be added or removed: nothing agreed or paid yet.
create function private.open_pets(p_token text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_id uuid := private.open_hold(p_token);
begin
  if (select b.agreed_at from public.bookings b where b.id = v_id) is not null then raise exception 'already_paying'; end if;
  return v_id;
end $$;

-- One more pet, up to five. Every time in the booking is then kept for at least 10 more minutes.
create function public.add_pet(p_token text, p_service uuid, p_extras uuid[], p_size text, p_start timestamptz) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_id uuid := private.open_pets(p_token);
  v_booking public.bookings;
  v_until timestamptz;
begin
  if (select count(*) from public.visits v where v.booking_id = v_id) >= 5 then raise exception 'too_many_pets'; end if;
  select * into v_booking from public.bookings b where b.id = v_id;
  if (select s.paused from public.shops s join public.branches b on b.shop_id = s.id where b.id = v_booking.branch_id) then raise exception 'shop_paused'; end if;
  select greatest(max(v.hold_until), now() + interval '10 minutes') into v_until from public.visits v where v.booking_id = v_id;
  perform private.add_visit(v_booking, p_service, p_extras, p_size, p_start, v_until);
  update public.visits v set hold_until = v_until where v.booking_id = v_id;
end $$;

create function public.drop_pet(p_token text, p_visit uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare v_id uuid := private.open_pets(p_token);
begin
  if (select count(*) from public.visits v where v.booking_id = v_id) < 2 then raise exception 'bad_choice'; end if;
  delete from public.visits v where v.id = p_visit and v.booking_id = v_id;
  update public.bookings b set amount = (select sum(v.base_price + coalesce((select sum((x ->> 'price')::int) from jsonb_array_elements(v.extras) x), 0)) from public.visits v where v.booking_id = v_id)
    where b.id = v_id;
end $$;

-- Now about one pet. Without p_visit it is the first one.
drop function public.save_details(text, text, text, text, text, text, text, text, text, jsonb);
create function public.save_details(
  p_token text, p_name text, p_email text, p_mobile text,
  p_pet_name text, p_pet_kind text, p_pet_breed text, p_pet_gender text, p_pet_age text, p_answers jsonb, p_visit uuid default null
) returns void
language plpgsql security definer set search_path = '' as $$
declare v_id uuid := private.open_hold(p_token);
begin
  if exists (select 1 from public.payments p where p.booking_id = v_id) then raise exception 'already_paying'; end if;
  update public.bookings b set customer_name = trim(p_name), customer_email = lower(trim(p_email)),
    customer_mobile = trim(p_mobile), consent_at = now() where b.id = v_id;
  update public.visits v set pet_name = trim(p_pet_name), pet_kind = p_pet_kind, pet_breed = p_pet_breed,
    pet_gender = p_pet_gender, pet_age = trim(p_pet_age), answers = p_answers
    where v.id = coalesce(p_visit, (select x.id from public.visits x where x.booking_id = v_id order by x.created_at, x.id limit 1)) and v.booking_id = v_id;
  if not found then raise exception 'not_found'; end if;
end $$;

create or replace function public.agree_to_pay(p_token text) returns void
language plpgsql security definer set search_path = '' as $$
declare v_id uuid := private.open_hold(p_token);
begin
  if (select b.consent_at from public.bookings b where b.id = v_id) is null
     or exists (select 1 from public.visits v where v.booking_id = v_id and v.pet_name = '') then raise exception 'no_details'; end if;
  if (select b.agreed_at from public.bookings b where b.id = v_id) is null then
    update public.bookings b set agreed_at = now() where b.id = v_id;
    update public.visits v set hold_until = now() + interval '30 minutes' where v.booking_id = v_id;
  end if;
end $$;

revoke all on function private.add_visit, private.open_pets from public, anon, authenticated;
revoke all on function public.add_pet, public.drop_pet, public.save_details from public, anon, authenticated, service_role;
grant execute on function public.add_pet, public.drop_pet, public.save_details to service_role;
-- The owner's other pages: bookings list, dashboard, customers and staff, and what each staff login may do.

alter table public.members add column email text not null default '', add column created_at timestamptz not null default now();
update public.members m set email = u.email from auth.users u where u.id = m.user_id and u.email is not null;

-- ---------- staff permissions ----------

create or replace function public.staff_times(p_service uuid, p_extras uuid[], p_size text, p_day date) returns setof timestamptz
language plpgsql stable security definer set search_path = '' as $$
declare v_branch uuid := (select s.branch_id from public.services s where s.id = p_service);
begin
  perform private.check_can(v_branch, 'manage');
  return query select private.open_times(v_branch, private.visit_minutes(p_service, p_extras, p_size), p_day, p_day, true);
end $$;

create or replace function public.add_booking(
  p_service uuid, p_extras uuid[], p_size text, p_start timestamptz, p_source text,
  p_name text, p_email text, p_mobile text, p_pet_name text, p_pet_kind text
) returns text
language plpgsql security definer set search_path = '' as $$
declare
  v_branch uuid := (select s.branch_id from public.services s where s.id = p_service);
  v_booking public.bookings;
begin
  perform private.check_can(v_branch, 'manage');
  if p_source not in ('phone', 'walk-in') or trim(p_name) = '' or trim(p_pet_name) = '' then raise exception 'bad_choice'; end if;
  v_booking := private.new_booking(v_branch, p_service, p_extras, p_size, p_start, p_source);
  update public.bookings b set customer_name = trim(p_name), customer_email = lower(trim(p_email)), customer_mobile = trim(p_mobile),
    reference = private.next_reference(v_branch) where b.id = v_booking.id returning * into v_booking;
  update public.visits v set pet_name = trim(p_pet_name), pet_kind = p_pet_kind where v.booking_id = v_booking.id;
  if v_booking.customer_email <> '' then
    insert into public.emails (booking_id, kind, recipient, once_key)
      values (v_booking.id, 'booked', v_booking.customer_email, 'booked:' || v_booking.id);
  end if;
  return v_booking.reference;
end $$;

create function private.managed_branches() returns setof uuid
language sql stable security definer set search_path = '' as $$
  select x from private.my_branches() x where private.can(x, 'manage')
$$;
drop policy "members add blocked time" on public.blocks;
drop policy "members remove blocked time" on public.blocks;
create policy "members add blocked time" on public.blocks for insert to authenticated with check (branch_id in (select private.managed_branches()));
create policy "members remove blocked time" on public.blocks for delete to authenticated using (branch_id in (select private.managed_branches()));

-- Customers' details come only from this function, so a login without "contact" can never read them.
revoke select on public.bookings from authenticated;
grant select (id, branch_id, source, reference, amount, paid_at, created_at) on public.bookings to authenticated;
create function public.contacts(p_bookings uuid[]) returns table (booking uuid, name text, email text, mobile text, has_email boolean)
language sql stable security definer set search_path = '' as $$
  select b.id, case when c.ok then b.customer_name else '' end, case when c.ok then b.customer_email else '' end, case when c.ok then b.customer_mobile else '' end, b.customer_email <> ''
  from public.bookings b cross join lateral (select private.can(b.branch_id, 'contact') as ok) c
  where b.id = any (p_bookings) and b.branch_id in (select private.my_branches())
$$;

-- ---------- pets that came before ----------

-- "+63 917 000 0000" and "0917 000 0000" are the same number.
create function private.digits(p_mobile text) returns text
language sql immutable set search_path = '' as $$
  select regexp_replace(regexp_replace(p_mobile, '\D', '', 'g'), '^63', '0')
$$;

-- Earlier finished visits of the same pet at any branch of the shop: the same name, with the same email or mobile number.
create function public.earlier_visits(p_visits uuid[]) returns table (visit uuid, earlier uuid, starts_at timestamptz, note text)
language sql stable security definer set search_path = '' as $$
  select v.id, o.id, o.starts_at, o.note
  from public.visits v join public.bookings b on b.id = v.booking_id join public.branches r on r.id = v.branch_id
  join public.branches r2 on r2.shop_id = r.shop_id
  join public.visits o on o.branch_id = r2.id and o.id <> v.id and o.status = 'done' and o.starts_at < v.starts_at and lower(trim(o.pet_name)) = lower(trim(v.pet_name))
  join public.bookings b2 on b2.id = o.booking_id
  where v.id = any (p_visits) and v.branch_id in (select private.my_branches())
    and ((b.customer_email <> '' and b2.customer_email = b.customer_email)
      or (length(private.digits(b.customer_mobile)) >= 7 and private.digits(b2.customer_mobile) = private.digits(b.customer_mobile)))
  order by o.starts_at desc
$$;


-- ---------- money ----------

-- What the shop earned from a visit: paid online and at the shop.
create function private.income(p_visit public.visits, p_paid_online boolean) returns int
language sql stable set search_path = '' as $$
  select case when p_visit.status in ('booked', 'started', 'ready', 'declined', 'done', 'no_show') then
    case when p_paid_online then p_visit.base_price + coalesce((select sum((x ->> 'price')::int) from jsonb_array_elements(p_visit.extras) x), 0)::int else 0 end
    + case when p_visit.shop_paid is not null then p_visit.shop_due else 0 end
  else 0 end
$$;

-- Today's visits, for the owner and for staff who may see income.
create function public.day_visits(p_day date) returns table (
  id uuid, branch_id uuid, starts_at timestamptz, status text, pet_name text, service_name text, extras jsonb, income int, visits_before int
) language sql stable security definer set search_path = '' as $$
  select v.id, v.branch_id, v.starts_at, v.status, v.pet_name, v.service_name, v.extras, private.income(v, b.paid_at is not null),
    (select count(*) from public.earlier_visits(array[v.id]))::int
  from public.visits v join public.bookings b on b.id = v.booking_id
  where v.branch_id in (select x from private.my_branches() x where private.can(x, 'dash'))
    and v.status in ('booked', 'started', 'ready', 'declined', 'done', 'no_show')
    and v.starts_at >= p_day::timestamp at time zone 'Asia/Manila' and v.starts_at < (p_day + 1)::timestamp at time zone 'Asia/Manila'
  order by v.starts_at
$$;

-- ---------- bookings list ----------

-- One page of the list, with search and filters. Owners only.
create function public.find_visits(p_shop uuid, p_filter jsonb) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_q text := lower(trim(coalesce(p_filter ->> 'q', '')));
  v_from date := (p_filter ->> 'from')::date;
  v_to date := (p_filter ->> 'to')::date;
  v_page int := greatest(0, coalesce((p_filter ->> 'page')::int, 0));
  v_result jsonb;
begin
  perform private.check_owner(p_shop);
  with found as (
    select v.*, b.reference, b.customer_name, b.paid_at, r.name as branch,
      case p_filter ->> 'sort' when 'ref' then lpad(coalesce(b.reference, ''), 20, '0') when 'place' then lower(r.name) when 'cust' then lower(b.customer_name) when 'pet' then lower(v.pet_name)
        when 'svc' then lower(v.service_name) when 'pay' then (b.paid_at is null)::text || coalesce(v.shop_paid, 'z') when 'status' then v.status else to_char(v.starts_at, 'YYYYMMDDHH24MI') end as sort_key
    from public.visits v join public.bookings b on b.id = v.booking_id join public.branches r on r.id = v.branch_id
    where r.shop_id = p_shop and v.status <> 'held'
      and (v_q = '' or strpos(lower(concat_ws(' ', b.reference, b.customer_name, b.customer_email, b.customer_mobile, v.pet_name)), v_q) > 0
        or (v_q ~ '^[0-9 +-]{3,}$' and strpos(private.digits(b.customer_mobile), private.digits(v_q)) > 0))
      and (coalesce(p_filter ->> 'ref', '') = '' or strpos(lower(b.reference), lower(trim(p_filter ->> 'ref'))) > 0)
      and (coalesce(p_filter ->> 'cust', '') = '' or strpos(lower(b.customer_name), lower(trim(p_filter ->> 'cust'))) > 0)
      and (coalesce(p_filter ->> 'pet', '') = '' or strpos(lower(v.pet_name), lower(trim(p_filter ->> 'pet'))) > 0)
      and (coalesce(p_filter ->> 'place', '') = '' or r.id::text = p_filter ->> 'place')
      and (coalesce(p_filter ->> 'svc', '') = '' or v.service_name = p_filter ->> 'svc')
      and (coalesce(p_filter ->> 'status', '') = '' or v.status = p_filter ->> 'status')
      and case p_filter ->> 'pay' when 'online' then b.paid_at is not null when 'shop' then v.shop_paid is not null when 'none' then b.paid_at is null and v.shop_paid is null else true end
      and (v_from is null or v.starts_at >= v_from::timestamp at time zone 'Asia/Manila')
      and (v_to is null or v.starts_at < (v_to + 1)::timestamp at time zone 'Asia/Manila')
  ), page as (
    select f.*, row_number() over (order by case when p_filter ->> 'dir' = 'up' then f.sort_key end asc, case when p_filter ->> 'dir' is distinct from 'up' then f.sort_key end desc, f.starts_at desc, f.id) as n from found f
  )
  select jsonb_build_object('total', (select count(*) from found), 'rows', coalesce((select jsonb_agg(jsonb_build_object(
      'id', p.id, 'reference', p.reference, 'branch', p.branch, 'starts_at', p.starts_at, 'customer', p.customer_name, 'pet_name', p.pet_name, 'service_name', p.service_name, 'extras', p.extras,
      'status', p.status, 'online', p.paid_at is not null, 'base_price', p.base_price, 'shop_paid', p.shop_paid, 'shop_due', p.shop_due) order by p.n)
      from page p where p.n > v_page * 10 and p.n <= v_page * 10 + 10), '[]'),
    'services', (select coalesce(jsonb_agg(x.service_name order by x.service_name), '[]') from (select distinct v.service_name from public.visits v join public.branches r on r.id = v.branch_id where r.shop_id = p_shop and v.status <> 'held') x))
    into v_result;
  return v_result;
end $$;

-- ---------- customers ----------

-- Everyone who booked: the same email or, without one, the same mobile number is one customer.
-- Staff see only their own branch, no names or numbers without "contact", and no money without "dash".
create function public.customer_list() returns jsonb
language sql stable security definer set search_path = '' as $$
  with mine as (
    select v.*, b.customer_name, b.customer_email, b.customer_mobile, b.created_at as booked_at, private.can(v.branch_id, 'contact') as contact, private.can(v.branch_id, 'dash') as money, private.income(v, b.paid_at is not null) as income,
      coalesce(nullif(b.customer_email, ''),
        case when private.digits(b.customer_mobile) <> '' then max(nullif(b.customer_email, '')) over (partition by private.digits(b.customer_mobile)) end,
        nullif(private.digits(b.customer_mobile), ''), lower(trim(b.customer_name))) as who
    from public.visits v join public.bookings b on b.id = v.booking_id
    where b.reference is not null and v.branch_id in (select x from private.my_branches() x where private.can(x, 'list'))
  ), people as (
    select who,
      (array_agg(case when contact then customer_name else '' end order by booked_at desc))[1] as name,
      (array_agg(case when contact then customer_mobile else '' end order by (customer_mobile <> '') desc, booked_at desc))[1] as mobile,
      (array_agg(case when contact then customer_email else '' end order by (customer_email <> '') desc, booked_at desc))[1] as email,
      (select string_agg(distinct initcap(trim(m2.pet_name)), ', ') from mine m2 where m2.who = mine.who) as pets,
      count(*) filter (where status in ('ready', 'done')) as visits, max(starts_at) filter (where status in ('ready', 'done')) as last_visit, case when bool_and(money) then sum(income) end as paid
    from mine group by who
  )
  select coalesce(jsonb_agg(jsonb_build_object('name', name, 'mobile', mobile, 'email', email, 'pets', pets, 'visits', visits, 'last_visit', last_visit, 'paid', paid)
    order by last_visit desc nulls last, lower(name)), '[]') from people
$$;

-- ---------- staff ----------

-- The link in the email that lets a new staff member choose a password. It works once, for 7 days. Only its fingerprint is kept.
create table public.invites (
  user_id uuid primary key references auth.users on delete cascade,
  key_hash text not null unique,
  sent_at timestamptz not null default now()
);
alter table public.invites enable row level security;
revoke all on public.invites from public, anon, authenticated;
grant select, insert, update, delete on public.invites to service_role;

create function public.staff_list(p_shop uuid) returns table (user_id uuid, name text, email text, branch_id uuid, can text[], invited boolean)
language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.check_owner(p_shop);
  return query select m.user_id, m.name, m.email, m.branch_id, m.can, exists (select 1 from public.invites i where i.user_id = m.user_id)
    from public.members m where m.shop_id = p_shop and m.role = 'staff' order by lower(m.name);
end $$;

create function public.save_staff(p_shop uuid, p_user uuid, p_name text, p_branch uuid, p_can text[]) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.check_owner(p_shop);
  if trim(p_name) = '' or not exists (select 1 from public.branches b where b.id = p_branch and b.shop_id = p_shop) or not (p_can <@ '{checkin,manage,contact,dash,list}') then raise exception 'bad_choice'; end if;
  update public.members m set name = left(trim(p_name), 80), branch_id = p_branch, can = p_can where m.shop_id = p_shop and m.user_id = p_user and m.role = 'staff';
  if not found then raise exception 'not_found'; end if;
end $$;

-- The login stops working for this shop at once.
create function public.remove_staff(p_shop uuid, p_user uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.check_owner(p_shop);
  delete from public.members m where m.shop_id = p_shop and m.user_id = p_user and m.role = 'staff';
  if not found then raise exception 'not_found'; end if;
end $$;

-- For the website's server, which makes the login itself after it checked the owner. Returns a login that exists already, if any.
create function public.login_of(p_email text) returns table (user_id uuid, taken boolean)
language sql stable security definer set search_path = '' as $$
  select u.id, exists (select 1 from public.members m where m.user_id = u.id) from auth.users u where lower(u.email) = lower(p_email)
$$;

revoke all on function private.managed_branches, private.digits, private.income from public, anon, authenticated;
grant execute on function private.managed_branches to authenticated;
revoke all on function public.contacts, public.earlier_visits, public.day_visits, public.find_visits, public.customer_list, public.staff_list, public.save_staff, public.remove_staff, public.login_of from public, anon, authenticated, service_role;
grant execute on function public.contacts, public.earlier_visits, public.day_visits, public.find_visits, public.customer_list, public.staff_list, public.save_staff, public.remove_staff to authenticated;
grant execute on function public.login_of to service_role;

-- The sample shops get the colours of the demo.
update public.shops set button_color = '#17594a' where code = 'HP';
update public.shops set button_color = '#7a3b12' where code = 'FC';
