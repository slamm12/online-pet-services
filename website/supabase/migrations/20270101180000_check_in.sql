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
