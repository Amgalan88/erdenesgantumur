-- =====================================================================
--  Нэрийн хуудас (business_cards) — idempotent migration
--  Supabase Dashboard → SQL Editor дээр энэ файлыг бүхэлд нь RUN.
--  Дахин ажиллуулахад одоо байгаа картыг (Амгалангийн засварыг) дарахгүй.
--  schema.sql аль хэдийн ажилласан төсөлд ЗӨВХӨН энэ файлыг ажиллуулна.
--  Амьд өгөгдөл дээрх энэ файлыг агент өөрөө ажиллуулдаггүй.
-- =====================================================================

-- ---------- Хүснэгт ----------
create table if not exists public.business_cards (
  id            uuid primary key default gen_random_uuid(),
  slug          text not null,
  full_name     text not null,
  job_title     text,
  company       text,
  phone         text,
  extra_phones  text[] not null default '{}',
  email         text,
  website       text,
  address       text,
  map_url       text,
  photo_path    text,          -- card-images bucket доторх зам, эсвэл сайт дээрх /images/... 
  logo_path     text,
  socials       jsonb not null default '[]'::jsonb, -- [{"label":"Facebook","url":"https://..."}]
  is_published  boolean not null default false,
  is_default    boolean not null default false,     -- /card энэ карт руу шилжинэ
  created_by    uuid references public.profiles(id),
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  constraint business_cards_slug_unique unique (slug),
  constraint business_cards_slug_format check (slug ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$' and char_length(slug) <= 80),
  constraint business_cards_name_not_blank check (char_length(btrim(full_name)) > 0),
  constraint business_cards_extra_phones_ok check (
    cardinality(extra_phones) <= 12
    and not exists (select 1 from unnest(extra_phones) p where btrim(p) = '')
  ),
  constraint business_cards_socials_ok check (
    jsonb_typeof(socials) = 'array' and jsonb_array_length(socials) <= 12
  )
);

create index if not exists business_cards_created_by_idx on public.business_cards (created_by);
create index if not exists business_cards_is_published_idx on public.business_cards (is_published);
create unique index if not exists business_cards_one_default_idx
  on public.business_cards ((true))
  where is_default;

-- Нэг л карт «үндсэн» байна. RLS-ээс үл хамааран зөвхөн is_default тугийг цэвэрлэнэ.
create or replace function public.business_cards_single_default()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.is_default is true then
    update public.business_cards
      set is_default = false
      where is_default
        and id is distinct from new.id;
  end if;
  return new;
end;
$$;

revoke all on function public.business_cards_single_default() from public;
grant execute on function public.business_cards_single_default() to authenticated, service_role;

drop trigger if exists business_cards_single_default on public.business_cards;
create trigger business_cards_single_default
  before insert or update of is_default on public.business_cards
  for each row execute function public.business_cards_single_default();

drop trigger if exists business_cards_touch on public.business_cards;
create trigger business_cards_touch
  before update on public.business_cards
  for each row execute function public.touch_updated_at();

drop trigger if exists audit_business_cards on public.business_cards;
create trigger audit_business_cards
  after insert or update or delete on public.business_cards
  for each row execute function public.log_audit();

-- ---------- Эрх (GRANT + RLS) ----------
alter table public.business_cards enable row level security;

revoke all on table public.business_cards from public, anon, authenticated;
grant select on table public.business_cards to anon;
grant select, insert, update, delete on table public.business_cards to authenticated;
grant select, insert, update, delete on table public.business_cards to service_role;

drop policy if exists business_cards_public_read on public.business_cards;
create policy business_cards_public_read on public.business_cards
  for select
  to anon, authenticated
  using (is_published = true);

drop policy if exists business_cards_staff_read on public.business_cards;
create policy business_cards_staff_read on public.business_cards
  for select
  to authenticated
  using ((select public.has_perm('cards', 'view')));

drop policy if exists business_cards_insert on public.business_cards;
create policy business_cards_insert on public.business_cards
  for insert
  to authenticated
  with check ((select public.has_perm('cards', 'create')));

drop policy if exists business_cards_update on public.business_cards;
create policy business_cards_update on public.business_cards
  for update
  to authenticated
  using ((select public.has_perm('cards', 'edit')))
  with check ((select public.has_perm('cards', 'edit')));

drop policy if exists business_cards_delete on public.business_cards;
create policy business_cards_delete on public.business_cards
  for delete
  to authenticated
  using ((select public.has_perm('cards', 'edit')));

-- ---------- Storage: нийтэд уншигдах зураг, бичилт нь модулийн эрхээр ----------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'card-images',
  'card-images',
  true,
  5242880,
  array['image/jpeg', 'image/png', 'image/webp', 'image/gif']
)
on conflict (id) do update set
  public = true,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists card_images_public_read on storage.objects;
create policy card_images_public_read on storage.objects
  for select
  to anon, authenticated
  using (bucket_id = 'card-images');

drop policy if exists card_images_insert on storage.objects;
create policy card_images_insert on storage.objects
  for insert
  to authenticated
  with check (
    bucket_id = 'card-images'
    and (
      (select public.has_perm('cards', 'create'))
      or (select public.has_perm('cards', 'edit'))
    )
  );

drop policy if exists card_images_update on storage.objects;
create policy card_images_update on storage.objects
  for update
  to authenticated
  using (
    bucket_id = 'card-images'
    and (select public.has_perm('cards', 'edit'))
  )
  with check (
    bucket_id = 'card-images'
    and (select public.has_perm('cards', 'edit'))
  );

drop policy if exists card_images_delete on storage.objects;
create policy card_images_delete on storage.objects
  for delete
  to authenticated
  using (
    bucket_id = 'card-images'
    and (select public.has_perm('cards', 'edit'))
  );

-- ---------- Анхны карт (нийтийн вэбсайтын холбоо барих мэдээлэл) ----------
-- on conflict do nothing: дахин ажиллуулахад Амгалангийн засварыг дарахгүй.
-- Үндсэн тугийг зөвхөн энэ удаагийн шинэ мөрөнд, өөр үндсэн карт байхгүй үед тавина.
with inserted as (
  insert into public.business_cards (
    slug, full_name, job_title, company, phone, extra_phones, email, website,
    address, map_url, photo_path, logo_path, socials, is_published, is_default
  ) values (
    'erdenes-gan-tumur',
    'Эрдэнэс Ган Төмөр ХХК',
    'Магнетит нунтаг үйлдвэрлэгч',
    'Эрдэнэс Ган Төмөр ХХК',
    '8801-9166',
    array['8520-5258', '9908-4178'],
    'erdenesgantumur@gmail.com',
    'https://www.erdenesgantumur.mn',
    'Дархан-Уул аймаг, Орхон сум, 2-р баг, Их булгийн хөндий 1-106 тоот',
    'https://www.google.com/maps/search/?api=1&query=%D0%94%D0%B0%D1%80%D1%85%D0%B0%D0%BD-%D0%A3%D1%83%D0%BB+%D0%B0%D0%B9%D0%BC%D0%B0%D0%B3%2C+%D0%9E%D1%80%D1%85%D0%BE%D0%BD+%D1%81%D1%83%D0%BC%2C+2-%D1%80+%D0%B1%D0%B0%D0%B3%2C+%D0%98%D1%85+%D0%B1%D1%83%D0%BB%D0%B3%D0%B8%D0%B9%D0%BD+%D1%85%D3%A9%D0%BD%D0%B4%D0%B8%D0%B9+1-106+%D1%82%D0%BE%D0%BE%D1%82',
    null,
    '/images/logo.svg',
    '[]'::jsonb,
    true,
    false
  )
  on conflict (slug) do nothing
  returning id
)
update public.business_cards as card
set is_default = true
from inserted
where card.id = inserted.id
  and not exists (
    select 1 from public.business_cards other
    where other.is_default and other.id <> card.id
  );
