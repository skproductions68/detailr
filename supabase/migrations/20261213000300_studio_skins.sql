-- Demo skins: one row per prospect studio, opened with ?studio=<slug>.
-- A skin overlays the identity fields of shop_settings (name, logo, theme,
-- contact) on top of the shared demo catalogue.
--
-- Privacy: anonymous visitors cannot list skins (that would expose the sales
-- pipeline). They can only fetch one skin by its exact slug through
-- get_studio_skin(). Staff manage skins from /admin.

begin;

create table if not exists public.studio_skins (
  slug          text primary key
                check (slug ~ '^[a-z0-9][a-z0-9-]{1,39}$'),
  shop_name     text not null check (length(shop_name) between 1 and 80),
  tagline       text not null default '',
  logo_url      text not null default '',
  theme         jsonb not null default '{}'::jsonb,
  city          text not null default '',
  address_label text not null default '',
  whatsapp      text not null default '',
  source_url    text not null default '',
  demo_notice   text,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

alter table public.studio_skins enable row level security;

drop policy if exists staff_all_studio_skins on public.studio_skins;
create policy staff_all_studio_skins on public.studio_skins
  for all to authenticated using (public.is_staff()) with check (public.is_staff());

create or replace function public.get_studio_skin(p_slug text)
returns jsonb
language sql stable security definer set search_path = public
as $$
  select jsonb_build_object(
    'slug', s.slug, 'shop_name', s.shop_name, 'tagline', s.tagline,
    'logo_url', s.logo_url, 'theme', s.theme, 'city', s.city,
    'address_label', s.address_label, 'whatsapp', s.whatsapp,
    'demo_notice', s.demo_notice)
  from public.studio_skins s
  where s.slug = lower(trim(p_slug))
$$;

revoke all on function public.get_studio_skin(text) from public;
grant execute on function public.get_studio_skin(text) to anon, authenticated;

-- Logos for skins: public read by URL, staff-only write, no anonymous listing.
insert into storage.buckets (id, name, public)
values ('studio-assets', 'studio-assets', true)
on conflict (id) do nothing;

drop policy if exists staff_all_studio_assets on storage.objects;
create policy staff_all_studio_assets on storage.objects
  for all to authenticated
  using (bucket_id = 'studio-assets' and public.is_staff())
  with check (bucket_id = 'studio-assets' and public.is_staff());

commit;
