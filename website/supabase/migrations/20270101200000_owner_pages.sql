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
