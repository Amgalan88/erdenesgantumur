-- =====================================================================
--  ЭРДЭНЭС ГАН ТӨМӨР — Дотоод ERP өгөгдлийн сан (Supabase / Postgres)
--  Энэ файлыг Supabase Dashboard → SQL Editor → New query руу бүхэлд нь
--  хуулж тавиад RUN дарна. Дахин ажиллуулж болохуйц (idempotent) бичсэн.
-- =====================================================================

-- ---------- 1. Хэрэглэгчийн төрөл (роль) ----------
do $$ begin
  create type public.user_role as enum ('superadmin', 'director', 'staff');
exception when duplicate_object then null; end $$;

-- ---------- 2. Хэрэглэгчийн профайл ----------
create table if not exists public.profiles (
  id         uuid primary key references auth.users(id) on delete cascade,
  email      text not null,
  full_name  text,
  role       public.user_role not null default 'staff',
  is_active  boolean not null default true,
  created_at timestamptz not null default now()
);

-- ---------- 3. Модуль тус бүрийн эрх ----------
-- module: 'documents' (ирсэн/явсан бичиг), 'files' (бичиг баримт), 'reports' (тайлан), 'roadmap', 'cards' (нэрийн хуудас)
create table if not exists public.module_permissions (
  user_id    uuid not null references public.profiles(id) on delete cascade,
  module     text not null,
  can_view   boolean not null default false,
  can_create boolean not null default false,
  can_edit   boolean not null default false,
  primary key (user_id, module)
);

-- ---------- 4. Ирсэн / явсан бичиг ----------
create table if not exists public.documents (
  id           uuid primary key default gen_random_uuid(),
  direction    text not null check (direction in ('in','out')), -- in=ирсэн, out=явсан
  doc_number   text,
  doc_date     date,
  title        text not null,
  counterparty text,           -- илгээгч (ирсэн) эсвэл хүлээн авагч (явсан)
  notes        text,
  file_path    text,           -- хавсралт файлын storage зам (заавал биш)
  created_by   uuid references public.profiles(id),
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);

-- ---------- 5. Бичиг баримт (файл сан) ----------
create table if not exists public.files (
  id           uuid primary key default gen_random_uuid(),
  name         text not null,
  category     text,
  storage_path text not null,
  size_bytes   bigint,
  uploaded_by  uuid references public.profiles(id),
  created_at   timestamptz not null default now()
);

-- ---------- 6. Үйлдлийн бүртгэл (audit log) ----------
create table if not exists public.audit_log (
  id         bigint generated always as identity primary key,
  user_id    uuid,
  user_email text,
  action     text not null,       -- INSERT / UPDATE / DELETE
  table_name text not null,
  record_id  text,
  details    jsonb,
  created_at timestamptz not null default now()
);

-- =====================================================================
--  Туслах функцууд (эрх шалгах)
-- =====================================================================
create or replace function public.is_superadmin()
returns boolean language sql security definer stable
set search_path = public as $$
  select exists (
    select 1 from public.profiles p
    where p.id = auth.uid() and p.role = 'superadmin' and p.is_active
  );
$$;

create or replace function public.my_role()
returns public.user_role language sql security definer stable
set search_path = public as $$
  select role from public.profiles where id = auth.uid();
$$;

-- _module: 'documents' | 'files' | 'reports' | 'roadmap' | 'cards',  _action: 'view' | 'create' | 'edit'
create or replace function public.has_perm(_module text, _action text)
returns boolean language sql security definer stable
set search_path = public as $$
  select case
    when public.is_superadmin() then true
    when _action = 'view' and public.my_role() = 'director' then true
    else exists (
      select 1 from public.module_permissions mp
      where mp.user_id = auth.uid() and mp.module = _module and (
            (_action = 'view'   and mp.can_view) or
            (_action = 'create' and mp.can_create) or
            (_action = 'edit'   and mp.can_edit))
    )
  end;
$$;

-- =====================================================================
--  Шинэ auth хэрэглэгч үүсэхэд профайл автоматаар үүсгэх
-- =====================================================================
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer
set search_path = public as $$
begin
  insert into public.profiles (id, email, full_name, role)
  values (
    new.id,
    new.email,
    coalesce(new.raw_user_meta_data->>'full_name', ''),
    coalesce((new.raw_user_meta_data->>'role')::public.user_role, 'staff')
  )
  on conflict (id) do nothing;
  return new;
end; $$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- =====================================================================
--  Үйлдлийн бүртгэл (audit) ба updated_at триггерүүд
-- =====================================================================
create or replace function public.log_audit()
returns trigger language plpgsql security definer
set search_path = public as $$
declare _email text;
begin
  select email into _email from public.profiles where id = auth.uid();
  insert into public.audit_log (user_id, user_email, action, table_name, record_id, details)
  values (
    auth.uid(), _email, tg_op, tg_table_name,
    coalesce(new.id::text, old.id::text),
    case when tg_op = 'DELETE' then to_jsonb(old) else to_jsonb(new) end
  );
  return coalesce(new, old);
end; $$;

drop trigger if exists audit_documents on public.documents;
create trigger audit_documents
  after insert or update or delete on public.documents
  for each row execute function public.log_audit();

drop trigger if exists audit_files on public.files;
create trigger audit_files
  after insert or update or delete on public.files
  for each row execute function public.log_audit();

create or replace function public.touch_updated_at()
returns trigger language plpgsql as $$
begin new.updated_at = now(); return new; end; $$;

drop trigger if exists documents_touch on public.documents;
create trigger documents_touch
  before update on public.documents
  for each row execute function public.touch_updated_at();

-- =====================================================================
--  Row Level Security (RLS) — эрхийн хяналт
-- =====================================================================
alter table public.profiles           enable row level security;
alter table public.module_permissions enable row level security;
alter table public.documents          enable row level security;
alter table public.files              enable row level security;
alter table public.audit_log          enable row level security;

-- --- profiles ---
drop policy if exists profiles_select on public.profiles;
create policy profiles_select on public.profiles for select using (
  id = auth.uid() or public.is_superadmin() or public.my_role() = 'director'
);
drop policy if exists profiles_admin_write on public.profiles;
create policy profiles_admin_write on public.profiles for all
  using (public.is_superadmin()) with check (public.is_superadmin());

-- --- module_permissions ---
drop policy if exists perms_select on public.module_permissions;
create policy perms_select on public.module_permissions for select using (
  user_id = auth.uid() or public.is_superadmin() or public.my_role() = 'director'
);
drop policy if exists perms_admin_write on public.module_permissions;
create policy perms_admin_write on public.module_permissions for all
  using (public.is_superadmin()) with check (public.is_superadmin());

-- --- documents ---
drop policy if exists documents_select on public.documents;
create policy documents_select on public.documents for select
  using (public.has_perm('documents','view'));
drop policy if exists documents_insert on public.documents;
create policy documents_insert on public.documents for insert
  with check (public.has_perm('documents','create'));
drop policy if exists documents_update on public.documents;
create policy documents_update on public.documents for update
  using (public.has_perm('documents','edit')) with check (public.has_perm('documents','edit'));
drop policy if exists documents_delete on public.documents;
create policy documents_delete on public.documents for delete
  using (public.is_superadmin());

-- --- files ---
drop policy if exists files_select on public.files;
create policy files_select on public.files for select
  using (public.has_perm('files','view'));
drop policy if exists files_insert on public.files;
create policy files_insert on public.files for insert
  with check (public.has_perm('files','create'));
drop policy if exists files_update on public.files;
create policy files_update on public.files for update
  using (public.has_perm('files','edit')) with check (public.has_perm('files','edit'));
drop policy if exists files_delete on public.files;
create policy files_delete on public.files for delete
  using (public.is_superadmin());

-- --- audit_log (зөвхөн superadmin/director үзнэ; бичилт зөвхөн триггерээр) ---
drop policy if exists audit_select on public.audit_log;
create policy audit_select on public.audit_log for select
  using (public.is_superadmin() or public.my_role() = 'director');

-- =====================================================================
--  Storage bucket (бичиг баримтын файлд) — private
-- =====================================================================
insert into storage.buckets (id, name, public)
values ('docs', 'docs', false)
on conflict (id) do nothing;

drop policy if exists docs_read on storage.objects;
create policy docs_read on storage.objects for select
  using (bucket_id = 'docs' and (public.has_perm('files','view') or public.has_perm('documents','view') or public.has_perm('reports','view')));
drop policy if exists docs_write on storage.objects;
create policy docs_write on storage.objects for insert
  with check (bucket_id = 'docs' and (public.has_perm('files','create') or public.has_perm('documents','create') or public.has_perm('reports','create')));
drop policy if exists docs_update on storage.objects;
create policy docs_update on storage.objects for update
  using (bucket_id = 'docs' and public.is_superadmin());
drop policy if exists docs_delete on storage.objects;
create policy docs_delete on storage.objects for delete
  using (bucket_id = 'docs' and public.is_superadmin());

-- =====================================================================
--  Тайлан (томилолт, сарын, төслийн г.м.)
-- =====================================================================
create table if not exists public.reports (
  id          uuid primary key default gen_random_uuid(),
  title       text not null,
  report_type text not null default 'trip', -- trip=томилолт, monthly=сарын, project=төслийн, other=бусад
  location    text,           -- томилолтын газар (жишээ: Шанхай, Хятад)
  start_date  date,
  end_date    date,
  body        text,           -- тайлангийн агуулга
  file_path   text,           -- хавсралт файлын storage зам (заавал биш)
  file_name   text,
  created_by  uuid references public.profiles(id),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

drop trigger if exists audit_reports on public.reports;
create trigger audit_reports
  after insert or update or delete on public.reports
  for each row execute function public.log_audit();

drop trigger if exists reports_touch on public.reports;
create trigger reports_touch
  before update on public.reports
  for each row execute function public.touch_updated_at();

alter table public.reports enable row level security;

drop policy if exists reports_select on public.reports;
create policy reports_select on public.reports for select
  using (public.has_perm('reports','view'));
drop policy if exists reports_insert on public.reports;
create policy reports_insert on public.reports for insert
  with check (public.has_perm('reports','create'));
drop policy if exists reports_update on public.reports;
create policy reports_update on public.reports for update
  using (public.has_perm('reports','edit')) with check (public.has_perm('reports','edit'));
drop policy if exists reports_delete on public.reports;
create policy reports_delete on public.reports for delete
  using (public.is_superadmin());

-- ---------- Тайлангийн хавсралт (олон зураг / файл) ----------
create table if not exists public.report_attachments (
  id           uuid primary key default gen_random_uuid(),
  report_id    uuid not null references public.reports(id) on delete cascade,
  storage_path text not null,
  file_name    text not null,
  content_type text,
  size_bytes   bigint,
  section      text,           -- аль бүлгийн доор харагдах ("1", "2"…), null = бүлэгт хамаарахгүй
  created_by   uuid references public.profiles(id),
  created_at   timestamptz not null default now()
);
-- Өмнө нь үүсгэсэн хүснэгтэд баганыг нэмэх
alter table public.report_attachments add column if not exists section text;
create index if not exists report_attachments_report_idx on public.report_attachments(report_id);

drop trigger if exists audit_report_attachments on public.report_attachments;
create trigger audit_report_attachments
  after insert or update or delete on public.report_attachments
  for each row execute function public.log_audit();

alter table public.report_attachments enable row level security;

drop policy if exists report_att_select on public.report_attachments;
create policy report_att_select on public.report_attachments for select
  using (public.has_perm('reports','view'));
drop policy if exists report_att_insert on public.report_attachments;
create policy report_att_insert on public.report_attachments for insert
  with check (public.has_perm('reports','create') or public.has_perm('reports','edit'));
drop policy if exists report_att_update on public.report_attachments;
create policy report_att_update on public.report_attachments for update
  using (public.has_perm('reports','edit')) with check (public.has_perm('reports','edit'));
drop policy if exists report_att_delete on public.report_attachments;
create policy report_att_delete on public.report_attachments for delete
  using (public.has_perm('reports','edit'));

-- =====================================================================
--  Компанийн Roadmap (стратегийн зорилт, төсөв, зураг)
-- =====================================================================
create table if not exists public.roadmap_items (
  id           uuid primary key default gen_random_uuid(),
  title        text not null,
  description  text,
  category     text,                 -- чиглэл: үйлдвэрлэл, борлуулалт, хөрөнгө оруулалт г.м.
  status       text not null default 'planned'
               check (status in ('planned','in_progress','done','on_hold')),
  responsible  text,                 -- хариуцагч
  start_date   date,
  target_date  date,                 -- дуусгах зорилтот огноо
  progress     int not null default 0 check (progress between 0 and 100),
  currency     text not null default 'MNT' check (currency in ('MNT','USD','CNY')),
  budget       numeric(18,2),        -- төлөвлөсөн төсөв
  spent        numeric(18,2),        -- зарцуулсан дүн
  created_by   uuid references public.profiles(id),
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);

create table if not exists public.roadmap_attachments (
  id           uuid primary key default gen_random_uuid(),
  item_id      uuid not null references public.roadmap_items(id) on delete cascade,
  storage_path text not null,
  file_name    text not null,
  content_type text,
  size_bytes   bigint,
  created_by   uuid references public.profiles(id),
  created_at   timestamptz not null default now()
);
create index if not exists roadmap_attachments_item_idx on public.roadmap_attachments(item_id);

drop trigger if exists audit_roadmap_items on public.roadmap_items;
create trigger audit_roadmap_items
  after insert or update or delete on public.roadmap_items
  for each row execute function public.log_audit();

drop trigger if exists audit_roadmap_attachments on public.roadmap_attachments;
create trigger audit_roadmap_attachments
  after insert or update or delete on public.roadmap_attachments
  for each row execute function public.log_audit();

drop trigger if exists roadmap_items_touch on public.roadmap_items;
create trigger roadmap_items_touch
  before update on public.roadmap_items
  for each row execute function public.touch_updated_at();

alter table public.roadmap_items       enable row level security;
alter table public.roadmap_attachments enable row level security;

drop policy if exists roadmap_select on public.roadmap_items;
create policy roadmap_select on public.roadmap_items for select
  using (public.has_perm('roadmap','view'));
drop policy if exists roadmap_insert on public.roadmap_items;
create policy roadmap_insert on public.roadmap_items for insert
  with check (public.has_perm('roadmap','create'));
drop policy if exists roadmap_update on public.roadmap_items;
create policy roadmap_update on public.roadmap_items for update
  using (public.has_perm('roadmap','edit')) with check (public.has_perm('roadmap','edit'));
drop policy if exists roadmap_delete on public.roadmap_items;
create policy roadmap_delete on public.roadmap_items for delete
  using (public.is_superadmin());

drop policy if exists roadmap_att_select on public.roadmap_attachments;
create policy roadmap_att_select on public.roadmap_attachments for select
  using (public.has_perm('roadmap','view'));
drop policy if exists roadmap_att_insert on public.roadmap_attachments;
create policy roadmap_att_insert on public.roadmap_attachments for insert
  with check (public.has_perm('roadmap','create') or public.has_perm('roadmap','edit'));
drop policy if exists roadmap_att_delete on public.roadmap_attachments;
create policy roadmap_att_delete on public.roadmap_attachments for delete
  using (public.has_perm('roadmap','edit'));

-- Хавсралт файлын эрхэд roadmap-ийг нэмэх
drop policy if exists docs_read on storage.objects;
create policy docs_read on storage.objects for select
  using (bucket_id = 'docs' and (public.has_perm('files','view') or public.has_perm('documents','view')
         or public.has_perm('reports','view') or public.has_perm('roadmap','view')));
drop policy if exists docs_write on storage.objects;
create policy docs_write on storage.objects for insert
  with check (bucket_id = 'docs' and (public.has_perm('files','create') or public.has_perm('documents','create')
         or public.has_perm('reports','create') or public.has_perm('roadmap','create')));



-- =====================================================================
--  Нэрийн хуудас (business_cards) — schema.sql-ийн хэсэг, migration файлтай ижил
-- =====================================================================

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

-- =====================================================================
--  ДУУСЛАА. Дараа нь эхний superadmin-ээ заана:
--  1) Authentication → Users → Add user (и-мэйл+нууц үг)
--  2) Доорх мөрийг и-мэйлээ тавьж RUN дарна:
--     update public.profiles set role='superadmin' where email='ТАНЫ@MAIL';
-- =====================================================================
