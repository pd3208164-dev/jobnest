-- =============================================================================
-- JobNest — Complete Authentication, Database Schema, RLS & Storage Setup
-- File: db/schema.sql
-- Paste this entire script into Supabase Dashboard -> SQL Editor and click Run.
-- Project: dmxbpcufpyuofompvyjj
-- Safe to run multiple times (idempotent: IF NOT EXISTS / DROP ... IF EXISTS).
-- =============================================================================

create extension if not exists "pgcrypto";

-- -----------------------------------------------------------------------------
-- 1. ENUMS
-- -----------------------------------------------------------------------------
do $$ begin
  create type public.user_role as enum ('job_seeker', 'recruiter', 'admin');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.job_type as enum ('full_time', 'part_time', 'internship', 'freelance', 'fresher', 'contract');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.work_mode as enum ('onsite', 'remote', 'hybrid');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.experience_level as enum ('entry', 'fresher', 'mid', 'senior', 'lead');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.job_status as enum ('pending', 'approved', 'rejected', 'closed');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.application_status as enum ('submitted', 'reviewed', 'shortlisted', 'interview', 'rejected', 'hired', 'withdrawn');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.report_status as enum ('open', 'reviewing', 'resolved', 'dismissed');
exception when duplicate_object then null; end $$;

-- -----------------------------------------------------------------------------
-- 2. TABLES
-- -----------------------------------------------------------------------------

-- 2.1 profiles (linked 1:1 with auth.users; auto-populated on sign-up via trigger)
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text not null unique,
  full_name text not null default '',
  role public.user_role not null default 'job_seeker',
  headline text,
  bio text,
  location text,
  phone text,
  skills text[] not null default '{}',
  experience_years integer not null default 0 check (experience_years >= 0 and experience_years <= 60),
  education text,
  portfolio_url text,
  linkedin_url text,
  resume_url text,
  resume_filename text,
  avatar_url text,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 2.2 job_categories
create table if not exists public.job_categories (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  slug text not null unique,
  description text,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

-- 2.3 companies (owner_id nullable so seeded catalog companies work cleanly)
create table if not exists public.companies (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid references public.profiles(id) on delete set null,
  name text not null,
  slug text not null unique,
  industry text,
  company_size text,
  founded_year integer check (founded_year is null or (founded_year >= 1800 and founded_year <= 2100)),
  headquarters text,
  website text,
  logo_url text,
  cover_url text,
  description text,
  is_verified boolean not null default false,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 2.4 jobs (recruiter_id nullable + apply_email for compatibility with seed_30_listings.sql)
create table if not exists public.jobs (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  recruiter_id uuid references public.profiles(id) on delete set null,
  category_id uuid references public.job_categories(id) on delete set null,
  title text not null,
  description text not null,
  requirements text,
  benefits text,
  job_type public.job_type not null default 'full_time',
  work_mode public.work_mode not null default 'onsite',
  experience_level public.experience_level not null default 'entry',
  location text not null default 'Remote',
  salary_min integer check (salary_min is null or salary_min >= 0),
  salary_max integer check (salary_max is null or salary_max >= 0),
  salary_currency text not null default 'INR',
  salary_period text not null default 'year' check (salary_period in ('year', 'month', 'hour', 'project')),
  skills_required text[] not null default '{}',
  openings integer not null default 1 check (openings >= 1),
  application_deadline date,
  status public.job_status not null default 'pending',
  rejection_reason text,
  views_count integer not null default 0,
  apply_email text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint salary_range_check check (salary_max is null or salary_min is null or salary_max >= salary_min)
);

-- Compatibility adjustments if tables were previously created from an older script
alter table public.companies alter column owner_id drop not null;
alter table public.jobs alter column recruiter_id drop not null;
alter table public.jobs add column if not exists apply_email text;

-- 2.5 applications
create table if not exists public.applications (
  id uuid primary key default gen_random_uuid(),
  job_id uuid not null references public.jobs(id) on delete cascade,
  applicant_id uuid not null references public.profiles(id) on delete cascade,
  cover_letter text,
  resume_url text,
  resume_filename text,
  portfolio_url text,
  status public.application_status not null default 'submitted',
  recruiter_notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(job_id, applicant_id)
);

-- 2.6 saved_jobs
create table if not exists public.saved_jobs (
  id uuid primary key default gen_random_uuid(),
  job_id uuid not null references public.jobs(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  unique(job_id, user_id)
);

-- 2.7 notifications
create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  title text not null,
  message text not null,
  link text,
  is_read boolean not null default false,
  created_at timestamptz not null default now()
);

-- 2.8 reports
create table if not exists public.reports (
  id uuid primary key default gen_random_uuid(),
  job_id uuid not null references public.jobs(id) on delete cascade,
  reporter_id uuid references public.profiles(id) on delete set null,
  reason text not null,
  details text,
  status public.report_status not null default 'open',
  admin_notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 2.9 contact_messages
create table if not exists public.contact_messages (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  email text not null,
  subject text not null,
  message text not null,
  status text not null default 'new' check (status in ('new', 'read', 'replied')),
  created_at timestamptz not null default now()
);

-- -----------------------------------------------------------------------------
-- 3. INDEXES
-- -----------------------------------------------------------------------------
create index if not exists idx_profiles_role on public.profiles(role);
create index if not exists idx_jobs_status on public.jobs(status);
create index if not exists idx_jobs_type on public.jobs(job_type);
create index if not exists idx_jobs_work_mode on public.jobs(work_mode);
create index if not exists idx_jobs_company on public.jobs(company_id);
create index if not exists idx_jobs_recruiter on public.jobs(recruiter_id);
create index if not exists idx_jobs_category on public.jobs(category_id);
create index if not exists idx_jobs_created_at on public.jobs(created_at desc);
create index if not exists idx_applications_job on public.applications(job_id);
create index if not exists idx_applications_applicant on public.applications(applicant_id);
create index if not exists idx_saved_jobs_user on public.saved_jobs(user_id);
create index if not exists idx_notifications_user on public.notifications(user_id, created_at desc);
create index if not exists idx_reports_status on public.reports(status);

-- -----------------------------------------------------------------------------
-- 4. HELPER FUNCTIONS (SECURITY DEFINER to prevent RLS recursion) & TRIGGERS
-- -----------------------------------------------------------------------------
create or replace function public.handle_updated_at()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists trg_profiles_updated_at on public.profiles;
create trigger trg_profiles_updated_at before update on public.profiles for each row execute function public.handle_updated_at();

drop trigger if exists trg_companies_updated_at on public.companies;
create trigger trg_companies_updated_at before update on public.companies for each row execute function public.handle_updated_at();

drop trigger if exists trg_jobs_updated_at on public.jobs;
create trigger trg_jobs_updated_at before update on public.jobs for each row execute function public.handle_updated_at();

drop trigger if exists trg_applications_updated_at on public.applications;
create trigger trg_applications_updated_at before update on public.applications for each row execute function public.handle_updated_at();

drop trigger if exists trg_reports_updated_at on public.reports;
create trigger trg_reports_updated_at before update on public.reports for each row execute function public.handle_updated_at();

create or replace function public.current_user_role()
returns public.user_role
language sql
stable
security definer
set search_path = public
as $$
  select role from public.profiles where id = auth.uid();
$$;

create or replace function public.current_user_is_active()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select coalesce((select is_active from public.profiles where id = auth.uid()), true);
$$;

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.profiles where id = auth.uid() and role = 'admin' and is_active = true
  );
$$;

create or replace function public.company_is_verified(target_company_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select coalesce((select is_verified from public.companies where id = target_company_id), false);
$$;

create or replace function public.job_current_status(target_job_id uuid)
returns public.job_status
language sql
stable
security definer
set search_path = public
as $$
  select status from public.jobs where id = target_job_id;
$$;

-- Helper so recruiters can read profiles of applicants without recursive RLS lookups
create or replace function public.recruiter_can_view_profile(target_profile_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.applications a
    join public.jobs j on j.id = a.job_id
    where a.applicant_id = target_profile_id
      and j.recruiter_id = auth.uid()
  );
$$;

-- Automatically create a public.profiles row whenever a user signs up in auth.users
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  requested_role text;
  final_role public.user_role;
  safe_email text;
  safe_name text;
begin
  -- Restrict self-registration strictly to job_seeker or recruiter (never admin)
  requested_role := lower(coalesce(new.raw_user_meta_data ->> 'role', 'job_seeker'));
  if requested_role = 'recruiter' then
    final_role := 'recruiter'::public.user_role;
  else
    final_role := 'job_seeker'::public.user_role;
  end if;

  safe_email := coalesce(nullif(trim(new.email), ''), new.id::text || '@users.local');
  safe_name := coalesce(
    nullif(trim(new.raw_user_meta_data ->> 'full_name'), ''),
    nullif(split_part(safe_email, '@', 1), ''),
    'JobNest Member'
  );

  insert into public.profiles (id, email, full_name, role)
  values (new.id, safe_email, safe_name, final_role)
  on conflict (id) do nothing;

  return new;
exception when unique_violation then
  -- Do not block auth.users creation if an orphan profile shares the same email
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Safely increment job view count for approved listings
create or replace function public.increment_job_view(target_job_id uuid)
returns void
language sql
security definer
set search_path = public
as $$
  update public.jobs
  set views_count = views_count + 1
  where id = target_job_id and status = 'approved';
$$;

-- -----------------------------------------------------------------------------
-- 5. GRANTS (ensures anon & authenticated roles have proper table privileges)
-- -----------------------------------------------------------------------------
grant usage on schema public to anon, authenticated;

grant select on public.job_categories, public.companies, public.jobs to anon, authenticated;
grant insert on public.contact_messages to anon, authenticated;

grant select, insert, update on public.profiles to authenticated;
grant insert, update, delete on public.companies, public.jobs to authenticated;
grant select, insert, update on public.applications to authenticated;
grant select, insert, update, delete on public.saved_jobs, public.notifications to authenticated;
grant select, insert, update, delete on public.reports to authenticated;
grant insert, update, delete on public.job_categories to authenticated;
grant select, update on public.contact_messages to authenticated;

grant execute on function public.increment_job_view(uuid) to anon, authenticated;
grant execute on function public.is_admin() to authenticated;
grant execute on function public.current_user_role() to authenticated;
grant execute on function public.current_user_is_active() to authenticated;
grant execute on function public.company_is_verified(uuid) to authenticated;
grant execute on function public.job_current_status(uuid) to authenticated;
grant execute on function public.recruiter_can_view_profile(uuid) to authenticated;

-- -----------------------------------------------------------------------------
-- 6. ROW LEVEL SECURITY (RLS)
-- -----------------------------------------------------------------------------
alter table public.profiles enable row level security;
alter table public.job_categories enable row level security;
alter table public.companies enable row level security;
alter table public.jobs enable row level security;
alter table public.applications enable row level security;
alter table public.saved_jobs enable row level security;
alter table public.notifications enable row level security;
alter table public.reports enable row level security;
alter table public.contact_messages enable row level security;

-- PROFILES
drop policy if exists "profiles_select_own_or_admin" on public.profiles;
create policy "profiles_select_own_or_admin" on public.profiles
  for select using (
    auth.uid() = id
    or public.is_admin()
    or public.recruiter_can_view_profile(profiles.id)
  );

drop policy if exists "profiles_insert_own" on public.profiles;
create policy "profiles_insert_own" on public.profiles
  for insert with check (
    auth.uid() = id
    and role in ('job_seeker', 'recruiter')
  );

drop policy if exists "profiles_update_own_no_escalation" on public.profiles;
create policy "profiles_update_own_no_escalation" on public.profiles
  for update using (auth.uid() = id or public.is_admin())
  with check (
    public.is_admin()
    or (
      auth.uid() = id
      and role = public.current_user_role()
      and is_active = public.current_user_is_active()
    )
  );

-- JOB_CATEGORIES
drop policy if exists "categories_public_read" on public.job_categories;
create policy "categories_public_read" on public.job_categories
  for select using (true);

drop policy if exists "categories_admin_manage" on public.job_categories;
create policy "categories_admin_manage" on public.job_categories
  for all using (public.is_admin()) with check (public.is_admin());

-- COMPANIES
drop policy if exists "companies_public_read" on public.companies;
create policy "companies_public_read" on public.companies
  for select using (is_active = true or owner_id = auth.uid() or public.is_admin());

drop policy if exists "companies_recruiter_insert" on public.companies;
create policy "companies_recruiter_insert" on public.companies
  for insert with check (
    auth.uid() = owner_id
    and public.current_user_role() in ('recruiter', 'admin')
  );

drop policy if exists "companies_owner_or_admin_update" on public.companies;
create policy "companies_owner_or_admin_update" on public.companies
  for update using (owner_id = auth.uid() or public.is_admin())
  with check (
    public.is_admin()
    or (
      owner_id = auth.uid()
      and is_verified = public.company_is_verified(companies.id)
    )
  );

drop policy if exists "companies_owner_or_admin_delete" on public.companies;
create policy "companies_owner_or_admin_delete" on public.companies
  for delete using (owner_id = auth.uid() or public.is_admin());

-- JOBS
drop policy if exists "jobs_public_read_approved" on public.jobs;
create policy "jobs_public_read_approved" on public.jobs
  for select using (
    status = 'approved'
    or recruiter_id = auth.uid()
    or public.is_admin()
  );

drop policy if exists "jobs_recruiter_insert" on public.jobs;
create policy "jobs_recruiter_insert" on public.jobs
  for insert with check (
    auth.uid() = recruiter_id
    and public.current_user_role() in ('recruiter', 'admin')
    and (public.is_admin() or status = 'pending')
    and exists (
      select 1 from public.companies c
      where c.id = company_id and (c.owner_id = auth.uid() or public.is_admin())
    )
  );

drop policy if exists "jobs_recruiter_or_admin_update" on public.jobs;
create policy "jobs_recruiter_or_admin_update" on public.jobs
  for update using (recruiter_id = auth.uid() or public.is_admin())
  with check (
    public.is_admin()
    or (
      recruiter_id = auth.uid()
      and status in ('pending', 'closed', public.job_current_status(jobs.id))
    )
  );

drop policy if exists "jobs_recruiter_or_admin_delete" on public.jobs;
create policy "jobs_recruiter_or_admin_delete" on public.jobs
  for delete using (recruiter_id = auth.uid() or public.is_admin());

-- APPLICATIONS
drop policy if exists "applications_select_participants" on public.applications;
create policy "applications_select_participants" on public.applications
  for select using (
    applicant_id = auth.uid()
    or public.is_admin()
    or exists (
      select 1 from public.jobs j
      where j.id = applications.job_id and j.recruiter_id = auth.uid()
    )
  );

drop policy if exists "applications_seeker_insert" on public.applications;
create policy "applications_seeker_insert" on public.applications
  for insert with check (
    applicant_id = auth.uid()
    and status = 'submitted'
    and exists (
      select 1 from public.jobs j where j.id = job_id and j.status = 'approved'
    )
  );

drop policy if exists "applications_update_participants" on public.applications;
create policy "applications_update_participants" on public.applications
  for update using (
    applicant_id = auth.uid()
    or public.is_admin()
    or exists (
      select 1 from public.jobs j
      where j.id = applications.job_id and j.recruiter_id = auth.uid()
    )
  )
  with check (
    public.is_admin()
    or exists (
      select 1 from public.jobs j
      where j.id = applications.job_id and j.recruiter_id = auth.uid()
    )
    or (applicant_id = auth.uid() and status = 'withdrawn')
  );

-- SAVED_JOBS
drop policy if exists "saved_jobs_own_all" on public.saved_jobs;
create policy "saved_jobs_own_all" on public.saved_jobs
  for all using (user_id = auth.uid()) with check (user_id = auth.uid());

-- NOTIFICATIONS
drop policy if exists "notifications_own_select_update" on public.notifications;
create policy "notifications_own_select_update" on public.notifications
  for select using (user_id = auth.uid() or public.is_admin());

drop policy if exists "notifications_own_update" on public.notifications;
create policy "notifications_own_update" on public.notifications
  for update using (user_id = auth.uid() or public.is_admin());

drop policy if exists "notifications_authenticated_insert" on public.notifications;
create policy "notifications_authenticated_insert" on public.notifications
  for insert with check (auth.uid() is not null);

drop policy if exists "notifications_own_delete" on public.notifications;
create policy "notifications_own_delete" on public.notifications
  for delete using (user_id = auth.uid() or public.is_admin());

-- REPORTS
drop policy if exists "reports_insert_authenticated" on public.reports;
create policy "reports_insert_authenticated" on public.reports
  for insert with check (auth.uid() is not null and reporter_id = auth.uid());

drop policy if exists "reports_select_own_or_admin" on public.reports;
create policy "reports_select_own_or_admin" on public.reports
  for select using (reporter_id = auth.uid() or public.is_admin());

drop policy if exists "reports_admin_update_delete" on public.reports;
create policy "reports_admin_update_delete" on public.reports
  for all using (public.is_admin()) with check (public.is_admin());

-- CONTACT_MESSAGES
drop policy if exists "contact_messages_public_insert" on public.contact_messages;
create policy "contact_messages_public_insert" on public.contact_messages
  for insert with check (true);

drop policy if exists "contact_messages_admin_read" on public.contact_messages;
create policy "contact_messages_admin_read" on public.contact_messages
  for select using (public.is_admin());

drop policy if exists "contact_messages_admin_update" on public.contact_messages;
create policy "contact_messages_admin_update" on public.contact_messages
  for update using (public.is_admin());

-- -----------------------------------------------------------------------------
-- 7. STORAGE BUCKETS & POLICIES (resumes private, company-assets public)
-- -----------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  ('resumes', 'resumes', false, 5242880, array['application/pdf', 'application/msword', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document']),
  ('company-assets', 'company-assets', true, 3145728, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;

drop policy if exists "resumes_owner_insert" on storage.objects;
create policy "resumes_owner_insert" on storage.objects
  for insert with check (
    bucket_id = 'resumes' and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists "resumes_owner_update" on storage.objects;
create policy "resumes_owner_update" on storage.objects
  for update using (
    bucket_id = 'resumes' and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists "resumes_owner_delete" on storage.objects;
create policy "resumes_owner_delete" on storage.objects
  for delete using (
    bucket_id = 'resumes' and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists "resumes_read_authorized" on storage.objects;
create policy "resumes_read_authorized" on storage.objects
  for select using (
    bucket_id = 'resumes'
    and (
      (storage.foldername(name))[1] = auth.uid()::text
      or public.is_admin()
      or exists (
        select 1 from public.applications a
        join public.jobs j on j.id = a.job_id
        where j.recruiter_id = auth.uid()
          and a.applicant_id::text = (storage.foldername(name))[1]
      )
    )
  );

drop policy if exists "company_assets_public_read" on storage.objects;
create policy "company_assets_public_read" on storage.objects
  for select using (bucket_id = 'company-assets');

drop policy if exists "company_assets_owner_insert" on storage.objects;
create policy "company_assets_owner_insert" on storage.objects
  for insert with check (
    bucket_id = 'company-assets'
    and auth.uid() is not null
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists "company_assets_owner_update" on storage.objects;
create policy "company_assets_owner_update" on storage.objects
  for update using (
    bucket_id = 'company-assets'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

-- -----------------------------------------------------------------------------
-- 8. DEFAULT JOB CATEGORIES (idempotent)
-- -----------------------------------------------------------------------------
insert into public.job_categories (name, slug, description) values
  ('Software Engineering', 'software-engineering', 'Frontend, backend, full-stack, mobile, and systems engineering roles.'),
  ('Product Design', 'product-design', 'UI/UX design, design systems, research, and visual communication.'),
  ('Product Management', 'product-management', 'Product strategy, roadmapping, analytics, and program delivery.'),
  ('Data & Analytics', 'data-analytics', 'Data science, business intelligence, analytics engineering, and ML.'),
  ('Marketing & Growth', 'marketing-growth', 'Content, performance marketing, brand strategy, and communications.'),
  ('Sales & Partnerships', 'sales-partnerships', 'Account management, business development, and strategic alliances.'),
  ('Finance & Legal', 'finance-legal', 'Accounting, FP&A, compliance, operations finance, and legal counsel.'),
  ('Operations & Support', 'operations-support', 'People operations, recruiting, customer success, and logistics.'),
  ('Writing & Content', 'writing-content', 'Technical writing, editorial, copywriting, and localization.'),
  ('Cybersecurity', 'cybersecurity', 'Application security, cloud infrastructure, SOC, and GRC.')
on conflict (slug) do nothing;

-- -----------------------------------------------------------------------------
-- 9. BACKFILL PROFILES FOR ANY EXISTING auth.users ACCOUNTS
-- (Ensures users who signed up before running db/schema.sql get a profile row)
-- -----------------------------------------------------------------------------
insert into public.profiles (id, email, full_name, role)
select
  u.id,
  coalesce(nullif(trim(u.email), ''), u.id::text || '@users.local'),
  coalesce(
    nullif(trim(u.raw_user_meta_data ->> 'full_name'), ''),
    nullif(split_part(coalesce(u.email, ''), '@', 1), ''),
    'JobNest Member'
  ),
  case
    when lower(coalesce(u.raw_user_meta_data ->> 'role', 'job_seeker')) = 'recruiter'
      then 'recruiter'::public.user_role
    else 'job_seeker'::public.user_role
  end
from auth.users u
on conflict (id) do nothing;

-- -----------------------------------------------------------------------------
-- 10. RELOAD POSTGREST SCHEMA CACHE
-- -----------------------------------------------------------------------------
notify pgrst, 'reload schema';

-- =============================================================================
-- OPTIONAL: PROMOTE YOUR ACCOUNT TO ADMIN AFTER REGISTERING
-- Run separately in SQL Editor with your registered email:
-- update public.profiles set role = 'admin' where email = 'you@example.com';
-- =============================================================================
