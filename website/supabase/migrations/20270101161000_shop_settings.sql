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
