-- More looks for a shop's booking page: border color, border size and font. They only change how the page looks.
-- One field for all of them, so a later choice needs no change here. It takes only short, plain words and colors.
alter table public.shops add column theme jsonb not null default '{}'
  check (length(theme::text) <= 1000 and theme::text ~ '^\{("[a-z_]{1,30}": "[#A-Za-z0-9 _-]{0,40}"(, )?)*\}$');

create or replace function public.save_business(p_shop uuid, p_data jsonb) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.check_owner(p_shop);
  perform private.check_pictures(p_shop, array[p_data ->> 'logo']);
  update public.shops s set name = trim(p_data ->> 'name'), description = p_data ->> 'description', logo = p_data ->> 'logo',
    button_color = p_data ->> 'button_color', button_text = p_data ->> 'button_text', page_color = p_data ->> 'page_color', text_color = p_data ->> 'text_color',
    accent_color = coalesce(p_data ->> 'accent_color', s.accent_color), theme = coalesce(p_data -> 'theme', s.theme)
    where s.id = p_shop;
end $$;
