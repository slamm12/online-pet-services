-- For the system administrator: bookings of every shop, and a shop's settings. For owners: who last downloaded the customer list.

-- ---------- settings ----------

-- The owner, or an administrator who sets up the shop. Logins for staff and promo codes stay with the owner.
create function private.check_settings(p_shop uuid) returns void
language plpgsql stable security definer set search_path = '' as $$
begin
  if p_shop is not null and public.is_admin() and exists (select 1 from public.shops s where s.id = p_shop) then return; end if;
  perform private.check_owner(p_shop);
end $$;

-- Used by save_branch, save_services and save_rules.
create or replace function private.check_branch_owner(p_branch uuid) returns uuid
language plpgsql stable security definer set search_path = '' as $$
declare v_shop uuid := (select b.shop_id from public.branches b where b.id = p_branch);
begin
  perform private.check_settings(v_shop);
  return v_shop;
end $$;

create or replace function public.save_business(p_shop uuid, p_data jsonb) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.check_settings(p_shop);
  perform private.check_pictures(p_shop, array[p_data ->> 'logo']);
  update public.shops s set name = trim(p_data ->> 'name'), description = p_data ->> 'description', logo = p_data ->> 'logo',
    button_color = p_data ->> 'button_color', button_text = p_data ->> 'button_text', page_color = p_data ->> 'page_color', text_color = p_data ->> 'text_color'
    where s.id = p_shop;
end $$;

create or replace function public.save_form(p_shop uuid, p_data jsonb) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.check_settings(p_shop);
  if jsonb_typeof(p_data -> 'questions') is distinct from 'array' or length(p_data::text) > 40000 then raise exception 'bad_choice'; end if;
  update public.shops s set questions = p_data -> 'questions', terms = p_data ->> 'terms', tick = coalesce(p_data ->> 'tick', s.tick) where s.id = p_shop;
end $$;

-- ---------- bookings ----------

-- The same search as before. Without p_shop it looks in every shop, and "branch" is the shop's name.
create function private.find_visits(p_shop uuid, p_filter jsonb) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_q text := lower(trim(coalesce(p_filter ->> 'q', '')));
  v_from date := (p_filter ->> 'from')::date;
  v_to date := (p_filter ->> 'to')::date;
  v_page int := greatest(0, coalesce((p_filter ->> 'page')::int, 0));
  v_result jsonb;
begin
  with found as (
    select v.*, b.reference, b.customer_name, b.paid_at, b.promo_code, case when p_shop is null then s.name else r.name end as branch,
      case p_filter ->> 'sort' when 'ref' then lpad(coalesce(b.reference, ''), 20, '0') when 'place' then lower(case when p_shop is null then s.name else r.name end) when 'cust' then lower(b.customer_name) when 'pet' then lower(v.pet_name)
        when 'svc' then lower(v.service_name) when 'pay' then (b.paid_at is null)::text || coalesce(v.shop_paid, 'z') when 'status' then v.status else to_char(v.starts_at, 'YYYYMMDDHH24MI') end as sort_key
    from public.visits v join public.bookings b on b.id = v.booking_id join public.branches r on r.id = v.branch_id join public.shops s on s.id = r.shop_id
    where (p_shop is null or r.shop_id = p_shop) and v.status <> 'held'
      and (v_q = '' or strpos(lower(concat_ws(' ', b.reference, b.customer_name, b.customer_email, b.customer_mobile, v.pet_name)), v_q) > 0
        or (v_q ~ '^[0-9 +-]{3,}$' and strpos(private.digits(b.customer_mobile), private.digits(v_q)) > 0))
      and (coalesce(p_filter ->> 'ref', '') = '' or strpos(lower(b.reference), lower(trim(p_filter ->> 'ref'))) > 0)
      and (coalesce(p_filter ->> 'cust', '') = '' or strpos(lower(b.customer_name), lower(trim(p_filter ->> 'cust'))) > 0)
      and (coalesce(p_filter ->> 'pet', '') = '' or strpos(lower(v.pet_name), lower(trim(p_filter ->> 'pet'))) > 0)
      and (coalesce(p_filter ->> 'place', '') = '' or p_filter ->> 'place' in (r.id::text, r.shop_id::text))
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
    'services', (select coalesce(jsonb_agg(x.service_name order by x.service_name), '[]') from (select distinct v.service_name from public.visits v join public.branches r on r.id = v.branch_id where (p_shop is null or r.shop_id = p_shop) and v.status <> 'held') x))
    into v_result;
  return v_result;
end $$;

create or replace function public.find_visits(p_shop uuid, p_filter jsonb) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.check_owner(p_shop);
  return private.find_visits(p_shop, p_filter);
end $$;

create function public.admin_visits(p_filter jsonb) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.check_admin();
  return private.find_visits(null, p_filter);
end $$;

-- ---------- the customer list ----------

-- Only the last download of each shop. Logins read and write this table only through the two functions.
create table public.list_downloads (
  shop_id uuid primary key references public.shops on delete cascade,
  who text not null,
  at timestamptz not null default now()
);
alter table public.list_downloads enable row level security;
revoke all on public.list_downloads from public, anon, authenticated;
grant select, insert, update, delete on public.list_downloads to service_role;

create function private.list_shop() returns uuid
language sql stable security definer set search_path = '' as $$
  select m.shop_id from public.members m where m.user_id = (select auth.uid()) and (m.role = 'owner' or 'list' = any (m.can)) limit 1
$$;
create function public.list_downloaded() returns void
language plpgsql security definer set search_path = '' as $$
declare v_shop uuid := private.list_shop();
begin
  if v_shop is null then raise exception 'not_allowed'; end if;
  insert into public.list_downloads (shop_id, who)
    select v_shop, coalesce(nullif(m.name, ''), case m.role when 'owner' then 'Owner' else 'Staff' end) from public.members m where m.user_id = (select auth.uid()) and m.shop_id = v_shop
    on conflict (shop_id) do update set who = excluded.who, at = now();
end $$;
create function public.last_download() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('who', d.who, 'at', d.at) from public.list_downloads d where d.shop_id = private.list_shop()
$$;

revoke all on function private.check_settings, private.find_visits, private.list_shop from public, anon, authenticated;
revoke all on function public.admin_visits, public.list_downloaded, public.last_download from public, anon, authenticated, service_role;
grant execute on function public.admin_visits, public.list_downloaded, public.last_download to authenticated;
