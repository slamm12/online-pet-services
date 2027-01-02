-- The shop's own names for the parts of its booking page, such as "About us", and a short help text under them ("about_help").
-- Only what the shop wrote itself is kept. Help texts of questions are in "questions".
alter table public.shops add column labels jsonb not null default '{}'
  check (jsonb_typeof(labels) = 'object' and length(labels::text) <= 5000);

create or replace function public.save_business(p_shop uuid, p_data jsonb) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.check_owner(p_shop);
  perform private.check_pictures(p_shop, array[p_data ->> 'logo']);
  if p_data ? 'labels' then
    if jsonb_typeof(p_data -> 'labels') <> 'object' then raise exception 'bad_choice'; end if;
    if exists (select from jsonb_each(p_data -> 'labels') one where jsonb_typeof(one.value) <> 'string' or length(one.key) > 30 or length(one.value #>> '{}') not between 1 and 200) then raise exception 'bad_choice'; end if;
  end if;
  update public.shops s set name = trim(p_data ->> 'name'), description = p_data ->> 'description', logo = p_data ->> 'logo',
    button_color = p_data ->> 'button_color', button_text = p_data ->> 'button_text', page_color = p_data ->> 'page_color', text_color = p_data ->> 'text_color',
    accent_color = coalesce(p_data ->> 'accent_color', s.accent_color), theme = coalesce(p_data -> 'theme', s.theme), labels = coalesce(p_data -> 'labels', s.labels)
    where s.id = p_shop;
end $$;

-- Numbers for the dashboard's charts: how many visits and how much income, for each day, service and result. No names of customers.
-- Only for the owner and for staff who may see the dashboard. Income follows the same rule as everywhere else.
create function public.visit_totals(p_from date, p_to date, p_branch uuid default null) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if p_from is null or p_to is null or p_to < p_from or p_to - p_from > 1500 then raise exception 'bad_choice'; end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object('day', x.day, 'service', x.service, 'result', x.result, 'visits', x.visits, 'income', x.income) order by x.day, x.service, x.result)
    from (
      select (v.starts_at at time zone 'Asia/Manila')::date as day, v.service_name as service,
        case v.status when 'cancelled' then 'cancelled' when 'no_show' then 'missed' else 'booked' end as result,
        count(*) as visits, sum(private.income(v, b.paid_at is not null)) as income
      from public.visits v join public.bookings b on b.id = v.booking_id
      where v.branch_id in (select y from private.my_branches() y where private.can(y, 'dash'))
        and (p_branch is null or v.branch_id = p_branch)
        and v.status in ('booked', 'started', 'ready', 'declined', 'done', 'no_show', 'cancelled')
        and v.starts_at >= p_from::timestamp at time zone 'Asia/Manila' and v.starts_at < (p_to + 1)::timestamp at time zone 'Asia/Manila'
      group by 1, 2, 3
    ) x), '[]');
end $$;
revoke all on function public.visit_totals from public, anon, authenticated, service_role;
grant execute on function public.visit_totals to authenticated;
