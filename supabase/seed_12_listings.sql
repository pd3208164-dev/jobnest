-- =============================================================================
-- JobNest — Single Idempotent Setup + Public RLS + 12 Approved Sample Listings
-- Run once in Supabase Dashboard -> SQL Editor (Project: dmxbpcufpyuofompvyjj)
-- Safe to re-run: uses IF NOT EXISTS and deterministic UUIDs (ON CONFLICT).
-- =============================================================================

create extension if not exists "pgcrypto";

-- 1. ENUMS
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

-- 2. CORE TABLES (created if missing)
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

create table if not exists public.job_categories (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  slug text not null unique,
  description text,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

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
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint salary_range_check check (salary_max is null or salary_min is null or salary_max >= salary_min)
);

-- Allow nullable owner_id / recruiter_id on pre-existing tables so catalog seeding works
-- even before any user signs up (user-created rows still enforce auth.uid() via RLS).
alter table public.companies alter column owner_id drop not null;
alter table public.jobs alter column recruiter_id drop not null;

-- Helper functions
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

-- 3. ENABLE RLS & PUBLIC SELECT POLICIES
alter table public.job_categories enable row level security;
alter table public.companies enable row level security;
alter table public.jobs enable row level security;

drop policy if exists "categories_public_read" on public.job_categories;
create policy "categories_public_read" on public.job_categories
  for select using (true);

drop policy if exists "companies_public_read" on public.companies;
create policy "companies_public_read" on public.companies
  for select using (is_active = true or owner_id = auth.uid() or public.is_admin());

drop policy if exists "jobs_public_read_approved" on public.jobs;
create policy "jobs_public_read_approved" on public.jobs
  for select using (status = 'approved' or recruiter_id = auth.uid() or public.is_admin());

-- Ensure anon and authenticated roles have SELECT grant
grant usage on schema public to anon, authenticated;
grant select on public.job_categories to anon, authenticated;
grant select on public.companies to anon, authenticated;
grant select on public.jobs to anon, authenticated;

-- 4. SEED JOB CATEGORIES
insert into public.job_categories (id, name, slug, description, is_active) values
  ('10000000-0000-4000-8000-000000000001', 'Software Engineering', 'software-engineering', 'Frontend, backend, full-stack, mobile, and systems engineering roles.', true),
  ('10000000-0000-4000-8000-000000000002', 'Product Design', 'product-design', 'UI/UX design, design systems, research, and visual communication.', true),
  ('10000000-0000-4000-8000-000000000003', 'Product Management', 'product-management', 'Product strategy, roadmapping, analytics, and program delivery.', true),
  ('10000000-0000-4000-8000-000000000004', 'Data & Analytics', 'data-analytics', 'Data science, business intelligence, analytics engineering, and ML.', true),
  ('10000000-0000-4000-8000-000000000005', 'Marketing & Growth', 'marketing-growth', 'Content, performance marketing, brand strategy, and communications.', true),
  ('10000000-0000-4000-8000-000000000006', 'Sales & Partnerships', 'sales-partnerships', 'Account management, business development, and strategic alliances.', true),
  ('10000000-0000-4000-8000-000000000007', 'Finance & Legal', 'finance-legal', 'Accounting, FP&A, compliance, operations finance, and legal counsel.', true),
  ('10000000-0000-4000-8000-000000000008', 'Operations & Support', 'operations-support', 'People operations, recruiting, customer success, and logistics.', true),
  ('10000000-0000-4000-8000-000000000009', 'Writing & Content', 'writing-content', 'Technical writing, editorial, copywriting, and localization.', true),
  ('10000000-0000-4000-8000-000000000010', 'Cybersecurity', 'cybersecurity', 'Application security, cloud infrastructure, SOC, and GRC.', true)
on conflict (slug) do update set
  name = excluded.name,
  description = excluded.description,
  is_active = true;

-- 5. SEED 5 VERIFIED COMPANIES
insert into public.companies (id, owner_id, name, slug, industry, company_size, founded_year, headquarters, website, description, is_verified, is_active) values
  ('20000000-0000-4000-8000-000000000001', null, 'Asterisk Cloud Technologies', 'asterisk-cloud-technologies', 'Cloud & DevOps Software', '200–500', 2019, 'Bengaluru', 'https://asteriskcloud.example.com', 'Builds developer observability and cost-governance tools for fast-growing engineering teams across India and Southeast Asia.', true, true),
  ('20000000-0000-4000-8000-000000000002', null, 'Hooghly Digital Works', 'hooghly-digital-works', 'Digital Product & Commerce', '50–200', 2020, 'Kolkata', 'https://hooghlydigital.example.com', 'A Salt Lake Sector V product studio engineering retail logistics, web platforms, and enterprise workflow software.', true, true),
  ('20000000-0000-4000-8000-000000000003', null, 'Deccan FinEdge', 'deccan-finedge', 'Fintech & Payments', '100–250', 2018, 'Hyderabad', 'https://deccanfinedge.example.com', 'HITEC City financial infrastructure company powering automated reconciliation, GST compliance, and B2B payouts.', true, true),
  ('20000000-0000-4000-8000-000000000004', null, 'Clearpath Design Studio', 'clearpath-design-studio', 'Design & Creative Consulting', '15–50', 2021, 'Remote', 'https://clearpathdesign.example.com', 'Distributed design partner specializing in SaaS design systems, product research, and accessible web interfaces.', true, true),
  ('20000000-0000-4000-8000-000000000005', null, 'Northstar Civic Labs', 'northstar-civic-labs', 'EdTech & Analytics', '50–100', 2022, 'Kolkata', 'https://northstarcivic.example.com', 'Develops data platforms and learning analytics for universities, public-sector programs, and workforce academies.', true, true)
on conflict (slug) do update set
  name = excluded.name,
  industry = excluded.industry,
  headquarters = excluded.headquarters,
  description = excluded.description,
  is_verified = true,
  is_active = true;

-- 6. SEED 12 APPROVED SAMPLE LISTINGS
-- Covers Explore Jobs (full_time, fresher, part_time, contract), Internships, Remote, Freelance
-- Cities: Kolkata, Bengaluru, Hyderabad, Remote
insert into public.jobs (
  id, company_id, recruiter_id, category_id, title, description, requirements, benefits,
  job_type, work_mode, experience_level, location,
  salary_min, salary_max, salary_currency, salary_period,
  skills_required, openings, status, views_count
) values
  -- 1. Full-time / On-site / Bengaluru
  (
    '30000000-0000-4000-8000-000000000001',
    '20000000-0000-4000-8000-000000000001', null,
    '10000000-0000-4000-8000-000000000001',
    'Senior Full-Stack Engineer (React & Node.js)',
    'Lead the design and implementation of our real-time cloud billing dashboards and API gateway services. You will collaborate directly with product managers and SREs to ship reliable, low-latency workflows used by thousands of engineers daily.',
    '4+ years of production experience with TypeScript, React, Node.js, and PostgreSQL. Strong understanding of REST API design, query optimization, and automated testing.',
    'Comprehensive health insurance, flexible leave policy, annual learning stipend, and hybrid commute support.',
    'full_time', 'hybrid', 'senior', 'Bengaluru',
    1800000, 2800000, 'INR', 'year',
    array['TypeScript', 'React', 'Node.js', 'PostgreSQL', 'AWS'],
    2, 'approved', 142
  ),
  -- 2. Full-time / Hybrid / Kolkata
  (
    '30000000-0000-4000-8000-000000000002',
    '20000000-0000-4000-8000-000000000002', null,
    '10000000-0000-4000-8000-000000000001',
    'Frontend Developer — Commerce Platforms',
    'Join our Salt Lake Sector V engineering team to build responsive storefronts, checkout flows, and merchant analytics portals. You will own UI quality, performance budgets, and accessibility across desktop and mobile devices.',
    '2+ years building modern web applications with React, Tailwind CSS, and state management libraries. Familiarity with Core Web Vitals and REST/GraphQL APIs.',
    'Hybrid schedule (2 days in office), performance bonus, medical coverage for family, and team workshops.',
    'full_time', 'hybrid', 'mid', 'Kolkata',
    800000, 1400000, 'INR', 'year',
    array['React', 'TypeScript', 'Tailwind CSS', 'Next.js'],
    3, 'approved', 98
  ),
  -- 3. Full-time / On-site / Hyderabad
  (
    '30000000-0000-4000-8000-000000000003',
    '20000000-0000-4000-8000-000000000003', null,
    '10000000-0000-4000-8000-000000000004',
    'Data Engineer — Payments Pipeline',
    'Design resilient ETL pipelines and analytical data models that process millions of daily B2B payment and invoice reconciliation events. Partner closely with risk, finance, and compliance teams.',
    '2–5 years working with SQL, Python, PostgreSQL, dbt, or Apache Airflow. Experience with financial data accuracy and idempotent pipelines is a plus.',
    'Annual equity grants, health & dental cover, on-site meals, and relocation assistance to Hyderabad.',
    'full_time', 'onsite', 'mid', 'Hyderabad',
    1200000, 2000000, 'INR', 'year',
    array['Python', 'SQL', 'PostgreSQL', 'Airflow', 'dbt'],
    2, 'approved', 84
  ),
  -- 4. Fresher / On-site / Kolkata
  (
    '30000000-0000-4000-8000-000000000004',
    '20000000-0000-4000-8000-000000000005', null,
    '10000000-0000-4000-8000-000000000004',
    'Junior Business & Data Analyst (Fresher)',
    'Great starting role for recent graduates interested in EdTech and analytics. Clean datasets, build recurring SQL and Excel reports, maintain Power BI dashboards, and present insights to program leads.',
    'Bachelor degree in CS, Statistics, Economics, or related discipline. Solid grasp of SQL basics, spreadsheet modeling, and clear written communication.',
    'Structured mentorship, certification reimbursement, medical insurance, and fast-track growth reviews.',
    'fresher', 'onsite', 'fresher', 'Kolkata',
    420000, 600000, 'INR', 'year',
    array['SQL', 'Excel', 'Power BI', 'Data Analysis'],
    4, 'approved', 215
  ),
  -- 5. Internship / Hybrid / Bengaluru
  (
    '30000000-0000-4000-8000-000000000005',
    '20000000-0000-4000-8000-000000000001', null,
    '10000000-0000-4000-8000-000000000001',
    'Software Engineering Intern (Frontend)',
    '6-month paid internship shipping real customer-facing features in our React and TypeScript dashboard under weekly mentorship from senior engineers. Top performers receive pre-placement offers.',
    'Final-year student or recent graduate in CS/IT or equivalent portfolio. Familiarity with HTML, CSS, JavaScript/TypeScript, React, and Git.',
    'Monthly stipend, laptop provided, direct mentor pairing, and full-time conversion opportunity.',
    'internship', 'hybrid', 'fresher', 'Bengaluru',
    25000, 35000, 'INR', 'month',
    array['JavaScript', 'React', 'TypeScript', 'Git'],
    3, 'approved', 310
  ),
  -- 6. Internship / On-site / Hyderabad
  (
    '30000000-0000-4000-8000-000000000006',
    '20000000-0000-4000-8000-000000000003', null,
    '10000000-0000-4000-8000-000000000003',
    'Product Management Intern',
    'Work alongside our fintech product leads to run user interviews, write concise product specs, analyze funnel conversion metrics, and coordinate QA releases for merchant onboarding flows.',
    'Strong analytical thinking, curiosity about financial software, and ability to communicate clearly across engineering and operations.',
    'Monthly stipend, certificate of completion, hands-on SaaS product exposure, and PPO eligibility.',
    'internship', 'onsite', 'entry', 'Hyderabad',
    18000, 25000, 'INR', 'month',
    array['Product Strategy', 'SQL', 'User Research', 'Figma'],
    2, 'approved', 129
  ),
  -- 7. Internship / Remote
  (
    '30000000-0000-4000-8000-000000000007',
    '20000000-0000-4000-8000-000000000004', null,
    '10000000-0000-4000-8000-000000000002',
    'UI/UX Design Intern (Remote)',
    'Assist senior designers in auditing component libraries, creating interactive prototypes in Figma, documenting accessibility states, and polishing responsive SaaS screens across client engagements.',
    'Portfolio demonstrating clean visual hierarchy, typography, and at least 2 web or mobile interface projects in Figma.',
    '100% remote schedule, weekly design critiques, paid stipend, and portfolio publishing support.',
    'internship', 'remote', 'fresher', 'Remote',
    15000, 22000, 'INR', 'month',
    array['Figma', 'UI Design', 'Wireframing', 'Design Systems'],
    2, 'approved', 264
  ),
  -- 8. Remote Full-time / Cybersecurity
  (
    '30000000-0000-4000-8000-000000000008',
    '20000000-0000-4000-8000-000000000001', null,
    '10000000-0000-4000-8000-000000000010',
    'Remote Application Security Engineer',
    'Partner with product engineering squads globally to perform threat modeling, code reviews, dependency auditing, and CI/CD security automation. Help shape secure-by-default engineering standards.',
    '3+ years in AppSec, DevSecOps, or backend security. Familiarity with OWASP Top 10, OAuth 2.0, Supabase/PostgreSQL RLS, and cloud IAM.',
    'Fully remote, home-office setup allowance, wellness budget, and flexible IST overlap hours.',
    'full_time', 'remote', 'senior', 'Remote',
    2000000, 3200000, 'INR', 'year',
    array['AppSec', 'OWASP', 'PostgreSQL', 'CI/CD', 'Cloud Security'],
    1, 'approved', 176
  ),
  -- 9. Remote Full-time / Marketing
  (
    '30000000-0000-4000-8000-000000000009',
    '20000000-0000-4000-8000-000000000005', null,
    '10000000-0000-4000-8000-000000000005',
    'Growth Marketing Specialist (Remote)',
    'Own organic search strategy, paid acquisition experiments, email lifecycle campaigns, and conversion reporting for our university and learner platforms.',
    '2+ years managing B2B or EdTech growth channels, GA4/Search Console analytics, and clear copywriting across landing pages.',
    'Remote-first culture, quarterly offsites in Kolkata, generous paid time off, and training budget.',
    'full_time', 'remote', 'mid', 'Remote',
    700000, 1200000, 'INR', 'year',
    array['SEO', 'Content Marketing', 'Google Analytics', 'Copywriting'],
    1, 'approved', 112
  ),
  -- 10. Remote Part-time / Support
  (
    '30000000-0000-4000-8000-000000000010',
    '20000000-0000-4000-8000-000000000002', null,
    '10000000-0000-4000-8000-000000000008',
    'Part-Time Customer Success Associate (Remote)',
    'Support merchant teams over email and chat (20–25 hours/week), triage account questions, document FAQs, and escalate technical bugs cleanly to engineering.',
    'Excellent written English, empathy in customer communication, and prior experience with ticketing tools such as Intercom or Zendesk.',
    'Flexible daytime shift, 100% remote, reliable monthly payout, and option to move full-time.',
    'part_time', 'remote', 'entry', 'Remote',
    22000, 32000, 'INR', 'month',
    array['Customer Support', 'Communication', 'SaaS', 'Documentation'],
    2, 'approved', 91
  ),
  -- 11. Freelance / Remote
  (
    '30000000-0000-4000-8000-000000000011',
    '20000000-0000-4000-8000-000000000004', null,
    '10000000-0000-4000-8000-000000000002',
    'Freelance Design System Architect',
    'Scoped 6-week contract to audit an existing B2B SaaS interface, establish semantic color and typography tokens, and deliver 30+ accessible Figma components with developer handoff specs.',
    'Proven track record delivering scalable design systems for enterprise web products in Figma. Available 25–30 hrs/week asynchronously.',
    'Milestone-based payment, remote async workflow, and repeat retainer opportunity.',
    'freelance', 'remote', 'senior', 'Remote',
    120000, 180000, 'INR', 'project',
    array['Figma', 'Design Systems', 'WCAG', 'Tokens'],
    1, 'approved', 158
  ),
  -- 12. Freelance / Hybrid / Kolkata & Remote
  (
    '30000000-0000-4000-8000-000000000012',
    '20000000-0000-4000-8000-000000000002', null,
    '10000000-0000-4000-8000-000000000009',
    'Freelance Technical Documentation Writer',
    'Write developer onboarding guides, REST API endpoint references, and integration tutorials for our new webhook platform. Deliverables include Markdown docs and verified code snippets.',
    'Experience documenting APIs, developer SDKs, or cloud infrastructure. Comfortable reading OpenAPI specs and basic JavaScript/curl examples.',
    'Remote-friendly (optional kickoff in Kolkata), per-hour billing, and clear editorial review milestones.',
    'freelance', 'remote', 'mid', 'Kolkata / Remote',
    1200, 2000, 'INR', 'hour',
    array['Technical Writing', 'API Documentation', 'Markdown', 'OpenAPI'],
    1, 'approved', 73
  )
on conflict (id) do update set
  title = excluded.title,
  description = excluded.description,
  requirements = excluded.requirements,
  benefits = excluded.benefits,
  job_type = excluded.job_type,
  work_mode = excluded.work_mode,
  experience_level = excluded.experience_level,
  location = excluded.location,
  salary_min = excluded.salary_min,
  salary_max = excluded.salary_max,
  salary_currency = excluded.salary_currency,
  salary_period = excluded.salary_period,
  skills_required = excluded.skills_required,
  status = 'approved';

-- 7. Reload PostgREST schema cache immediately
notify pgrst, 'reload schema';
