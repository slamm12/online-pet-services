-- First version: shops, branches, services, bookings, payments and emails.
--
-- Rules that matter:
--   * Two customers can never get the same place. The trigger on "visits" checks this inside the database.
--   * Shops are separated by row level security. Owners see their own branches, staff only their own branch.
--   * Customers have no login. Everything they do goes through the website's server, never straight to these tables.
-- All shops are in the Philippines, so local times use Asia/Manila.

create schema if not exists private;

-- ---------- shops and their settings ----------

create table public.shops (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(name) between 1 and 80),
  -- Starts every reference number, such as HP-1041.
  code text not null unique check (code ~ '^[A-Z]{2,4}$'),
  last_number int not null default 1000,
  description text not null default '',
  terms text not null default '',
  -- The questions customers answer about their pet: [{id, question, type: text|choice, options, required}]
  questions jsonb not null default '[]',
  paused boolean not null default false,
  created_at timestamptz not null default now()
);

create table public.branches (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null references public.shops on delete cascade,
  -- The name in the booking link: /book?shop=happy-paws-makati
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and length(slug) <= 60),
  name text not null,
  address text not null default '',
  map_url text not null default '' check (map_url = '' or map_url ~ '^https://'),
  phone text not null,
  notice_email text not null,
  info text not null default '',
  email_message text not null default '',
  disclaimer text not null default 'This is the base price. Additional charges could be added for your pet''s size and coat, as listed here. We will tell you the total and ask for your OK before we start.',
  accepts text not null default 'both' check (accepts in ('dogs', 'cats', 'both')),
  -- Seven entries, Sunday first. Each is [opening, closing] in minutes after midnight, or null when closed.
  hours jsonb not null check (jsonb_typeof(hours) = 'array' and jsonb_array_length(hours) = 7),
  capacity int not null default 1 check (capacity between 1 and 50),
  lead_hours int not null default 2 check (lead_hours >= 0),
  ahead_days int not null default 30 check (ahead_days between 1 and 180),
  cutoff_hours int not null default 24 check (cutoff_hours >= 0),
  clean_minutes int not null default 15 check (clean_minutes between 0 and 240),
  kg_small int not null default 10,
  kg_big int not null default 25,
  kg_max int,
  big_minutes int not null default 30 check (big_minutes >= 0),
  xl_minutes int not null default 60 check (xl_minutes >= 0),
  allow_biters boolean not null default false,
  created_at timestamptz not null default now()
);
create index on public.branches (shop_id);

-- Holidays and special hours. They win over the normal week. No opening time means closed.
create table public.special_days (
  id uuid primary key default gen_random_uuid(),
  branch_id uuid not null references public.branches on delete cascade,
  start_date date not null,
  end_date date not null,
  opens int check (opens between 0 and 1440),
  closes int check (closes between 0 and 1440),
  check (end_date >= start_date),
  check ((opens is null) = (closes is null) and (opens is null or closes > opens))
);
create index on public.special_days (branch_id);

create table public.services (
  id uuid primary key default gen_random_uuid(),
  branch_id uuid not null references public.branches on delete cascade,
  name text not null,
  description text not null default '',
  minutes int not null check (minutes between 5 and 720),
  -- Whole pesos. The small price is the base price, the only one paid online.
  price_small int not null check (price_small > 0),
  price_big int not null check (price_big >= 0),
  price_xl int not null check (price_xl >= 0),
  knots_some int not null default 0 check (knots_some >= 0),
  knots_heavy int not null default 0 check (knots_heavy >= 0),
  position int not null default 0,
  hidden boolean not null default false
);
create index on public.services (branch_id);

create table public.extras (
  id uuid primary key default gen_random_uuid(),
  branch_id uuid not null references public.branches on delete cascade,
  name text not null,
  price int not null check (price >= 0),
  minutes int not null default 0 check (minutes between 0 and 720),
  position int not null default 0
);
create index on public.extras (branch_id);

-- Blocked time. A repeating block starts and ends on the same day.
create table public.blocks (
  id uuid primary key default gen_random_uuid(),
  branch_id uuid not null references public.branches on delete cascade,
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  repeats text not null default 'none' check (repeats in ('none', 'daily', 'weekly')),
  reason text not null default '' check (length(reason) <= 200),
  created_at timestamptz not null default now(),
  check (ends_at > starts_at),
  check (repeats = 'none' or (starts_at at time zone 'Asia/Manila')::date = (ends_at at time zone 'Asia/Manila')::date)
);
create index on public.blocks (branch_id);

-- ---------- people who log in ----------

create table public.members (
  user_id uuid not null references auth.users on delete cascade,
  shop_id uuid not null references public.shops on delete cascade,
  role text not null check (role in ('owner', 'staff')),
  -- Staff belong to one branch. Owners see every branch of the shop.
  branch_id uuid references public.branches on delete cascade,
  name text not null default '',
  primary key (user_id, shop_id),
  check ((role = 'staff') = (branch_id is not null))
);
create index on public.members (shop_id);

-- ---------- bookings ----------

create table public.bookings (
  id uuid primary key default gen_random_uuid(),
  branch_id uuid not null references public.branches on delete cascade,
  source text not null check (source in ('online', 'phone', 'walk-in')),
  -- The secret part of the customer's booking link.
  token text not null unique default replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''),
  reference text unique,
  customer_name text not null default '' check (length(customer_name) <= 120),
  customer_email text not null default '' check (length(customer_email) <= 254),
  customer_mobile text not null default '' check (length(customer_mobile) <= 30),
  -- What is paid online, in whole pesos. Zero for phone and walk-in bookings.
  amount int not null default 0 check (amount >= 0),
  consent_at timestamptz,
  agreed_at timestamptz,
  paid_at timestamptz,
  created_at timestamptz not null default now()
);
create index on public.bookings (branch_id, created_at);

-- One pet's visit. A booking can have several, although the first version's pages take one pet.
create table public.visits (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid not null references public.bookings on delete cascade,
  branch_id uuid not null references public.branches on delete cascade,
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  -- Grooming plus clean-up.
  busy_until timestamptz not null,
  -- held: being booked. late: paid, but the time went to someone else. The rest say what they mean.
  status text not null check (status in ('held', 'booked', 'done', 'no_show', 'cancelled', 'late')),
  hold_until timestamptz,
  -- Copied from the shop's settings, so a later price change does not touch this visit.
  service_name text not null,
  base_price int not null,
  extras jsonb not null default '[]',
  size text not null check (size in ('small', 'big', 'xl', 'unsure')),
  pet_name text not null default '' check (length(pet_name) <= 60),
  pet_kind text not null default '' check (pet_kind in ('', 'Dog', 'Cat')),
  pet_breed text not null default '' check (length(pet_breed) <= 60),
  pet_gender text not null default '' check (length(pet_gender) <= 20),
  pet_age text not null default '' check (length(pet_age) <= 30),
  answers jsonb not null default '[]' check (length(answers::text) <= 10000),
  check (ends_at > starts_at and busy_until >= ends_at),
  check (status <> 'held' or hold_until is not null)
);
create index on public.visits (branch_id, starts_at);
create index on public.visits (booking_id);

create table public.payments (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid not null references public.bookings on delete cascade,
  provider text not null,
  provider_ref text not null,
  amount int not null check (amount > 0),
  status text not null default 'pending' check (status in ('pending', 'paid')),
  created_at timestamptz not null default now(),
  paid_at timestamptz,
  unique (provider, provider_ref),
  unique (booking_id, provider)
);

-- Emails to send. A booking and its emails are saved together, so an email is never lost.
create table public.emails (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid not null references public.bookings on delete cascade,
  visit_id uuid references public.visits on delete cascade,
  kind text not null check (kind in ('booked', 'shop_new', 'late', 'cancelled', 'reminder')),
  recipient text not null,
  -- The same email is never queued twice.
  once_key text not null unique,
  status text not null default 'waiting' check (status in ('waiting', 'sending', 'sent', 'failed')),
  attempts int not null default 0,
  error text,
  send_before timestamptz not null default now() + interval '1 day',
  claimed_at timestamptz,
  sent_at timestamptz,
  created_at timestamptz not null default now()
);
create index on public.emails (status) where status in ('waiting', 'sending');

-- ---------- times ----------

-- A visit takes a place while it is booked, finished, or held by someone who is still booking.
create function private.takes_place(p_status text, p_hold_until timestamptz) returns boolean
language sql stable set search_path = '' as $$
  select p_status in ('booked', 'done', 'no_show') or (p_status = 'held' and p_hold_until > now())
$$;

-- True when one more pet fits for the whole time, clean-up included.
create function private.has_room(p_branch uuid, p_from timestamptz, p_to timestamptz, p_skip uuid default null) returns boolean
language sql stable set search_path = '' as $$
  with near as (
    select v.starts_at, v.busy_until from public.visits v
    where v.branch_id = p_branch and v.starts_at < p_to and v.busy_until > p_from
      and v.id is distinct from p_skip and private.takes_place(v.status, v.hold_until)
  ), moments as (
    select p_from as at union select n.starts_at from near n where n.starts_at > p_from
  )
  select not exists (
    select 1 from moments m
    where (select count(*) from near n where n.starts_at <= m.at and n.busy_until > m.at)
      >= (select b.capacity from public.branches b where b.id = p_branch)
  )
$$;

-- The guard against double bookings. Every change that takes a place waits its turn for the branch,
-- then counts again. Nothing can write to "visits" without passing here.
create function private.guard_visit() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if not private.takes_place(new.status, new.hold_until) then
    return new;
  end if;
  if tg_op = 'UPDATE' and private.takes_place(old.status, old.hold_until)
     and (new.branch_id, new.starts_at, new.busy_until) = (old.branch_id, old.starts_at, old.busy_until) then
    return new;
  end if;
  perform 1 from public.branches b where b.id = new.branch_id for update;
  if not private.has_room(new.branch_id, new.starts_at, new.busy_until, new.id) then
    raise exception 'time_taken';
  end if;
  return new;
end $$;
create trigger guard_visit before insert or update on public.visits
  for each row execute function private.guard_visit();

-- Opening and closing time on one day, in minutes after midnight. No row when closed.
create function private.hours_on(p_branch uuid, p_day date) returns table (opens int, closes int)
language sql stable set search_path = '' as $$
  with special as (
    select s.opens, s.closes from public.special_days s
    where s.branch_id = p_branch and p_day between s.start_date and s.end_date
    order by s.start_date desc limit 1
  ), normal as (
    select (h.day ->> 0)::int as opens, (h.day ->> 1)::int as closes
    from (select b.hours -> extract(dow from p_day)::int as day from public.branches b where b.id = p_branch) h
    where jsonb_typeof(h.day) = 'array'
  )
  select * from (select * from special union all select * from normal where not exists (select 1 from special)) x
  where x.opens is not null
$$;

create function private.is_blocked(p_branch uuid, p_from timestamptz, p_to timestamptz) returns boolean
language sql stable set search_path = '' as $$
  with visit as (
    select p_from at time zone 'Asia/Manila' as s, p_to at time zone 'Asia/Manila' as e
  )
  select exists (
    select 1 from public.blocks x, visit v,
      lateral (select x.starts_at at time zone 'Asia/Manila' as s, x.ends_at at time zone 'Asia/Manila' as e) l
    where x.branch_id = p_branch and case x.repeats
      when 'none' then l.s < v.e and l.e > v.s
      else v.s::date >= l.s::date
        and (x.repeats = 'daily' or extract(dow from v.s) = extract(dow from l.s))
        and l.s::time < v.e::time and l.e::time > v.s::time
    end
  )
$$;

-- Every start time that fits a visit of p_minutes. Starts are offered every 30 minutes from opening time.
-- Grooming must end before a break or closing time. Clean-up may run past it.
-- Staff may book closer and further ahead than customers.
create function private.open_times(p_branch uuid, p_minutes int, p_from date, p_to date, p_staff boolean) returns setof timestamptz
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
    and private.has_room(b.id, t.starts, t.starts + make_interval(mins => p_minutes + b.clean_minutes))
  order by t.starts
$$;

-- How long grooming takes, without clean-up. "Not sure" saves the same time as a big pet.
create function private.visit_minutes(p_service uuid, p_extras uuid[], p_size text) returns int
language sql stable set search_path = '' as $$
  select s.minutes
    + coalesce((select sum(e.minutes) from public.extras e where e.id = any (p_extras) and e.branch_id = s.branch_id), 0)::int
    + case p_size when 'small' then 0 when 'xl' then b.xl_minutes else b.big_minutes end
  from public.services s join public.branches b on b.id = s.branch_id
  where s.id = p_service
$$;

-- ---------- what customers can do, called by the website's server ----------

create function public.customer_times(p_branch uuid, p_minutes int, p_from date, p_to date) returns setof timestamptz
language sql stable security definer set search_path = '' as $$
  select private.open_times(p_branch, p_minutes, p_from, p_to, false)
$$;

-- Creates the booking and its visit. Used by customers (held) and staff (booked).
create function private.new_booking(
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
  insert into public.visits (booking_id, branch_id, starts_at, ends_at, busy_until, status, hold_until, service_name, base_price, extras, size)
    select v_booking.id, p_branch, p_start, p_start + make_interval(mins => v_minutes),
      p_start + make_interval(mins => v_minutes + b.clean_minutes),
      case when v_online then 'held' else 'booked' end, case when v_online then now() + interval '10 minutes' end,
      v_service.name, v_service.price_small, v_extras, p_size
    from public.branches b where b.id = p_branch;
  return v_booking;
end $$;

-- Step 1: keep a time for 10 minutes. Returns the secret for the customer's booking link.
create function public.hold_time(p_branch uuid, p_service uuid, p_extras uuid[], p_size text, p_start timestamptz) returns text
language plpgsql security definer set search_path = '' as $$
declare v_booking public.bookings;
begin
  if (select s.paused from public.shops s join public.branches b on b.shop_id = s.id where b.id = p_branch) is not false then
    raise exception 'shop_paused';
  end if;
  v_booking := private.new_booking(p_branch, p_service, p_extras, p_size, p_start, 'online');
  return v_booking.token;
end $$;

-- The booking, if the customer can still change it.
create function private.open_hold(p_token text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_id uuid;
begin
  select b.id into v_id from public.bookings b where b.token = p_token for update;
  if v_id is null then raise exception 'not_found'; end if;
  if not exists (select 1 from public.visits v where v.booking_id = v_id)
     or exists (select 1 from public.visits v where v.booking_id = v_id and not (v.status = 'held' and v.hold_until > now())) then
    raise exception 'hold_ended';
  end if;
  return v_id;
end $$;

-- Step 2: the customer's and the pet's details.
create function public.save_details(
  p_token text, p_name text, p_email text, p_mobile text,
  p_pet_name text, p_pet_kind text, p_pet_breed text, p_pet_gender text, p_pet_age text, p_answers jsonb
) returns void
language plpgsql security definer set search_path = '' as $$
declare v_id uuid := private.open_hold(p_token);
begin
  if exists (select 1 from public.payments p where p.booking_id = v_id) then raise exception 'already_paying'; end if;
  update public.bookings b set customer_name = trim(p_name), customer_email = lower(trim(p_email)),
    customer_mobile = trim(p_mobile), consent_at = now() where b.id = v_id;
  update public.visits v set pet_name = trim(p_pet_name), pet_kind = p_pet_kind, pet_breed = p_pet_breed,
    pet_gender = p_pet_gender, pet_age = trim(p_pet_age), answers = p_answers where v.booking_id = v_id;
end $$;

-- Step 3: the customer agrees to the prices and rules. The time is then kept for 30 minutes, once.
create function public.agree_to_pay(p_token text) returns void
language plpgsql security definer set search_path = '' as $$
declare v_id uuid := private.open_hold(p_token);
begin
  if (select b.consent_at from public.bookings b where b.id = v_id) is null then raise exception 'no_details'; end if;
  if (select b.agreed_at from public.bookings b where b.id = v_id) is null then
    update public.bookings b set agreed_at = now() where b.id = v_id;
    update public.visits v set hold_until = now() + interval '30 minutes' where v.booking_id = v_id;
  end if;
end $$;

-- The customer goes back before paying. The time opens again.
create function public.release_hold(p_token text) returns void
language sql security definer set search_path = '' as $$
  update public.visits v set hold_until = now() from public.bookings b
  where b.id = v.booking_id and b.token = p_token and v.status = 'held' and v.hold_until > now()
    and not exists (select 1 from public.payments p where p.booking_id = b.id)
$$;

create function private.next_reference(p_branch uuid) returns text
language sql security definer set search_path = '' as $$
  update public.shops s set last_number = s.last_number + 1 from public.branches b
  where b.id = p_branch and s.id = b.shop_id returning s.code || '-' || s.last_number
$$;

-- Step 4: the payment company says the money arrived. Safe to call twice with the same message.
-- Returns 'booked', or 'late' when the time ran out and someone else has it now.
create function public.confirm_payment(p_provider text, p_provider_ref text, p_amount int) returns text
language plpgsql security definer set search_path = '' as $$
declare
  v_payment public.payments;
  v_booking public.bookings;
  v_result text := 'booked';
begin
  select * into v_payment from public.payments p
    where p.provider = p_provider and p.provider_ref = p_provider_ref for update;
  if not found then raise exception 'not_found'; end if;
  if v_payment.amount <> p_amount then raise exception 'wrong_amount'; end if;
  if v_payment.status = 'paid' then
    return case when exists (select 1 from public.visits v where v.booking_id = v_payment.booking_id and v.status = 'late') then 'late' else 'booked' end;
  end if;

  update public.payments p set status = 'paid', paid_at = now() where p.id = v_payment.id;
  begin
    if exists (select 1 from public.visits v where v.booking_id = v_payment.booking_id and v.starts_at <= now()) then
      raise exception 'time_taken';
    end if;
    update public.visits v set status = 'booked', hold_until = null where v.booking_id = v_payment.booking_id;
  exception when raise_exception then
    if sqlerrm <> 'time_taken' then raise; end if;
    update public.visits v set status = 'late', hold_until = null where v.booking_id = v_payment.booking_id;
    v_result := 'late';
  end;
  update public.bookings b set paid_at = now(), reference = private.next_reference(b.branch_id)
    where b.id = v_payment.booking_id returning * into v_booking;

  insert into public.emails (booking_id, kind, recipient, once_key)
    values (v_booking.id, v_result, v_booking.customer_email, v_result || ':' || v_booking.id);
  insert into public.emails (booking_id, kind, recipient, once_key)
    select v_booking.id, 'shop_new', b.notice_email, 'shop_new:' || v_booking.id from public.branches b where b.id = v_booking.branch_id;
  return v_result;
end $$;

-- ---------- who can see what ----------

create function private.my_branches() returns setof uuid
language sql stable security definer set search_path = '' as $$
  select b.id from public.members m join public.branches b on b.shop_id = m.shop_id and (m.role = 'owner' or b.id = m.branch_id)
  where m.user_id = (select auth.uid())
$$;
create function private.my_shops() returns setof uuid
language sql stable security definer set search_path = '' as $$
  select m.shop_id from public.members m where m.user_id = (select auth.uid())
$$;

alter table public.shops enable row level security;
alter table public.branches enable row level security;
alter table public.special_days enable row level security;
alter table public.services enable row level security;
alter table public.extras enable row level security;
alter table public.blocks enable row level security;
alter table public.members enable row level security;
alter table public.bookings enable row level security;
alter table public.visits enable row level security;
alter table public.payments enable row level security;
alter table public.emails enable row level security;

create policy "members see their shop" on public.shops for select to authenticated using (id in (select private.my_shops()));
create policy "members see their branches" on public.branches for select to authenticated using (id in (select private.my_branches()));
create policy "members see special days" on public.special_days for select to authenticated using (branch_id in (select private.my_branches()));
create policy "members see services" on public.services for select to authenticated using (branch_id in (select private.my_branches()));
create policy "members see extras" on public.extras for select to authenticated using (branch_id in (select private.my_branches()));
create policy "members see blocked time" on public.blocks for select to authenticated using (branch_id in (select private.my_branches()));
create policy "members add blocked time" on public.blocks for insert to authenticated with check (branch_id in (select private.my_branches()));
create policy "members remove blocked time" on public.blocks for delete to authenticated using (branch_id in (select private.my_branches()));
create policy "people see their own login" on public.members for select to authenticated using (user_id = (select auth.uid()));
create policy "members see bookings" on public.bookings for select to authenticated using (branch_id in (select private.my_branches()));
create policy "members see visits" on public.visits for select to authenticated using (branch_id in (select private.my_branches()));

-- ---------- what owners and staff can do ----------

create function private.check_branch(p_branch uuid) returns void
language plpgsql stable security definer set search_path = '' as $$
begin
  if p_branch is null or not exists (select 1 from private.my_branches() x where x = p_branch) then raise exception 'not_found'; end if;
end $$;

create function public.staff_times(p_service uuid, p_extras uuid[], p_size text, p_day date) returns setof timestamptz
language plpgsql stable security definer set search_path = '' as $$
declare v_branch uuid := (select s.branch_id from public.services s where s.id = p_service);
begin
  perform private.check_branch(v_branch);
  return query select private.open_times(v_branch, private.visit_minutes(p_service, p_extras, p_size), p_day, p_day, true);
end $$;

-- A phone or walk-in booking. It uses the same places as online bookings and is paid at the shop.
create function public.add_booking(
  p_service uuid, p_extras uuid[], p_size text, p_start timestamptz, p_source text,
  p_name text, p_email text, p_mobile text, p_pet_name text, p_pet_kind text
) returns text
language plpgsql security definer set search_path = '' as $$
declare
  v_branch uuid := (select s.branch_id from public.services s where s.id = p_service);
  v_booking public.bookings;
begin
  perform private.check_branch(v_branch);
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

-- Mark a visit as done or as a no-show, or undo that.
create function public.set_visit_status(p_visit uuid, p_status text) returns void
language plpgsql security definer set search_path = '' as $$
declare v_visit public.visits;
begin
  select * into v_visit from public.visits v where v.id = p_visit for update;
  perform private.check_branch(v_visit.branch_id);
  if p_status not in ('booked', 'done', 'no_show') or v_visit.status not in ('booked', 'done', 'no_show')
     or (p_status <> 'booked' and v_visit.starts_at > now()) then
    raise exception 'bad_choice';
  end if;
  update public.visits v set status = p_status where v.id = p_visit;
end $$;

-- The shop cancels. The time opens again and the customer gets an email.
create function public.cancel_visit(p_visit uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare v_visit public.visits;
begin
  select * into v_visit from public.visits v where v.id = p_visit for update;
  perform private.check_branch(v_visit.branch_id);
  if v_visit.status <> 'booked' then raise exception 'bad_choice'; end if;
  update public.visits v set status = 'cancelled' where v.id = p_visit;
  insert into public.emails (booking_id, visit_id, kind, recipient, once_key)
    select b.id, p_visit, 'cancelled', b.customer_email, 'cancelled:' || p_visit
    from public.bookings b where b.id = v_visit.booking_id and b.customer_email <> '';
end $$;

-- ---------- jobs that run by themselves every few minutes ----------

-- Reminders go out about 1 hour before the visit. A booking made in the last hour gets none.
create function public.queue_reminders() returns void
language sql security definer set search_path = '' as $$
  insert into public.emails (booking_id, visit_id, kind, recipient, once_key, send_before)
  select b.id, v.id, 'reminder', b.customer_email, 'reminder:' || v.id || ':' || extract(epoch from v.starts_at)::bigint, v.starts_at
  from public.visits v join public.bookings b on b.id = v.booking_id
  where v.status = 'booked' and b.customer_email <> ''
    and v.starts_at > now() and v.starts_at <= now() + interval '1 hour'
    and coalesce(b.paid_at, b.created_at) < v.starts_at - interval '1 hour'
  on conflict (once_key) do nothing
$$;

-- Hands out emails to send. Two runs at once never get the same one.
create function public.claim_emails(p_booking uuid default null) returns setof public.emails
language plpgsql security definer set search_path = '' as $$
begin
  update public.emails e set status = 'failed', error = coalesce(e.error, 'Too late to send')
    where e.status in ('waiting', 'sending') and e.send_before < now();
  return query
  update public.emails e set status = 'sending', claimed_at = now(), attempts = e.attempts + 1
  where e.id in (
    select x.id from public.emails x
    where (x.status = 'waiting' or (x.status = 'sending' and x.claimed_at < now() - interval '5 minutes'))
      and (p_booking is null or x.booking_id = p_booking)
      -- Resend's free plan allows few emails at once, so each run sends a small group.
    order by x.created_at limit 20 for update skip locked
  ) returning e.*;
end $$;

create function public.email_result(p_id uuid, p_error text) returns void
language sql security definer set search_path = '' as $$
  update public.emails e set
    status = case when p_error is null then 'sent' when e.attempts >= 6 then 'failed' else 'waiting' end,
    sent_at = case when p_error is null then now() end, error = left(p_error, 500)
  where e.id = p_id
$$;

-- People who stopped before paying did not become customers, so their details are deleted after a day.
-- A booking with a payment request is kept for a week, because the money can still arrive late.
create function public.delete_old_holds() returns void
language sql security definer set search_path = '' as $$
  delete from public.bookings b where b.reference is null
    and b.created_at < now() - case when exists (select 1 from public.payments p where p.booking_id = b.id) then interval '7 days' else interval '1 day' end
$$;

-- ---------- permissions ----------
-- Start from nothing, then allow only what is used. Visitors without a login get nothing at all.

revoke all on all tables in schema public from anon, authenticated, public;
revoke all on all functions in schema public from anon, authenticated, public;
revoke all on all functions in schema private from anon, authenticated, public;
alter default privileges in schema public revoke all on tables from anon, authenticated;
alter default privileges in schema public revoke execute on functions from anon, authenticated, public;

grant usage on schema private to authenticated, service_role;
grant execute on function private.my_branches(), private.my_shops() to authenticated;

grant select on public.shops, public.branches, public.special_days, public.services, public.extras, public.members, public.visits to authenticated;
-- Everything except the secret booking link.
grant select (id, branch_id, source, reference, customer_name, customer_email, customer_mobile, amount, paid_at, created_at) on public.bookings to authenticated;
grant select, insert, delete on public.blocks to authenticated;
grant execute on function public.staff_times, public.add_booking, public.set_visit_status, public.cancel_visit to authenticated;

grant select, insert, update, delete on all tables in schema public to service_role;
grant execute on all functions in schema public to service_role;
grant execute on all functions in schema private to service_role;
