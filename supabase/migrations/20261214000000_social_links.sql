-- Social profile links shown in the customer site's footer.
-- A list of https URLs; the icon is picked from the domain.

begin;

alter table public.shop_settings
  add column if not exists social_links jsonb not null default '[]'::jsonb
  check (jsonb_typeof(social_links) = 'array');

alter table public.studio_skins
  add column if not exists social_links jsonb not null default '[]'::jsonb
  check (jsonb_typeof(social_links) = 'array');

create or replace function public.get_studio_skin(p_slug text)
returns jsonb
language sql stable security definer set search_path = public
as $$
  select jsonb_build_object(
    'slug', s.slug, 'shop_name', s.shop_name, 'tagline', s.tagline,
    'logo_url', s.logo_url, 'theme', s.theme, 'city', s.city,
    'address_label', s.address_label, 'whatsapp', s.whatsapp,
    'demo_notice', s.demo_notice, 'social_links', s.social_links)
  from public.studio_skins s
  where s.slug = lower(trim(p_slug))
$$;

revoke all on function public.get_studio_skin(text) from public;
grant execute on function public.get_studio_skin(text) to anon, authenticated;

commit;
