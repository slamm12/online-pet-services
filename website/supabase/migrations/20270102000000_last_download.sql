-- For owners: who last downloaded the customer list. And a login is either an administrator or in a shop, never both.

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

revoke all on function private.list_shop from public, anon, authenticated;
revoke all on function public.list_downloaded, public.last_download from public, anon, authenticated, service_role;
grant execute on function public.list_downloaded, public.last_download to authenticated;

-- ---------- administrators own no shop ----------

-- Logins that are both already stay as they are, until someone removes them from the shop.
create function private.one_or_the_other() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if (tg_table_name = 'members' and exists (select 1 from private.admins a where a.user_id = new.user_id))
     or (tg_table_name = 'admins' and exists (select 1 from public.members m where m.user_id = new.user_id)) then
    raise exception 'admin_or_shop';
  end if;
  return new;
end $$;
revoke all on function private.one_or_the_other from public, anon, authenticated;
create trigger not_an_administrator before insert or update of user_id on public.members for each row execute function private.one_or_the_other();
create trigger not_in_a_shop before insert or update of user_id on private.admins for each row execute function private.one_or_the_other();
