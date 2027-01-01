-- Pet history, pet photos and vaccine cards, promo codes, the notification bell, and what happens after a shop cancels.

-- ---------- small settings ----------

alter table public.branches
  add column facebook text not null default '' check (length(facebook) <= 200),
  -- Customers must show a vaccine card when they book.
  add column needs_card boolean not null default false;
-- The words beside the box customers tick before they pay. Empty means the usual words.
alter table public.shops add column tick text not null default '' check (length(tick) <= 300);

create or replace function public.save_branch(p_branch uuid, p_data jsonb) returns int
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
    facebook = coalesce(trim(p_data ->> 'facebook'), b.facebook),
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

create or replace function public.save_rules(p_branch uuid, p_data jsonb) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.check_branch_owner(p_branch);
  update public.branches b set disclaimer = p_data ->> 'disclaimer', accepts = p_data ->> 'accepts', email_message = p_data ->> 'email_message',
    kg_max = (p_data ->> 'kg_max')::int, allow_biters = (p_data ->> 'allow_biters')::boolean, needs_card = coalesce((p_data ->> 'needs_card')::boolean, b.needs_card), capacity = (p_data ->> 'capacity')::int,
    clean_minutes = (p_data ->> 'clean_minutes')::int, lead_hours = (p_data ->> 'lead_hours')::int, ahead_days = (p_data ->> 'ahead_days')::int,
    cutoff_hours = (p_data ->> 'cutoff_hours')::int, moves = p_data ->> 'moves' where b.id = p_branch;
end $$;

create or replace function public.save_form(p_shop uuid, p_data jsonb) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.check_owner(p_shop);
  if jsonb_typeof(p_data -> 'questions') is distinct from 'array' or length(p_data::text) > 40000 then raise exception 'bad_choice'; end if;
  update public.shops s set questions = p_data -> 'questions', terms = p_data ->> 'terms', tick = coalesce(p_data ->> 'tick', s.tick) where s.id = p_shop;
end $$;

-- ---------- pets ----------

-- Every pet has its own record, and visits belong to it. Name, breed, gender and the customer only help to find the right one.
create table public.pets (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null references public.shops on delete cascade,
  name text not null check (length(name) between 1 and 60),
  kind text not null check (kind in ('Dog', 'Cat')),
  breed text not null default '' check (length(breed) <= 60),
  gender text not null default '' check (length(gender) <= 20),
  age text not null default '' check (length(age) <= 30),
  customer_name text not null default '' check (length(customer_name) <= 120),
  -- The newest one first.
  emails text[] not null default '{}',
  mobile text not null default '' check (length(mobile) <= 30),
  created_at timestamptz not null default now()
);
create index on public.pets (shop_id);
create table public.pet_changes (
  id uuid primary key default gen_random_uuid(),
  pet_id uuid not null references public.pets on delete cascade,
  who text not null,
  words text not null,
  created_at timestamptz not null default clock_timestamp()
);
create index on public.pet_changes (pet_id);

alter table public.visits
  add column pet_id uuid references public.pets on delete set null,
  -- Files in the private "pet-photos" bucket, such as SHOP-ID/abc.jpg
  add column photo text not null default '',
  add column card text not null default '',
  -- What the promo code takes off this visit, in whole pesos.
  add column discount int not null default 0 check (discount >= 0),
  add column cancel_reason text not null default '' check (length(cancel_reason) <= 300),
  -- After the shop cancels, or after a late payment, the customer can ask for the money back.
  add column refund_asked_at timestamptz,
  add column refunded_at timestamptz;
create index on public.visits (pet_id);

create function private.plain(p_text text) returns text
language sql immutable set search_path = '' as $$
  select lower(regexp_replace(trim(p_text), '\s+', ' ', 'g'))
$$;

-- Records that could be this visit's pet, and what is the same. An empty breed or gender was never asked, so it does not count against the pet.
create function private.like_pet(p_visit public.visits) returns table (pet_id uuid, same_email boolean, same_mobile boolean, same_name boolean, same_breed boolean, same_gender boolean, certain boolean)
language sql stable set search_path = '' as $$
  with us as (
    select b.customer_email as email, private.digits(b.customer_mobile) as mobile, r.shop_id from public.bookings b join public.branches r on r.id = b.branch_id where b.id = p_visit.booking_id
  ), near as (
    select p.id, us.email <> '' and us.email = any (p.emails) as email, us.email <> '' as has_email, length(us.mobile) >= 7 and private.digits(p.mobile) = us.mobile as mobile,
      private.plain(p.name) = private.plain(p_visit.pet_name) as name,
      private.plain(p.breed) = private.plain(p_visit.pet_breed) and private.plain(p.breed) not in ('', 'not sure') as breed, p.breed = '' or p_visit.pet_breed = '' as no_breed,
      private.plain(p.gender) = private.plain(p_visit.pet_gender) and private.plain(p.gender) not in ('', 'not sure') as gender, p.gender = '' or p_visit.pet_gender = '' as no_gender
    from us join public.pets p on p.shop_id = us.shop_id and p.kind = p_visit.pet_kind
    where not exists (select 1 from public.visits v where v.booking_id = p_visit.booking_id and v.id <> p_visit.id and v.pet_id = p.id)
  ), judged as (
    select n.*, case when n.has_email then n.email else n.mobile end as customer from near n
  ), sure as (
    select j.*, j.customer and j.name and (j.breed or j.no_breed) and (j.gender or j.no_gender) as exact from judged j
  )
  select s.id, s.email, s.mobile, s.name, s.breed, s.gender, s.exact and (select count(*) from sure x where x.exact) = 1
  from sure s
  where case when exists (select 1 from sure x where x.exact) then s.exact
    when s.customer then s.name or (s.breed and s.gender)
    else s.mobile and s.name and s.breed and s.gender end
$$;

create function private.new_pet(p_visit public.visits) returns uuid
language sql security definer set search_path = '' as $$
  insert into public.pets (shop_id, name, kind, breed, gender, age, customer_name, emails, mobile)
    select r.shop_id, p_visit.pet_name, p_visit.pet_kind, p_visit.pet_breed, p_visit.pet_gender, p_visit.pet_age, b.customer_name, array_remove(array[b.customer_email], ''), b.customer_mobile
    from public.bookings b join public.branches r on r.id = b.branch_id where b.id = p_visit.booking_id
  returning id
$$;

-- Joins a visit to a record, and fills in what the record did not have yet.
create function private.join_pet(p_visit public.visits, p_pet uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare v_booking public.bookings := (select b from public.bookings b where b.id = p_visit.booking_id);
begin
  update public.visits v set pet_id = p_pet where v.id = p_visit.id;
  update public.pets p set breed = case when p.breed = '' then p_visit.pet_breed else p.breed end, gender = case when p.gender = '' then p_visit.pet_gender else p.gender end,
    age = case when p_visit.pet_age <> '' then p_visit.pet_age else p.age end, mobile = case when p.mobile = '' then v_booking.customer_mobile else p.mobile end,
    emails = case when v_booking.customer_email <> '' then array_prepend(v_booking.customer_email, array_remove(p.emails, v_booking.customer_email)) else p.emails end
    where p.id = p_pet;
end $$;

-- After booking: joins the right record, or starts a new one. With a doubt it waits, and staff are asked.
create function private.link_pet(p_visit public.visits) returns void
language plpgsql security definer set search_path = '' as $$
declare v_pet uuid;
begin
  if p_visit.pet_id is not null or p_visit.pet_name = '' or p_visit.pet_kind = '' then return; end if;
  select l.pet_id into v_pet from private.like_pet(p_visit) l where l.certain;
  if v_pet is null and exists (select 1 from private.like_pet(p_visit)) then return; end if;
  perform private.join_pet(p_visit, coalesce(v_pet, private.new_pet(p_visit)));
end $$;

do $$
declare v public.visits;
begin
  for v in select x.* from public.visits x join public.bookings b on b.id = x.booking_id where b.reference is not null order by x.created_at, x.id loop perform private.link_pet(v); end loop;
end $$;

-- Owners may see every pet of the shop. Staff may see pets that come to their branch.
create function private.pet_can(p_pet uuid, p_what text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.pets p join public.members m on m.shop_id = p.shop_id and m.role = 'owner' where p.id = p_pet and m.user_id = (select auth.uid()))
    or exists (select 1 from public.visits v where v.pet_id = p_pet and v.branch_id in (select private.my_branches()) and (p_what = '' or private.can(v.branch_id, p_what)))
$$;
create function private.check_pet(p_pet uuid, p_what text) returns void
language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.pet_can(p_pet, '') then raise exception 'not_found'; end if;
  if not private.pet_can(p_pet, p_what) then raise exception 'not_allowed'; end if;
end $$;
create function private.pet_change(p_pet uuid, p_words text) returns void
language sql security definer set search_path = '' as $$
  insert into public.pet_changes (pet_id, who, words)
    select p_pet, coalesce((select nullif(m.name, '') from public.members m where m.user_id = (select auth.uid()) limit 1), 'Owner'), p_words
$$;

-- The records staff must choose from, for a visit without one.
create function public.pet_matches(p_visit uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v public.visits; v_contact boolean;
begin
  select * into v from public.visits x where x.id = p_visit;
  perform private.check_branch(v.branch_id);
  if v.pet_id is not null or v.status in ('held', 'cancelled', 'late') then return '[]'; end if;
  -- The details of a record may have changed since. Then there is nothing to ask any more.
  if not exists (select 1 from private.like_pet(v)) then perform private.link_pet(v); return '[]'; end if;
  v_contact := private.can(v.branch_id, 'contact');
  return (select jsonb_agg(jsonb_build_object('id', p.id, 'name', p.name, 'breed', p.breed, 'gender', p.gender, 'email', case when v_contact then coalesce(p.emails[1], '') end, 'mobile', case when v_contact then p.mobile end,
      'same_email', l.same_email, 'same_mobile', l.same_mobile, 'same_name', l.same_name, 'same_breed', l.same_breed, 'same_gender', l.same_gender, 'last', o.starts_at, 'came', o.status in ('ready', 'done')) order by o.starts_at desc nulls last)
    from private.like_pet(v) l join public.pets p on p.id = l.pet_id
    left join lateral (select x.starts_at, x.status from public.visits x where x.pet_id = p.id and x.status in ('booked', 'started', 'ready', 'declined', 'done') order by x.starts_at desc limit 1) o on true);
end $$;

-- Staff asked the customer: the same pet, or without p_pet a different one.
create function public.choose_pet(p_visit uuid, p_pet uuid default null) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v public.visits := private.staff_visit(p_visit, 'checkin'); v_pet uuid := p_pet; v_reference text := (select b.reference from public.bookings b where b.id = v.booking_id);
begin
  if v.pet_id is not null or (p_pet is not null and not exists (select 1 from private.like_pet(v) l where l.pet_id = p_pet)) then raise exception 'bad_choice'; end if;
  if p_pet is null then v_pet := private.new_pet(v); end if;
  perform private.join_pet(v, v_pet);
  perform private.pet_change(v_pet, 'Confirmed that booking ' || v_reference || case when p_pet is null then ' is a different pet' else ' is the same pet' end);
  return v_pet;
end $$;

create function public.split_pet(p_visit uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v public.visits := private.staff_visit(p_visit, 'checkin'); v_old uuid := v.pet_id; v_pet uuid; v_reference text := (select b.reference from public.bookings b where b.id = v.booking_id);
begin
  if (select count(*) from public.visits x where x.pet_id = v_old) < 2 then raise exception 'bad_choice'; end if;
  v_pet := private.new_pet(v);
  update public.visits x set pet_id = v_pet where x.id = v.id;
  perform private.pet_change(v_old, 'Removed booking ' || v_reference || ', because it was a different pet');
  perform private.pet_change(v_pet, 'Moved here from another record of ' || (select p.name from public.pets p where p.id = v_old));
  return v_pet;
end $$;

create function public.fix_pet(p_pet uuid, p_data jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare v_old public.pets; v_new public.pets; v_email text := lower(trim(p_data ->> 'email'));
begin
  perform private.check_pet(p_pet, 'checkin');
  perform private.check_pet(p_pet, 'contact');
  if trim(p_data ->> 'name') = '' or trim(p_data ->> 'customer_name') = '' then raise exception 'bad_choice'; end if;
  select * into v_old from public.pets p where p.id = p_pet for update;
  update public.pets p set name = trim(p_data ->> 'name'), breed = p_data ->> 'breed', gender = p_data ->> 'gender', age = trim(p_data ->> 'age'), customer_name = trim(p_data ->> 'customer_name'), mobile = trim(p_data ->> 'mobile'),
    emails = case when v_email = coalesce(p.emails[1], '') then p.emails when v_email = '' then '{}' else array[v_email] end where p.id = p_pet returning * into v_new;
  if v_old is distinct from v_new then
    perform private.pet_change(p_pet, 'Corrected details from ' || concat_ws(', ', nullif(v_old.name, ''), nullif(v_old.breed, ''), nullif(v_old.gender, ''), v_old.emails[1]) || ' to ' || concat_ws(', ', nullif(v_new.name, ''), nullif(v_new.breed, ''), nullif(v_new.gender, ''), v_new.emails[1]));
  end if;
end $$;

-- One pet with every visit at any branch of the shop.
create function public.pet_history(p_pet uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare v_contact boolean; v_checkin boolean;
begin
  perform private.check_pet(p_pet, '');
  v_contact := private.pet_can(p_pet, 'contact');
  v_checkin := private.pet_can(p_pet, 'checkin');
  return (select jsonb_build_object('id', p.id, 'name', p.name, 'kind', p.kind, 'breed', p.breed, 'gender', p.gender, 'age', p.age,
      'customer_name', case when v_contact then p.customer_name else '' end, 'email', case when v_contact then coalesce(p.emails[1], '') else '' end, 'mobile', case when v_contact then p.mobile else '' end,
      'visits', coalesce((select jsonb_agg(jsonb_build_object('id', v.id, 'branch_id', v.branch_id, 'branch', r.name, 'reference', b.reference, 'starts_at', v.starts_at, 'service_name', v.service_name, 'extras', v.extras, 'status', v.status,
          'size', v.seen_size, 'knots', v.seen_knots, 'note', v.note, 'mine', v.branch_id in (select private.my_branches()), 'photo', v.photo <> '', 'card', v.card <> '',
          'price', case when v_checkin then v.base_price + coalesce((select sum((x ->> 'price')::int) from jsonb_array_elements(v.extras) x), 0) - v.discount + v.size_charge + v.knots_charge end) order by v.starts_at desc)
        from public.visits v join public.bookings b on b.id = v.booking_id join public.branches r on r.id = v.branch_id
        where v.pet_id = p.id and v.status in ('booked', 'started', 'ready', 'declined', 'done', 'no_show')), '[]'),
      'changes', case when v_contact then coalesce((select jsonb_agg(jsonb_build_object('id', c.id, 'who', c.who, 'words', c.words, 'at', c.created_at) order by c.created_at desc) from public.pet_changes c where c.pet_id = p.id), '[]') else '[]' end)
    from public.pets p where p.id = p_pet);
end $$;

-- Now by the pet's record. Staff see it only for visits of their own branch.
create or replace function public.earlier_visits(p_visits uuid[]) returns table (visit uuid, earlier uuid, starts_at timestamptz, note text)
language sql stable security definer set search_path = '' as $$
  select v.id, o.id, o.starts_at, o.note
  from public.visits v join public.visits o on o.pet_id = v.pet_id and o.id <> v.id and o.status in ('ready', 'done') and o.starts_at < v.starts_at
  where v.id = any (p_visits) and v.branch_id in (select private.my_branches())
  order by o.starts_at desc
$$;

-- ---------- pet photos and vaccine cards ----------

-- Private: no public address, and no rule lets anyone in. The website's server shows a picture only to the shop's owner and staff.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
  values ('pet-photos', 'pet-photos', false, 2000000, '{image/jpeg}') on conflict (id) do nothing;

-- ---------- promo codes ----------

-- The dates count when the customer books, not when they visit.
create table public.promos (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null references public.shops on delete cascade,
  code text not null check (code ~ '^[A-Z0-9]{3,20}$'),
  percent int check (percent between 1 and 99),
  amount int check (amount > 0),
  start_date date not null,
  end_date date not null,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  unique (shop_id, code),
  check (num_nonnulls(percent, amount) = 1),
  check (end_date >= start_date)
);
-- Copied, so changing a code does not touch bookings that used it.
alter table public.bookings add column promo_code text not null default '', add column promo_percent int, add column promo_amount int;
grant select (promo_code, promo_percent, promo_amount) on public.bookings to authenticated;

create function public.save_promo(p_shop uuid, p_data jsonb, p_id uuid default null) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_code text := upper(trim(p_data ->> 'code'));
  v_amount int := (p_data ->> 'amount')::int;
  v_lowest int := (select min(s.price_small) from public.services s join public.branches b on b.id = s.branch_id where b.shop_id = p_shop and not s.hidden and s.price_small > 0);
begin
  perform private.check_owner(p_shop);
  if v_amount is not null and v_amount >= coalesce(v_lowest, 0) then raise exception 'promo_too_much'; end if;
  if (p_data ->> 'end_date')::date < (p_data ->> 'start_date')::date then raise exception 'promo_dates'; end if;
  if p_id is null then
    if exists (select 1 from public.promos p where p.shop_id = p_shop and p.code = v_code) then raise exception 'promo_exists'; end if;
    if (select count(*) from public.promos p where p.shop_id = p_shop) >= 200 then raise exception 'bad_choice'; end if;
    insert into public.promos (shop_id, code, percent, amount, start_date, end_date)
      values (p_shop, v_code, (p_data ->> 'percent')::int, v_amount, (p_data ->> 'start_date')::date, (p_data ->> 'end_date')::date);
  else
    update public.promos p set percent = (p_data ->> 'percent')::int, amount = v_amount, start_date = (p_data ->> 'start_date')::date, end_date = (p_data ->> 'end_date')::date, active = (p_data ->> 'active')::boolean
      where p.id = p_id and p.shop_id = p_shop;
    if not found then raise exception 'not_found'; end if;
  end if;
end $$;

-- What each visit costs online after the code, and the total. A fixed amount comes off once, from the first pet.
create function private.price_booking(p_booking uuid) returns void
language sql security definer set search_path = '' as $$
  with cost as (
    select v.id, v.base_price + coalesce((select sum((x ->> 'price')::int) from jsonb_array_elements(v.extras) x), 0) as gross, row_number() over (order by v.created_at, v.id) as n, b.promo_percent, b.promo_amount
    from public.visits v join public.bookings b on b.id = v.booking_id where b.id = p_booking
  ), off as (
    select c.id, c.gross, greatest(0, least(c.gross - 1, case when c.promo_percent is not null then round(c.gross * c.promo_percent / 100.0) when c.promo_amount is not null and c.n = 1 then c.promo_amount else 0 end))::int as discount from cost c
  ), saved as (
    update public.visits v set discount = o.discount from off o where v.id = o.id and v.discount <> o.discount
  )
  update public.bookings b set amount = (select sum(o.gross - o.discount) from off o) where b.id = p_booking
$$;

-- Adds a code to a booking that is not paid yet, or removes it with an empty one. Says what happened.
create function public.use_promo(p_token text, p_code text) returns text
language plpgsql security definer set search_path = '' as $$
declare
  v_id uuid := private.open_pets(p_token);
  v_today date := (now() at time zone 'Asia/Manila')::date;
  p public.promos;
begin
  if trim(p_code) <> '' then
    select x.* into p from public.promos x join public.branches r on r.shop_id = x.shop_id join public.bookings b on b.branch_id = r.id where b.id = v_id and x.code = upper(trim(p_code));
    if not found then return 'unknown'; end if;
    if p.end_date < v_today then return 'ended'; end if;
    if not p.active then return 'off'; end if;
    if p.start_date > v_today then return p.start_date::text; end if;
  end if;
  update public.bookings b set promo_code = coalesce(p.code, ''), promo_percent = p.percent, promo_amount = p.amount where b.id = v_id;
  perform private.price_booking(v_id);
  return case when p.id is null then 'removed' else 'added' end;
end $$;

create or replace function private.add_visit(
  p_booking public.bookings, p_service uuid, p_extras uuid[], p_size text, p_start timestamptz, p_hold_until timestamptz
) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_service public.services;
  v_extras jsonb;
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
  select coalesce(jsonb_agg(jsonb_build_object('name', e.name, 'price', e.price) order by e.position), '[]') into v_extras
    from public.extras e where e.id = any (p_extras) and e.branch_id = p_booking.branch_id;
  insert into public.visits (booking_id, branch_id, starts_at, ends_at, busy_until, status, hold_until, service_name, base_price, extras, size, price_big, price_xl, knots_some, knots_heavy)
    select p_booking.id, b.id, p_start, p_start + make_interval(mins => v_minutes), p_start + make_interval(mins => v_minutes + b.clean_minutes),
      case when v_online then 'held' else 'booked' end, p_hold_until,
      v_service.name, v_service.price_small, v_extras, p_size, v_service.price_big, v_service.price_xl, v_service.knots_some, v_service.knots_heavy
    from public.branches b where b.id = p_booking.branch_id;
  if v_online then perform private.price_booking(p_booking.id); end if;
end $$;

create or replace function public.drop_pet(p_token text, p_visit uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare v_id uuid := private.open_pets(p_token);
begin
  if (select count(*) from public.visits v where v.booking_id = v_id) < 2 then raise exception 'bad_choice'; end if;
  delete from public.visits v where v.id = p_visit and v.booking_id = v_id;
  perform private.price_booking(v_id);
end $$;

create or replace function private.income(p_visit public.visits, p_paid_online boolean) returns int
language sql stable set search_path = '' as $$
  select case when p_visit.status in ('booked', 'started', 'ready', 'declined', 'done', 'no_show') then
    case when p_paid_online then p_visit.base_price + coalesce((select sum((x ->> 'price')::int) from jsonb_array_elements(p_visit.extras) x), 0)::int - p_visit.discount else 0 end
    + case when p_visit.shop_paid is not null then p_visit.shop_due else 0 end
  else 0 end
$$;

-- The customer's photo of the pet or of its vaccine card. An empty path takes it away.
create function public.save_pet_picture(p_token text, p_visit uuid, p_what text, p_path text) returns void
language plpgsql security definer set search_path = '' as $$
declare v_id uuid := private.open_pets(p_token);
begin
  perform private.check_pictures((select r.shop_id from public.bookings b join public.branches r on r.id = b.branch_id where b.id = v_id), array[p_path]);
  if p_what not in ('photo', 'card') then raise exception 'bad_choice'; end if;
  update public.visits v set photo = case p_what when 'photo' then p_path else v.photo end, card = case p_what when 'card' then p_path else v.card end where v.id = p_visit and v.booking_id = v_id;
  if not found then raise exception 'not_found'; end if;
end $$;

-- Pictures of bookings that were never finished, or that were changed for another one. The 5-minute job deletes them.
create function public.unused_pictures() returns setof text
language sql stable security definer set search_path = '' as $$
  select o.name from storage.objects o
  where o.bucket_id = 'pet-photos' and o.created_at < now() - interval '1 day' and not exists (select 1 from public.visits v where v.photo = o.name or v.card = o.name)
  limit 100
$$;
create index on public.visits (photo) where photo <> '';
create index on public.visits (card) where card <> '';

-- ---------- the notification bell ----------

create table public.notes (
  id uuid primary key default gen_random_uuid(),
  branch_id uuid not null references public.branches on delete cascade,
  visit_id uuid not null references public.visits on delete cascade,
  kind text not null check (kind in ('booking', 'request', 'moved', 'cancel', 'late', 'refund')),
  -- As they were at that moment.
  pet_name text not null,
  starts_at timestamptz not null,
  created_at timestamptz not null default clock_timestamp()
);
create index on public.notes (branch_id, created_at desc);
-- Every login has its own read marks.
create table public.note_reads (
  note_id uuid not null references public.notes on delete cascade,
  user_id uuid not null references auth.users on delete cascade,
  primary key (note_id, user_id)
);
create index on public.note_reads (user_id);

-- Someone who did it at the shop already knows, so it is not new to them.
create function private.note(p_visit public.visits, p_kind text, p_when timestamptz) returns void
language plpgsql security definer set search_path = '' as $$
declare v_id uuid;
begin
  insert into public.notes (branch_id, visit_id, kind, pet_name, starts_at) values (p_visit.branch_id, p_visit.id, p_kind, p_visit.pet_name, p_when) returning id into v_id;
  if (select auth.uid()) is not null then insert into public.note_reads (note_id, user_id) values (v_id, (select auth.uid())); end if;
end $$;

-- Owners see every branch. Staff see new bookings at theirs, and the rest if they may manage bookings. An answered request is not new any more.
create function private.my_notes() returns table (id uuid, branch_id uuid, visit_id uuid, kind text, pet_name text, starts_at timestamptz, created_at timestamptz, unread boolean)
language sql stable security definer set search_path = '' as $$
  select n.id, n.branch_id, n.visit_id, n.kind, n.pet_name, n.starts_at, n.created_at,
    not exists (select 1 from public.note_reads r where r.note_id = n.id and r.user_id = (select auth.uid())) and (n.kind <> 'request' or v.ask_starts_at is not null)
  from public.notes n join public.visits v on v.id = n.visit_id
  where n.branch_id in (select b from private.my_branches() b where private.can(b, 'manage')) or (n.kind = 'booking' and n.branch_id in (select private.my_branches()))
$$;
create function public.my_notes(p_limit int) returns jsonb
language sql stable security definer set search_path = '' as $$
  with mine as materialized (select * from private.my_notes())
  select jsonb_build_object('unread', (select count(*) from mine where unread), 'rows', coalesce((select jsonb_agg(to_jsonb(x) order by x.created_at desc) from (select * from mine order by created_at desc limit least(p_limit, 100)) x), '[]'))
$$;
create function public.read_notes(p_note uuid default null) returns void
language sql security definer set search_path = '' as $$
  insert into public.note_reads (note_id, user_id) select n.id, (select auth.uid()) from private.my_notes() n where n.unread and (p_note is null or n.id = p_note) on conflict do nothing
$$;

create or replace function public.delete_old_holds() returns void
language sql security definer set search_path = '' as $$
  delete from public.bookings b where b.reference is null
    and b.created_at < now() - case when exists (select 1 from public.payments p where p.booking_id = b.id) then interval '7 days' else interval '1 day' end;
  delete from public.notes n where n.created_at < now() - interval '60 days';
$$;

-- ---------- booking, moving and cancelling, now with the bell and the pet's record ----------

alter table public.emails drop constraint emails_kind_check,
  add constraint emails_kind_check check (kind in ('booked', 'shop_new', 'late', 'cancelled', 'reminder', 'moved', 'shop_moved', 'shop_ask', 'move_declined', 'ready', 'ended', 'shop_refund', 'refunded'));

-- After a booking is made: find each pet's record, and tell the shop.
create function private.booked(p_booking uuid, p_kind text) returns void
language plpgsql security definer set search_path = '' as $$
declare v public.visits;
begin
  for v in select * from public.visits x where x.booking_id = p_booking order by x.created_at, x.id loop
    perform private.link_pet(v);
    perform private.note(v, p_kind, v.starts_at);
  end loop;
end $$;

create or replace function public.confirm_payment(p_provider text, p_provider_ref text, p_amount int) returns text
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
  perform private.booked(v_booking.id, case v_result when 'late' then 'late' else 'booking' end);

  insert into public.emails (booking_id, kind, recipient, once_key)
    values (v_booking.id, v_result, v_booking.customer_email, v_result || ':' || v_booking.id);
  insert into public.emails (booking_id, kind, recipient, once_key)
    select v_booking.id, 'shop_new', b.notice_email, 'shop_new:' || v_booking.id from public.branches b where b.id = v_booking.branch_id;
  return v_result;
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
  perform private.booked(v_booking.id, 'booking');
  if v_booking.customer_email <> '' then
    insert into public.emails (booking_id, kind, recipient, once_key)
      values (v_booking.id, 'booked', v_booking.customer_email, 'booked:' || v_booking.id);
  end if;
  return v_booking.reference;
end $$;

create or replace function private.move_visit(p_visit public.visits, p_start timestamptz) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if p_visit.refunded_at is not null then raise exception 'bad_choice'; end if;
  update public.visits v set status = 'booked', hold_until = null, starts_at = p_start, ends_at = p_start + (v.ends_at - v.starts_at), busy_until = p_start + (v.busy_until - v.starts_at),
    ask_starts_at = null, ask_ends_at = null, ask_busy_until = null, cancel_reason = '', refund_asked_at = null where v.id = p_visit.id;
  -- A reminder about the old time must not go out.
  update public.emails e set status = 'failed', error = 'The visit was rescheduled' where e.visit_id = p_visit.id and e.kind = 'reminder' and e.status = 'waiting';
  perform private.tell(p_visit, 'moved');
  perform private.note(p_visit, 'moved', p_start);
end $$;

-- After the shop cancels, or after a late payment, the customer can choose any new time, without the cutoff.
create or replace function private.my_visit(p_token text, p_visit uuid) returns public.visits
language plpgsql security definer set search_path = '' as $$
declare v public.visits;
begin
  select x.* into v from public.visits x join public.bookings b on b.id = x.booking_id where x.id = p_visit and b.token = p_token for update of x;
  if not found then raise exception 'not_found'; end if;
  if v.status in ('cancelled', 'late') and v.refund_asked_at is null and v.refunded_at is null then return v; end if;
  if v.status <> 'booked' then raise exception 'not_found'; end if;
  if v.ask_starts_at is not null then raise exception 'already_asked'; end if;
  if v.starts_at < now() + make_interval(hours => (select b.cutoff_hours from public.branches b where b.id = v.branch_id)) or v.starts_at <= now() then raise exception 'too_late'; end if;
  return v;
end $$;

create or replace function public.customer_move(p_token text, p_visit uuid, p_start timestamptz) returns text
language plpgsql security definer set search_path = '' as $$
declare v public.visits := private.my_visit(p_token, p_visit);
begin
  perform private.check_time(v, p_start, false);
  if v.status = 'booked' and (select b.moves from public.branches b where b.id = v.branch_id) = 'approve' then
    update public.visits x set ask_starts_at = p_start, ask_ends_at = p_start + (x.ends_at - x.starts_at), ask_busy_until = p_start + (x.busy_until - x.starts_at) where x.id = v.id;
    perform private.tell(v, 'shop_ask');
    perform private.note(v, 'request', p_start);
    return 'asked';
  end if;
  perform private.move_visit(v, p_start);
  perform private.tell(v, 'shop_moved');
  return 'moved';
end $$;

-- The customer wants the money back instead of a new time.
create function public.ask_refund(p_token text, p_visit uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare v public.visits := private.my_visit(p_token, p_visit);
begin
  if v.status not in ('cancelled', 'late') or (select b.paid_at from public.bookings b where b.id = v.booking_id) is null then raise exception 'bad_choice'; end if;
  update public.visits x set refund_asked_at = now() where x.id = v.id;
  perform private.tell(v, 'shop_refund');
  perform private.note(v, 'refund', v.starts_at);
end $$;

-- The shop sent the money back. Until PayMongo is connected, the shop does that by itself.
create function public.refund_sent(p_visit uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare v public.visits := private.staff_visit(p_visit, 'manage');
begin
  if v.status not in ('cancelled', 'late', 'ended') or v.refunded_at is not null or (select b.paid_at from public.bookings b where b.id = v.booking_id) is null then raise exception 'bad_choice'; end if;
  update public.visits x set refunded_at = now() where x.id = v.id;
  perform private.tell(v, 'refunded');
end $$;

drop function public.cancel_visit(uuid);
create function public.cancel_visit(p_visit uuid, p_reason text default '') returns void
language plpgsql security definer set search_path = '' as $$
declare v public.visits := private.staff_visit(p_visit, 'manage');
begin
  if v.status <> 'booked' then raise exception 'bad_choice'; end if;
  update public.visits x set status = 'cancelled', cancel_reason = trim(p_reason) where x.id = p_visit;
  perform private.tell(v, 'cancelled');
  perform private.note(v, 'cancel', v.starts_at);
end $$;

-- The same as before, and a promo code also lowers what is still to pay.
create or replace function private.start_visit(p_visit public.visits, p_base_only boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_branch public.branches := (select b from public.branches b where b.id = p_visit.branch_id);
  v_booking public.bookings := (select b from public.bookings b where b.id = p_visit.booking_id);
  v_size int := case p_visit.seen_size when 'big' then greatest(0, p_visit.price_big - p_visit.base_price) when 'xl' then greatest(0, p_visit.price_xl - p_visit.base_price) else 0 end;
  v_knots int := case p_visit.seen_knots when 'some' then p_visit.knots_some when 'heavy' then p_visit.knots_heavy else 0 end;
  v_base int := case when v_booking.paid_at is null then p_visit.base_price + coalesce((select sum((x ->> 'price')::int) from jsonb_array_elements(p_visit.extras) x), 0) - p_visit.discount else 0 end;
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

-- ---------- lists: the same as before, with the promo code and links to each pet's history ----------

create or replace function public.find_visits(p_shop uuid, p_filter jsonb) returns jsonb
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
    select v.*, b.reference, b.customer_name, b.paid_at, b.promo_code, r.name as branch,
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
      'status', p.status, 'online', p.paid_at is not null, 'base_price', p.base_price, 'discount', p.discount, 'promo', p.promo_code, 'refund', case when p.refunded_at is not null then 'sent' when p.refund_asked_at is not null then 'asked' end, 'shop_paid', p.shop_paid, 'shop_due', p.shop_due) order by p.n)
      from page p where p.n > v_page * 10 and p.n <= v_page * 10 + 10), '[]'),
    'services', (select coalesce(jsonb_agg(x.service_name order by x.service_name), '[]') from (select distinct v.service_name from public.visits v join public.branches r on r.id = v.branch_id where r.shop_id = p_shop and v.status <> 'held') x))
    into v_result;
  return v_result;
end $$;

create or replace function public.customer_list() returns jsonb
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
      (select jsonb_agg(jsonb_build_object('id', x.pet_id, 'name', x.name) order by x.name) from (select m2.pet_id, min(initcap(trim(m2.pet_name))) as name from mine m2 where m2.who = mine.who and m2.pet_id is not null group by m2.pet_id) x) as records,
      count(*) filter (where status in ('ready', 'done')) as visits, max(starts_at) filter (where status in ('ready', 'done')) as last_visit, case when bool_and(money) then sum(income) end as paid
    from mine group by who
  )
  select coalesce(jsonb_agg(jsonb_build_object('name', name, 'mobile', mobile, 'email', email, 'pets', pets, 'records', coalesce(records, '[]'), 'visits', visits, 'last_visit', last_visit, 'paid', paid)
    order by last_visit desc nulls last, lower(name)), '[]') from people
$$;

-- ---------- who may do what ----------

alter table public.pets enable row level security;
alter table public.pet_changes enable row level security;
alter table public.promos enable row level security;
alter table public.notes enable row level security;
alter table public.note_reads enable row level security;
revoke all on public.pets, public.pet_changes, public.promos, public.notes, public.note_reads from public, anon, authenticated;
grant select, insert, update, delete on public.pets, public.pet_changes, public.promos, public.notes, public.note_reads to service_role;
grant select on public.promos to authenticated;
create policy "owners see promo codes" on public.promos for select to authenticated
  using (exists (select 1 from public.members m where m.shop_id = promos.shop_id and m.user_id = (select auth.uid()) and m.role = 'owner'));

revoke all on function private.plain, private.like_pet, private.new_pet, private.join_pet, private.link_pet, private.pet_can, private.check_pet, private.pet_change, private.price_booking, private.note, private.my_notes, private.booked from public, anon, authenticated;
revoke all on function public.pet_matches, public.choose_pet, public.split_pet, public.fix_pet, public.pet_history, public.save_promo, public.use_promo, public.save_pet_picture, public.unused_pictures, public.my_notes, public.read_notes,
  public.ask_refund, public.refund_sent, public.cancel_visit from public, anon, authenticated, service_role;
grant execute on function public.pet_matches, public.choose_pet, public.split_pet, public.fix_pet, public.pet_history, public.save_promo, public.my_notes, public.read_notes, public.refund_sent, public.cancel_visit to authenticated;
grant execute on function public.use_promo, public.save_pet_picture, public.unused_pictures, public.ask_refund to service_role;


-- ==================== the system administrator ====================

-- The system administrator: who the clients are, their plans and payments, and who can log in.
--
-- Rules that matter:
--   * The list of administrators is in "private", which no login and no part of the website can write to.
--     An administrator is added by hand in Supabase's SQL editor. See README.md.
--   * Nothing here can be read straight from a table. Every function below checks the login first,
--     so the address of a page or a function gives an owner or a staff member nothing.

create table private.admins (
  user_id uuid primary key references auth.users on delete cascade,
  added_at timestamptz not null default now()
);

-- How to reach each client. Only administrators see this, never the shop.
create table private.clients (
  shop_id uuid primary key references public.shops on delete cascade,
  owner_name text not null default '' check (length(owner_name) <= 80),
  mobile text not null default '' check (length(mobile) <= 40),
  email text not null default '' check (length(email) <= 254),
  best_way text not null default 'Mobile' check (best_way in ('Mobile', 'Email')),
  best_time text not null default '' check (length(best_time) <= 80),
  second_name text not null default '' check (length(second_name) <= 80),
  second_mobile text not null default '' check (length(second_mobile) <= 40),
  facebook text not null default '' check (length(facebook) <= 200),
  client_since date not null default (now() at time zone 'Asia/Manila')::date,
  about text not null default '' check (length(about) <= 2000)
);

-- What new shops start with. Prices are whole pesos and samples, not final.
create table private.default_plan (
  only_one boolean primary key default true check (only_one),
  logins int not null default 2 check (logins between 1 and 1000),
  login_price int not null default 100 check (login_price between 0 and 1000000),
  branches int not null default 1 check (branches between 1 and 1000),
  branch_price int not null default 500 check (branch_price between 0 and 1000000),
  -- Empty means no limit.
  bookings int default 100 check (bookings between 0 and 1000000),
  booking_price int not null default 20 check (booking_price between 0 and 1000000),
  price int not null default 999 check (price between 0 and 1000000),
  trial_days int not null default 14 check (trial_days between 0 and 365),
  grace_days int not null default 7 check (grace_days between 0 and 365),
  discount int not null default 0 check (discount between 0 and 1000000),
  discount_ends date
);
insert into private.default_plan default values;

create table private.plans (
  shop_id uuid primary key references public.shops on delete cascade,
  like private.default_plan including defaults including constraints,
  extra_logins int not null default 0 check (extra_logins between 0 and 1000),
  extra_branches int not null default 0 check (extra_branches between 0 and 1000),
  started_on date not null,
  due_on date not null,
  in_trial boolean not null,
  -- Set while the shop uses more than its plan includes. Nothing is removed by itself.
  over_until date,
  paused_reason text not null default ''
);
alter table private.plans drop column only_one;

create table private.plan_payments (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null references public.shops on delete cascade,
  paid_on date not null default (now() at time zone 'Asia/Manila')::date,
  -- The month this payment was for. The same month cannot be saved twice.
  due_on date not null,
  amount int not null check (amount between 0 and 10000000),
  how text not null check (how in ('Bank transfer', 'QR Ph', 'Cash')),
  unique (shop_id, due_on)
);

alter table private.admins enable row level security;
alter table private.clients enable row level security;
alter table private.default_plan enable row level security;
alter table private.plans enable row level security;
alter table private.plan_payments enable row level security;
revoke all on private.admins, private.clients, private.default_plan, private.plans, private.plan_payments from public, anon, authenticated, service_role;

create function private.today() returns date language sql stable set search_path = '' as $$
  select (now() at time zone 'Asia/Manila')::date
$$;

-- Every shop has a client record and a plan, however it was added.
create function private.start_plan() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into private.clients (shop_id, client_since) values (new.id, private.today());
  insert into private.plans (shop_id, logins, login_price, branches, branch_price, bookings, booking_price, price, trial_days, grace_days,
      discount, discount_ends, started_on, due_on, in_trial)
    select new.id, d.logins, d.login_price, d.branches, d.branch_price, d.bookings, d.booking_price, d.price, d.trial_days, d.grace_days,
      d.discount, d.discount_ends, private.today(), private.today() + d.trial_days, d.trial_days > 0
    from private.default_plan d;
  return new;
end $$;

insert into private.clients (shop_id, client_since) select s.id, (s.created_at at time zone 'Asia/Manila')::date from public.shops s;
insert into private.plans (shop_id, extra_logins, extra_branches, started_on, due_on, in_trial)
  select s.id, greatest(0, (select count(*) from public.members m where m.shop_id = s.id) - d.logins),
    greatest(0, (select count(*) from public.branches b where b.shop_id = s.id) - d.branches), private.today(), private.today() + d.trial_days, true
  from public.shops s cross join private.default_plan d;
create trigger start_plan after insert on public.shops for each row execute function private.start_plan();

-- ---------- the check at the door ----------

create function public.is_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from private.admins a where a.user_id = (select auth.uid()))
$$;

create function private.check_admin() returns void
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'not_found'; end if;
end $$;

-- Also checks that the shop exists, and makes two changes to one shop wait for each other.
create function private.admin_shop(p_shop uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.check_admin();
  perform 1 from private.plans p where p.shop_id = p_shop for update;
  if not found then raise exception 'not_found'; end if;
end $$;

-- ---------- reading ----------

-- All shops, or one. Names and numbers only: customers' and pets' details are never included.
create function public.admin_shops(p_shop uuid default null) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.check_admin();
  return (
    select coalesce(jsonb_agg(jsonb_build_object(
      'id', s.id, 'name', s.name, 'paused', s.paused,
      'client', to_jsonb(c) - 'shop_id', 'plan', to_jsonb(p) - 'shop_id',
      'branches', (select coalesce(jsonb_agg(jsonb_build_object('id', b.id, 'name', b.name, 'slug', b.slug, 'phone', b.phone) order by b.created_at, b.name), '[]')
        from public.branches b where b.shop_id = s.id),
      'users', (select coalesce(jsonb_agg(jsonb_build_object('id', m.user_id, 'name', m.name, 'role', m.role, 'email', u.email,
          'branch', (select b.name from public.branches b where b.id = m.branch_id), 'last_login', u.last_sign_in_at) order by m.role, m.name, u.email), '[]')
        from public.members m join auth.users u on u.id = m.user_id where m.shop_id = s.id),
      'payments', (select coalesce(jsonb_agg(jsonb_build_object('paid_on', x.paid_on, 'amount', x.amount, 'how', x.how) order by x.due_on desc), '[]')
        from private.plan_payments x where x.shop_id = s.id),
      -- Paid online bookings this month. One booking counts once, even for several pets.
      'bookings', (select count(distinct v.booking_id) from public.visits v
        join public.branches b on b.id = v.branch_id join public.bookings k on k.id = v.booking_id
        where b.shop_id = s.id and k.source = 'online' and v.status in ('booked', 'started', 'ready', 'declined', 'done', 'no_show')
          and v.starts_at >= date_trunc('month', private.today()::timestamp) at time zone 'Asia/Manila'
          and v.starts_at < (date_trunc('month', private.today()::timestamp) + interval '1 month') at time zone 'Asia/Manila')
    ) order by s.created_at, s.name), '[]')
    from public.shops s join private.clients c on c.shop_id = s.id join private.plans p on p.shop_id = s.id
    where p_shop is null or s.id = p_shop
  );
end $$;

create function public.admin_default_plan() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.check_admin();
  return (select to_jsonb(d) - 'only_one' from private.default_plan d);
end $$;

-- ---------- changing ----------

create function public.admin_save_client(p_shop uuid, p_client jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare c private.clients;
begin
  perform private.admin_shop(p_shop);
  select * into c from private.clients x where x.shop_id = p_shop;
  c := jsonb_populate_record(c, p_client - 'shop_id');
  update private.clients x set owner_name = c.owner_name, mobile = c.mobile, email = c.email, best_way = c.best_way, best_time = c.best_time,
    second_name = c.second_name, second_mobile = c.second_mobile, facebook = c.facebook, client_since = c.client_since, about = c.about
    where x.shop_id = p_shop;
end $$;

-- Starts or ends the 14 days a shop has to fit its plan again.
create function private.check_limits(p_shop uuid) returns void
language sql security definer set search_path = '' as $$
  update private.plans p set over_until = case
    when (select count(*) from public.members m where m.shop_id = p.shop_id) > p.logins + p.extra_logins
      or (select count(*) from public.branches b where b.shop_id = p.shop_id) > p.branches + p.extra_branches
    then coalesce(p.over_until, private.today() + 14) end
  where p.shop_id = p_shop
$$;

create function public.admin_save_plan(p_shop uuid, p_plan jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare n private.plans;
begin
  perform private.admin_shop(p_shop);
  select * into n from private.plans x where x.shop_id = p_shop;
  n := jsonb_populate_record(n, p_plan);
  update private.plans x set logins = n.logins, extra_logins = n.extra_logins, login_price = n.login_price,
    branches = n.branches, extra_branches = n.extra_branches, branch_price = n.branch_price,
    bookings = n.bookings, booking_price = n.booking_price, price = n.price, grace_days = n.grace_days,
    discount = n.discount, discount_ends = n.discount_ends,
    -- The free trial can change only until the first payment.
    trial_days = case when x.in_trial then n.trial_days else x.trial_days end,
    due_on = case when x.in_trial then x.started_on + n.trial_days else x.due_on end
    where x.shop_id = p_shop;
  perform private.check_limits(p_shop);
end $$;

create function public.admin_save_default_plan(p_plan jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare n private.default_plan;
begin
  perform private.check_admin();
  select * into n from private.default_plan;
  n := jsonb_populate_record(n, p_plan);
  update private.default_plan x set logins = n.logins, login_price = n.login_price, branches = n.branches, branch_price = n.branch_price,
    bookings = n.bookings, booking_price = n.booking_price, price = n.price, trial_days = n.trial_days, grace_days = n.grace_days,
    discount = n.discount, discount_ends = n.discount_ends where x.only_one;
end $$;

-- Paused: customers cannot book online. Bookings already made stay, and the shop can still log in.
create function public.admin_set_paused(p_shop uuid, p_paused boolean, p_reason text default '') returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.admin_shop(p_shop);
  if p_paused and p_reason not in ('Payment is late', 'The owner asked for it', 'Other') then raise exception 'bad_choice'; end if;
  update public.shops s set paused = p_paused where s.id = p_shop;
  update private.plans p set paused_reason = case when p_paused then p_reason else '' end where p.shop_id = p_shop;
end $$;

-- Moves the due date one month. A shop paused for a late payment takes bookings again.
create function public.admin_record_payment(p_shop uuid, p_due date, p_amount int, p_how text) returns void
language plpgsql security definer set search_path = '' as $$
declare v_plan private.plans;
begin
  perform private.admin_shop(p_shop);
  select * into v_plan from private.plans p where p.shop_id = p_shop;
  if v_plan.due_on <> p_due then raise exception 'already_saved'; end if;
  insert into private.plan_payments (shop_id, due_on, amount, how) values (p_shop, p_due, p_amount, p_how);
  update private.plans p set due_on = (p_due + interval '1 month')::date, in_trial = false where p.shop_id = p_shop;
  if v_plan.paused_reason = 'Payment is late' then perform public.admin_set_paused(p_shop, false); end if;
end $$;

create function private.free_slug(p_text text) returns text
language plpgsql stable security definer set search_path = '' as $$
declare
  v_base text := coalesce(nullif(trim(both '-' from left(regexp_replace(lower(p_text), '[^a-z0-9]+', '-', 'g'), 50)), ''), 'shop');
  v_slug text := v_base;
  n int := 2;
begin
  while exists (select 1 from public.branches b where b.slug = v_slug) loop v_slug := v_base || '-' || n; n := n + 1; end loop;
  return v_slug;
end $$;

-- The letters in reference numbers: the first letters of the shop's words, or any free ones.
create function private.free_code(p_name text) returns text
language plpgsql volatile security definer set search_path = '' as $$
declare
  v_letters text := upper(regexp_replace(p_name, '[^A-Za-z]', '', 'g'));
  v_code text := left(upper(regexp_replace(regexp_replace(p_name, '([A-Za-z])[A-Za-z]*', '\1', 'g'), '[^A-Za-z]', '', 'g')), 4);
begin
  if length(v_code) < 2 then v_code := left(v_letters || 'SX', 2); end if;
  while exists (select 1 from public.shops s where s.code = v_code) loop
    v_code := left(v_letters || 'S', 1) || (select string_agg(chr(65 + floor(random() * 26)::int), '') from generate_series(1, 2));
  end loop;
  return v_code;
end $$;

-- A new shop has open hours but no services, so customers cannot book until those are added.
create function public.admin_add_shop(p_name text, p_branch text, p_owner text, p_email text, p_user uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_shop uuid;
begin
  perform private.check_admin();
  if trim(p_name) = '' or trim(p_branch) = '' or trim(p_owner) = '' or exists (select 1 from public.members m where m.user_id = p_user)
    then raise exception 'bad_choice'; end if;
  insert into public.shops (name, code, questions) values (trim(p_name), private.free_code(p_name), '[
    {"id":"vax","question":"Are your pet''s vaccines up to date?","type":"choice","options":["Yes","No"],"required":true},
    {"id":"sick","question":"Any health problems or medicine?","type":"text","required":false},
    {"id":"bite","question":"Has your pet ever bitten someone?","type":"choice","options":["Yes","No"],"required":true},
    {"id":"touch","question":"Does your pet hate being touched anywhere?","type":"text","required":false},
    {"id":"last","question":"When was the last grooming?","type":"choice","options":["Recently","Long ago","Never"],"required":false},
    {"id":"cut","question":"Haircut you want, or anything else","type":"text","required":false}]') returning id into v_shop;
  insert into public.branches (shop_id, slug, name, phone, notice_email, hours)
    values (v_shop, private.free_slug(p_name || ' ' || p_branch), trim(p_branch), '', lower(trim(p_email)),
      '[null,[540,1020],[540,1020],[540,1020],[540,1020],[540,1020],[540,1020]]');
  insert into public.members (user_id, shop_id, role, name, email) values (p_user, v_shop, 'owner', trim(p_owner), lower(trim(p_email)));
  update private.clients c set owner_name = trim(p_owner), email = lower(trim(p_email)) where c.shop_id = v_shop;
  return v_shop;
end $$;

-- Open hours, rules, services and extras are copied from the first branch. Above the plan's limit, one branch is added to the plan.
create function public.admin_add_branch(p_shop uuid, p_name text, p_address text, p_phone text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_first public.branches;
  v_id uuid;
begin
  perform private.admin_shop(p_shop);
  if trim(p_name) = '' then raise exception 'bad_choice'; end if;
  if exists (select 1 from public.branches b where b.shop_id = p_shop and lower(b.name) = lower(trim(p_name))) then raise exception 'same_branch'; end if;
  if (select count(*) > max(p.branches + p.extra_branches) from public.branches b join private.plans p on p.shop_id = b.shop_id where b.shop_id = p_shop) then
    raise exception 'over_limit';
  end if;
  update private.plans p set extra_branches = p.extra_branches + 1
    where p.shop_id = p_shop and (select count(*) from public.branches b where b.shop_id = p_shop) >= p.branches + p.extra_branches;
  select * into v_first from public.branches b where b.shop_id = p_shop order by b.created_at, b.name limit 1;
  insert into public.branches (shop_id, slug, name, address, phone, notice_email, email_message, disclaimer, accepts, hours, capacity, lead_hours,
      ahead_days, cutoff_hours, clean_minutes, kg_small, kg_big, kg_max, big_minutes, xl_minutes, some_minutes, heavy_minutes, allow_biters, needs_card, moves, facebook)
    select p_shop, private.free_slug(s.name || ' ' || p_name), trim(p_name), trim(p_address), trim(p_phone), v_first.notice_email, v_first.email_message,
      v_first.disclaimer, v_first.accepts, v_first.hours, v_first.capacity, v_first.lead_hours, v_first.ahead_days, v_first.cutoff_hours, v_first.clean_minutes,
      v_first.kg_small, v_first.kg_big, v_first.kg_max, v_first.big_minutes, v_first.xl_minutes, v_first.some_minutes, v_first.heavy_minutes, v_first.allow_biters, v_first.needs_card, v_first.moves, v_first.facebook
    from public.shops s where s.id = p_shop returning id into v_id;
  insert into public.services (branch_id, name, description, minutes, price_small, price_big, price_xl, knots_some, knots_heavy, position, hidden)
    select v_id, x.name, x.description, x.minutes, x.price_small, x.price_big, x.price_xl, x.knots_some, x.knots_heavy, x.position, x.hidden
    from public.services x where x.branch_id = v_first.id;
  insert into public.extras (branch_id, name, price, minutes, position)
    select v_id, x.name, x.price, x.minutes, x.position from public.extras x where x.branch_id = v_first.id;
  return v_id;
end $$;

-- The website makes the login first, then connects it to the shop here.
create function public.admin_add_user(p_shop uuid, p_user uuid, p_name text, p_role text, p_branch uuid default null) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.admin_shop(p_shop);
  if trim(p_name) = '' or p_role not in ('owner', 'staff') or exists (select 1 from public.members m where m.user_id = p_user)
     or (p_role = 'staff' and not exists (select 1 from public.branches b where b.id = p_branch and b.shop_id = p_shop)) then
    raise exception 'bad_choice';
  end if;
  if (select count(*) from public.members m where m.shop_id = p_shop) > (select p.logins + p.extra_logins from private.plans p where p.shop_id = p_shop) then
    raise exception 'over_limit';
  end if;
  update private.plans p set extra_logins = p.extra_logins + 1
    where p.shop_id = p_shop and (select count(*) from public.members m where m.shop_id = p_shop) >= p.logins + p.extra_logins;
  insert into public.members (user_id, shop_id, role, branch_id, name, email)
    values (p_user, p_shop, p_role, case when p_role = 'staff' then p_branch end, trim(p_name), coalesce((select u.email from auth.users u where u.id = p_user), ''));
end $$;

-- Returns true when the login is now connected to nothing, so the website can delete it.
create function public.admin_remove_user(p_shop uuid, p_user uuid) returns boolean
language plpgsql security definer set search_path = '' as $$
declare v_role text;
begin
  perform private.admin_shop(p_shop);
  select m.role into v_role from public.members m where m.shop_id = p_shop and m.user_id = p_user;
  if not found then raise exception 'not_found'; end if;
  if v_role = 'owner' and (select count(*) from public.members m where m.shop_id = p_shop and m.role = 'owner') < 2 then raise exception 'last_owner'; end if;
  delete from public.members m where m.shop_id = p_shop and m.user_id = p_user;
  perform private.check_limits(p_shop);
  return not exists (select 1 from public.members m where m.user_id = p_user) and not exists (select 1 from private.admins a where a.user_id = p_user);
end $$;

-- Staff that an owner adds or removes count too.
create function private.members_changed() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform private.check_limits(case when tg_op = 'DELETE' then old.shop_id else new.shop_id end);
  return null;
end $$;
create trigger members_changed after insert or delete on public.members for each row execute function private.members_changed();

-- "Your plan", for the shop's owner. Nothing the administrator wrote about the client is in it.
create function public.my_plan() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('paused', s.paused, 'plan', to_jsonb(p) - 'shop_id',
    'users', (select count(*) from public.members x where x.shop_id = s.id), 'branches', (select count(*) from public.branches x where x.shop_id = s.id),
    'bookings', (select count(distinct v.booking_id) from public.visits v join public.branches b on b.id = v.branch_id join public.bookings k on k.id = v.booking_id
      where b.shop_id = s.id and k.source = 'online' and v.status in ('booked', 'started', 'ready', 'declined', 'done', 'no_show')
        and v.starts_at >= date_trunc('month', private.today()::timestamp) at time zone 'Asia/Manila'
        and v.starts_at < (date_trunc('month', private.today()::timestamp) + interval '1 month') at time zone 'Asia/Manila'))
  from public.members m join public.shops s on s.id = m.shop_id join private.plans p on p.shop_id = s.id
  where m.user_id = (select auth.uid()) and m.role = 'owner' limit 1
$$;

-- ---------- messages between shops and the administrator, and demo requests ----------

create table private.demos (
  id uuid primary key default gen_random_uuid(),
  person text not null check (length(person) between 1 and 80),
  shop text not null check (length(shop) between 1 and 80),
  email text not null check (length(email) between 3 and 254),
  mobile text not null default '' check (length(mobile) <= 40),
  city text not null default '' check (length(city) <= 80),
  created_at timestamptz not null default now()
);
create table private.messages (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid references public.shops on delete cascade,
  demo_id uuid references private.demos on delete cascade,
  -- Written by the administrator, or by the shop or the person who asked for a demo.
  from_us boolean not null,
  words text not null check (length(words) between 1 and 2000),
  created_at timestamptz not null default clock_timestamp(),
  -- When the other side opened it.
  read_at timestamptz,
  check (num_nonnulls(shop_id, demo_id) = 1)
);
create index on private.messages (shop_id, created_at);
create index on private.messages (demo_id, created_at);
alter table private.demos enable row level security;
alter table private.messages enable row level security;
revoke all on private.demos, private.messages from public, anon, authenticated, service_role;

create function private.owned_shop() returns uuid
language plpgsql stable security definer set search_path = '' as $$
declare v_shop uuid := (select m.shop_id from public.members m where m.user_id = (select auth.uid()) and m.role = 'owner' limit 1);
begin
  if v_shop is null then raise exception 'not_found'; end if;
  return v_shop;
end $$;
create function public.my_messages() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_shop uuid := private.owned_shop();
begin
  update private.messages m set read_at = now() where m.shop_id = v_shop and m.from_us and m.read_at is null;
  return (select coalesce(jsonb_agg(jsonb_build_object('id', m.id, 'from_us', m.from_us, 'words', m.words, 'at', m.created_at) order by m.created_at), '[]') from private.messages m where m.shop_id = v_shop);
end $$;
create function public.send_message(p_words text) returns void
language plpgsql security definer set search_path = '' as $$
declare v_shop uuid := private.owned_shop();
begin
  if (select count(*) from private.messages m where m.shop_id = v_shop and not m.from_us and m.created_at > now() - interval '1 hour') >= 30 then raise exception 'too_many'; end if;
  insert into private.messages (shop_id, from_us, words) values (v_shop, false, trim(p_words));
end $$;
create function public.messages_waiting() returns int
language sql stable security definer set search_path = '' as $$
  select count(*)::int from private.messages x join public.members m on m.shop_id = x.shop_id and m.role = 'owner' where m.user_id = (select auth.uid()) and x.from_us and x.read_at is null
$$;
-- Called by the website's server, which limits how often one visitor can ask.
create function public.request_demo(p_data jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare v_id uuid;
begin
  insert into private.demos (person, shop, email, mobile, city) values (trim(p_data ->> 'person'), trim(p_data ->> 'shop'), lower(trim(p_data ->> 'email')), coalesce(trim(p_data ->> 'mobile'), ''), coalesce(trim(p_data ->> 'city'), '')) returning id into v_id;
  insert into private.messages (demo_id, from_us, words) values (v_id, false, coalesce(nullif(trim(p_data ->> 'words'), ''), 'I would like to see a demo.'));
end $$;

create function public.admin_inbox() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.check_admin();
  return (select coalesce(jsonb_agg(jsonb_build_object('id', t.id, 'demo', t.demo, 'name', t.name, 'city', t.city, 'words', t.words, 'at', t.at, 'unread', t.unread) order by t.at desc), '[]') from (
    select coalesce(m.shop_id, m.demo_id) as id, m.demo_id is not null as demo, coalesce(max(s.name), max(d.shop)) as name, coalesce(max(d.city), '') as city,
      (array_agg(left(m.words, 200) order by m.created_at desc))[1] as words, max(m.created_at) as at, count(*) filter (where not m.from_us and m.read_at is null) as unread
    from private.messages m left join public.shops s on s.id = m.shop_id left join private.demos d on d.id = m.demo_id group by m.shop_id, m.demo_id) t);
end $$;
create function public.admin_thread(p_id uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  perform private.check_admin();
  update private.messages m set read_at = now() where (m.shop_id = p_id or m.demo_id = p_id) and not m.from_us and m.read_at is null;
  return (select jsonb_build_object('id', p_id, 'name', coalesce(s.name, d.shop), 'demo', case when d.id is not null then to_jsonb(d) end,
      'messages', (select coalesce(jsonb_agg(jsonb_build_object('id', m.id, 'from_us', m.from_us, 'words', m.words, 'at', m.created_at) order by m.created_at), '[]') from private.messages m where m.shop_id = p_id or m.demo_id = p_id))
    from (select 1) one left join public.shops s on s.id = p_id left join private.demos d on d.id = p_id where s.id is not null or d.id is not null);
end $$;
create function public.admin_answer(p_id uuid, p_words text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.check_admin();
  insert into private.messages (shop_id, demo_id, from_us, words)
    select (select s.id from public.shops s where s.id = p_id), (select d.id from private.demos d where d.id = p_id), true, trim(p_words);
end $$;

-- ---------- permissions ----------

revoke all on function private.today, private.start_plan, private.check_admin, private.admin_shop, private.check_limits, private.free_slug, private.free_code, private.members_changed, private.owned_shop
  from public, anon, authenticated;
revoke all on function public.is_admin, public.admin_shops, public.admin_default_plan, public.admin_save_client, public.admin_save_plan,
  public.admin_save_default_plan, public.admin_set_paused, public.admin_record_payment, public.admin_add_shop, public.admin_add_branch,
  public.admin_add_user, public.admin_remove_user, public.admin_inbox, public.admin_thread, public.admin_answer, public.my_plan, public.my_messages, public.send_message, public.messages_waiting, public.request_demo from public, anon, service_role;
-- Anyone who is logged in may call these, and each one turns away everybody who is not an administrator.
grant execute on function public.is_admin, public.admin_shops, public.admin_default_plan, public.admin_save_client, public.admin_save_plan,
  public.admin_save_default_plan, public.admin_set_paused, public.admin_record_payment, public.admin_add_shop, public.admin_add_branch,
  public.admin_add_user, public.admin_remove_user, public.admin_inbox, public.admin_thread, public.admin_answer, public.my_plan, public.my_messages, public.send_message, public.messages_waiting to authenticated;
grant execute on function public.request_demo to service_role;
