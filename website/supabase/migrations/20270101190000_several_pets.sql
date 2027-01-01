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
