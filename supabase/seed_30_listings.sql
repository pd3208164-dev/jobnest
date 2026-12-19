-- =============================================================================
-- JobNest — Complete Idempotent Setup + Public SELECT RLS + 30 Approved Listings
-- Paste this entire script into Supabase Dashboard -> SQL Editor and click Run.
-- Project: dmxbpcufpyuofompvyjj
-- Safe to run multiple times (uses IF NOT EXISTS and ON CONFLICT).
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

-- 2. TABLES (matching exact table & column names queried by JobNest)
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
  apply_email text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint salary_range_check check (salary_max is null or salary_min is null or salary_max >= salary_min)
);

-- Make sure pre-existing tables allow nullable owner_id/recruiter_id and have apply_email
alter table public.companies alter column owner_id drop not null;
alter table public.jobs alter column recruiter_id drop not null;
alter table public.jobs add column if not exists apply_email text;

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

-- 3. PUBLIC SELECT RLS POLICIES & GRANTS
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

grant usage on schema public to anon, authenticated;
grant select on public.job_categories to anon, authenticated;
grant select on public.companies to anon, authenticated;
grant select on public.jobs to anon, authenticated;

-- 4. SEED 10 JOB CATEGORIES
insert into public.job_categories (id, name, slug, description, is_active) values
  ('10000000-0000-4000-8000-000000000001', 'Software Engineering', 'software-engineering', 'Frontend, backend, full-stack, mobile, and systems engineering roles.', true),
  ('10000000-0000-4000-8000-000000000002', 'Product Design', 'product-design', 'UI/UX design, design systems, research, and visual communication.', true),
  ('10000000-0000-4000-8000-000000000003', 'Product Management', 'product-management', 'Product strategy, roadmapping, analytics, and program delivery.', true),
  ('10000000-0000-4000-8000-000000000004', 'Data & Analytics', 'data-analytics', 'Data science, business intelligence, SQL, Power BI, and ML.', true),
  ('10000000-0000-4000-8000-000000000005', 'Marketing & Growth', 'marketing-growth', 'Content, SEO, performance marketing, and brand communications.', true),
  ('10000000-0000-4000-8000-000000000006', 'Sales & Partnerships', 'sales-partnerships', 'Account management, business development, and strategic alliances.', true),
  ('10000000-0000-4000-8000-000000000007', 'Finance & Legal', 'finance-legal', 'Accounting, FP&A, compliance, operations finance, and legal counsel.', true),
  ('10000000-0000-4000-8000-000000000008', 'Operations & Support', 'operations-support', 'People operations, recruiting, customer success, and logistics.', true),
  ('10000000-0000-4000-8000-000000000009', 'Writing & Content', 'writing-content', 'Technical writing, editorial, copywriting, and localization.', true),
  ('10000000-0000-4000-8000-000000000010', 'Cybersecurity', 'cybersecurity', 'Application security, cloud infrastructure, SOC, and GRC.', true)
on conflict (slug) do update set
  name = excluded.name,
  description = excluded.description,
  is_active = true;

-- 5. SEED 10 VERIFIED COMPANIES
insert into public.companies (id, owner_id, name, slug, industry, company_size, founded_year, headquarters, website, description, is_verified, is_active) values
  ('20000000-0000-4000-8000-000000000001', null, 'Asterisk Cloud Technologies', 'asterisk-cloud-technologies', 'Cloud & DevOps Software', '200–500', 2019, 'Bengaluru', 'https://asteriskcloud.example.com', 'Builds developer observability, cost-governance, and deployment automation platforms for engineering teams across India and Southeast Asia.', true, true),
  ('20000000-0000-4000-8000-000000000002', null, 'Hooghly Digital Works', 'hooghly-digital-works', 'Digital Product & Commerce', '50–200', 2020, 'Kolkata', 'https://hooghlydigital.example.com', 'Salt Lake Sector V product studio building retail logistics platforms, modern web storefronts, and analytics portals for regional brands.', true, true),
  ('20000000-0000-4000-8000-000000000003', null, 'Deccan FinEdge', 'deccan-finedge', 'Fintech & Payments', '100–250', 2018, 'Hyderabad', 'https://deccanfinedge.example.com', 'HITEC City financial infrastructure platform powering automated reconciliation, GST compliance workflows, and B2B payout APIs.', true, true),
  ('20000000-0000-4000-8000-000000000004', null, 'Clearpath Design Studio', 'clearpath-design-studio', 'Design & Creative Consulting', '15–50', 2021, 'Remote', 'https://clearpathdesign.example.com', 'Distributed product design studio specializing in SaaS design systems, usability research, conversion landing pages, and accessible web UI.', true, true),
  ('20000000-0000-4000-8000-000000000005', null, 'Northstar Civic Labs', 'northstar-civic-labs', 'EdTech & Analytics', '50–100', 2022, 'Kolkata', 'https://northstarcivic.example.com', 'Develops learning analytics, BI reporting suites, and workforce readiness platforms for universities and public skill programs.', true, true),
  ('20000000-0000-4000-8000-000000000006', null, 'BayPort Logistics Analytics', 'bayport-logistics-analytics', 'Supply Chain & Maritime Tech', '50–150', 2019, 'Haldia', 'https://bayportlogistics.example.com', 'Builds port telemetry, cargo routing dashboards, and automation scripts supporting industrial shipping corridors across eastern India.', true, true),
  ('20000000-0000-4000-8000-000000000007', null, 'Sahyadri Data Systems', 'sahyadri-data-systems', 'Enterprise BI & AI', '150–300', 2017, 'Pune', 'https://sahyadridata.example.com', 'Delivers applied analytics, forecasting engines, and warehouse modernization for healthcare and manufacturing enterprises.', true, true),
  ('20000000-0000-4000-8000-000000000008', null, 'Westcoast FinServe Digital', 'westcoast-finserve-digital', 'WealthTech & Advisory', '250–600', 2016, 'Mumbai', 'https://westcoastfinserve.example.com', 'Builds mobile-first portfolio tracking, advisory tools, and automated compliance reporting for modern financial advisors in Mumbai.', true, true),
  ('20000000-0000-4000-8000-000000000009', null, 'Coromandel HealthTech', 'coromandel-healthtech', 'Healthcare SaaS', '100–250', 2020, 'Chennai', 'https://coromandelhealth.example.com', 'Operates clinic management software, diagnostic reporting pipelines, and telehealth scheduling across South India.', true, true),
  ('20000000-0000-4000-8000-000000000010', null, 'Yamuna Growth Ventures', 'yamuna-growth-ventures', 'B2B SaaS & Marketing Tech', '40–120', 2021, 'Delhi NCR', 'https://yamunagrowth.example.com', 'Helps B2B startups across Gurugram and Noida automate revenue analytics, lifecycle campaigns, and inbound conversion pipelines.', true, true)
on conflict (slug) do update set
  name = excluded.name,
  industry = excluded.industry,
  headquarters = excluded.headquarters,
  description = excluded.description,
  is_verified = true,
  is_active = true;

-- 6. SEED 30 APPROVED LISTINGS
insert into public.jobs (
  id, company_id, recruiter_id, category_id, title, description, requirements, benefits,
  job_type, work_mode, experience_level, location,
  salary_min, salary_max, salary_currency, salary_period,
  skills_required, openings, status, views_count, apply_email
) values
  -- 8 FULL-TIME / FRESHER
  ('40000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000001', null, '10000000-0000-4000-8000-000000000001', 'Senior Full-Stack Engineer (React & Node.js)', 'Lead architecture and delivery of our real-time cloud observability dashboards and billing API services used by thousands of engineering teams across Asia.', E'Responsibilities:\n- Design scalable React + TypeScript frontends and Node.js REST APIs.\n- Optimize PostgreSQL queries, indexing strategies, and caching layers.\n- Mentor mid-level engineers and review pull requests.\n\nQualifications:\n- 4+ years building production SaaS web applications.\n- Strong command of TypeScript, Node.js, PostgreSQL, and AWS.', 'Health insurance for family, hybrid schedule, annual ₹45,000 learning stipend, and equity options.', 'full_time', 'hybrid', 'senior', 'Bengaluru', 1800000, 2800000, 'INR', 'year', array['TypeScript', 'React', 'Node.js', 'PostgreSQL', 'AWS'], 2, 'approved', 342, 'careers@asteriskcloud.example.com'),
  ('40000000-0000-4000-8000-000000000002', '20000000-0000-4000-8000-000000000002', null, '10000000-0000-4000-8000-000000000001', 'Junior Web Developer', 'Beginner-friendly engineering position at our Salt Lake Sector V studio. Build responsive storefronts, landing pages, and internal workflow tools with React and Tailwind CSS.', E'Responsibilities:\n- Translate Figma layouts into accessible HTML, CSS, and React components.\n- Integrate REST APIs and handle loading/error states cleanly.\n- Collaborate with QA and product managers during weekly sprints.\n\nQualifications:\n- 0–1.5 years of experience or strong personal/college web projects.\n- Familiarity with JavaScript, React, Tailwind CSS, and Git.', 'Structured onboarding mentorship, 2 days work-from-home, medical coverage, and performance bonus.', 'fresher', 'hybrid', 'fresher', 'Kolkata', 420000, 650000, 'INR', 'year', array['HTML', 'CSS', 'JavaScript', 'React', 'Tailwind CSS', 'Git'], 3, 'approved', 418, 'jobs@hooghlydigital.example.com'),
  ('40000000-0000-4000-8000-000000000003', '20000000-0000-4000-8000-000000000003', null, '10000000-0000-4000-8000-000000000004', 'Data Engineer — Payments Pipeline', 'Own ETL pipelines and warehouse modeling for millions of daily B2B invoice and reconciliation transactions processed through our HITEC City platform.', E'Responsibilities:\n- Build reliable Python/SQL ingestion and dbt transformation workflows.\n- Maintain data quality tests, SLA alerts, and reconciliation audits.\n- Partner with finance and risk analytics squads.\n\nQualifications:\n- 2–5 years working with SQL, Python, PostgreSQL, Airflow, or dbt.', 'Equity grants, comprehensive medical cover, catered office meals, and relocation support.', 'full_time', 'onsite', 'mid', 'Hyderabad', 1200000, 2100000, 'INR', 'year', array['Python', 'SQL', 'PostgreSQL', 'dbt', 'Airflow'], 2, 'approved', 205, 'talent@deccanfinedge.example.com'),
  ('40000000-0000-4000-8000-000000000004', '20000000-0000-4000-8000-000000000006', null, '10000000-0000-4000-8000-000000000004', 'Operations Data Analyst', 'Analyze port turnaround metrics, fleet fuel efficiency, and cargo scheduling KPIs for our Haldia industrial operations unit.', E'Responsibilities:\n- Prepare weekly executive dashboards in Power BI and Excel.\n- Query operational databases using SQL to surface bottlenecks.\n- Automate recurring summary reports using Python scripts.\n\nQualifications:\n- 1–3 years in logistics, manufacturing, or business analytics.\n- Proficiency in SQL, Excel, and Power BI.', 'On-site accommodation allowance, group medical insurance, and annual bonus.', 'full_time', 'onsite', 'mid', 'Haldia', 550000, 850000, 'INR', 'year', array['SQL', 'Power BI', 'Excel', 'Python', 'Logistics Analytics'], 2, 'approved', 164, 'hr@bayportlogistics.example.com'),
  ('40000000-0000-4000-8000-000000000005', '20000000-0000-4000-8000-000000000007', null, '10000000-0000-4000-8000-000000000004', 'Principal Data Scientist (Forecasting)', 'Lead applied ML initiatives building demand forecasting and anomaly detection models for manufacturing and healthcare enterprise accounts.', E'Responsibilities:\n- Architect end-to-end time-series forecasting pipelines.\n- Evaluate model drift, calibration, and business ROI.\n- Present technical roadmaps to enterprise stakeholders.\n\nQualifications:\n- 6+ years in data science/ML with Python, scikit-learn, and SQL.', 'Leadership bonus, flexible hybrid work in Pune, conference sponsorship, and wellness cover.', 'full_time', 'hybrid', 'lead', 'Pune', 2600000, 3800000, 'INR', 'year', array['Python', 'Machine Learning', 'Time Series', 'SQL', 'MLOps'], 1, 'approved', 129, 'careers@sahyadridata.example.com'),
  ('40000000-0000-4000-8000-000000000006', '20000000-0000-4000-8000-000000000008', null, '10000000-0000-4000-8000-000000000003', 'Product Manager — WealthTech Mobile', 'Shape onboarding, SIP automation, and portfolio analytics experiences across our mobile applications serving over 400,000 retail investors.', E'Responsibilities:\n- Own product discovery, PRDs, and quarterly KPI targets.\n- Collaborate with design, engineering, and SEBI compliance leads.\n- Run A/B experiments to improve retention and activation.\n\nQualifications:\n- 3–6 years of consumer fintech or mobile product management experience.', 'Performance bonus, ESOPs, hybrid Mumbai BKC office, and family health coverage.', 'full_time', 'hybrid', 'senior', 'Mumbai', 2200000, 3200000, 'INR', 'year', array['Product Management', 'SQL', 'Analytics', 'Fintech', 'A/B Testing'], 1, 'approved', 238, 'people@westcoastfinserve.example.com'),
  ('40000000-0000-4000-8000-000000000007', '20000000-0000-4000-8000-000000000009', null, '10000000-0000-4000-8000-000000000001', 'Backend Engineer (Python & FastAPI)', 'Build secure clinic scheduling, diagnostic PDF ingestion, and notification microservices powering our hospital SaaS network in Chennai.', E'Responsibilities:\n- Develop clean RESTful APIs using FastAPI and SQLAlchemy.\n- Design relational schemas and background job queues.\n- Maintain automated unit and integration test suites.\n\nQualifications:\n- 2+ years experience with Python, PostgreSQL, Docker, and cloud APIs.', 'Medical coverage, hybrid flexibility, meal vouchers, and certification allowance.', 'full_time', 'hybrid', 'mid', 'Chennai', 1000000, 1650000, 'INR', 'year', array['Python', 'FastAPI', 'PostgreSQL', 'Docker', 'REST APIs'], 2, 'approved', 177, 'hiring@coromandelhealth.example.com'),
  ('40000000-0000-4000-8000-000000000008', '20000000-0000-4000-8000-000000000010', null, '10000000-0000-4000-8000-000000000006', 'Enterprise Account Executive (B2B SaaS)', 'Manage full-cycle enterprise sales across Delhi NCR and North India, partnering with SaaS founders and revenue leaders to close annual analytics contracts.', E'Responsibilities:\n- Run consultative product demos and commercial negotiations.\n- Build outbound pipeline with SDR and marketing partners.\n- Maintain clean CRM forecasts and account plans.\n\nQualifications:\n- 3+ years closing B2B SaaS or martech deals.', 'Uncapped commission structure, travel allowance, health cover, and Gurugram hybrid setup.', 'full_time', 'hybrid', 'mid', 'Delhi NCR', 1400000, 2400000, 'INR', 'year', array['B2B Sales', 'SaaS', 'HubSpot', 'Negotiation', 'Pipeline Management'], 2, 'approved', 112, 'sales-careers@yamunagrowth.example.com'),

  -- 8 INTERNSHIPS
  ('40000000-0000-4000-8000-000000000009', '20000000-0000-4000-8000-000000000005', null, '10000000-0000-4000-8000-000000000004', 'Data Analyst Intern', 'Student-friendly 6-month internship analyzing learner engagement, cohort completion trends, and regional program outcomes with our Kolkata analytics team.', E'Responsibilities:\n- Clean and validate CSV and SQL datasets for recurring reports.\n- Create interactive charts and summary decks for program managers.\n- Document metric definitions and data QA checks.\n\nQualifications:\n- Pursuing or completed B.Sc, B.Tech, BCA, or Economics degree.\n- Comfort with Excel, basic SQL, and analytical thinking.', 'Paid monthly stipend, internship certificate, 1:1 mentor guidance, and PPO opportunity.', 'internship', 'hybrid', 'fresher', 'Kolkata', 14000, 20000, 'INR', 'month', array['SQL', 'Excel', 'Data Cleaning', 'Reporting', 'Statistics'], 3, 'approved', 521, 'internships@northstarcivic.example.com'),
  ('40000000-0000-4000-8000-000000000010', '20000000-0000-4000-8000-000000000007', null, '10000000-0000-4000-8000-000000000004', 'Business & AI Analyst Intern', 'Assist consulting analysts in evaluating workflow automation opportunities, benchmarking AI-assisted analytics tools, and turning raw business metrics into executive briefs.', E'Responsibilities:\n- Gather stakeholder requirements and map existing reporting flows.\n- Prototype lightweight prompt workflows and spreadsheet evaluations.\n- Draft structured comparison memos and KPI scorecards.\n\nQualifications:\n- Final-year undergraduate or postgraduate student.\n- Strong curiosity about business analytics, Excel, SQL, and applied AI tools.', 'Monthly stipend, remote flexibility, portfolio case-study credit, and completion letter.', 'internship', 'remote', 'fresher', 'Remote', 16000, 24000, 'INR', 'month', array['Business Analysis', 'SQL', 'Excel', 'AI Tools', 'Presentation'], 2, 'approved', 612, 'campus@sahyadridata.example.com'),
  ('40000000-0000-4000-8000-000000000011', '20000000-0000-4000-8000-000000000001', null, '10000000-0000-4000-8000-000000000001', 'Frontend React Intern', 'Ship production React + TypeScript interface components for our developer console alongside senior frontend engineers during a paid 6-month cohort.', E'Responsibilities:\n- Build reusable UI widgets with React, TypeScript, and Tailwind CSS.\n- Fix responsive layout issues and add interactive form validation.\n- Participate in weekly code reviews and sprint demos.\n\nQualifications:\n- Hands-on familiarity with HTML, CSS, JavaScript, React, and GitHub.', 'Competitive stipend, loaner laptop, mentorship reviews, and full-time conversion path.', 'internship', 'hybrid', 'fresher', 'Bengaluru', 25000, 35000, 'INR', 'month', array['React', 'JavaScript', 'TypeScript', 'Tailwind CSS', 'Git'], 4, 'approved', 740, 'interns@asteriskcloud.example.com'),
  ('40000000-0000-4000-8000-000000000012', '20000000-0000-4000-8000-000000000004', null, '10000000-0000-4000-8000-000000000002', 'UI/UX Design Intern', 'Remote design internship helping craft clean SaaS dashboards, interactive Figma prototypes, wireframes, and WCAG-accessible design system components.', E'Responsibilities:\n- Create mobile and desktop wireframes from product briefs.\n- Maintain Figma auto-layout components, color styles, and spacing tokens.\n- Join weekly critique sessions with lead designers.\n\nQualifications:\n- Student or recent graduate with 2+ Figma UI/UX projects to share.', '100% remote, paid stipend, Figma Pro license, and portfolio publishing support.', 'internship', 'remote', 'fresher', 'Remote', 15000, 22000, 'INR', 'month', array['Figma', 'UI Design', 'UX Research', 'Wireframing', 'Design Systems'], 2, 'approved', 486, 'studio@clearpathdesign.example.com'),
  ('40000000-0000-4000-8000-000000000013', '20000000-0000-4000-8000-000000000006', null, '10000000-0000-4000-8000-000000000004', 'SQL & Power BI Intern', 'Hands-on BI internship in Haldia & hybrid supporting maritime inventory reporting, SQL query authoring, and executive Power BI visual refreshes.', E'Responsibilities:\n- Write SQL joins, CTEs, and aggregation queries for reporting views.\n- Build Power BI DAX measures and drill-through operational pages.\n- Verify report accuracy against source Excel sheets.\n\nQualifications:\n- Comfort with relational SQL fundamentals and basic Power BI visuals.', 'Paid stipend, industrial analytics exposure, mentor check-ins, and certificate.', 'internship', 'hybrid', 'fresher', 'Haldia', 12000, 18000, 'INR', 'month', array['SQL', 'Power BI', 'DAX', 'Excel', 'Data Visualization'], 2, 'approved', 356, 'interns@bayportlogistics.example.com'),
  ('40000000-0000-4000-8000-000000000014', '20000000-0000-4000-8000-000000000003', null, '10000000-0000-4000-8000-000000000001', 'Python Automation Intern', 'Build internal automation scripts, invoice parsing utilities, and scheduled data validation jobs using Python in a supportive engineering team.', E'Responsibilities:\n- Write maintainable Python scripts to automate CSV/PDF checks.\n- Integrate internal webhooks and Slack/email error alerts.\n- Document setup steps and test edge cases.\n\nQualifications:\n- Working knowledge of Python, pandas or requests, and basic Git.', 'Stipend, certificate, real fintech automation projects, and PPO consideration.', 'internship', 'onsite', 'fresher', 'Hyderabad', 18000, 25000, 'INR', 'month', array['Python', 'Automation', 'Pandas', 'APIs', 'Git'], 2, 'approved', 429, 'campus@deccanfinedge.example.com'),
  ('40000000-0000-4000-8000-000000000015', '20000000-0000-4000-8000-000000000010', null, '10000000-0000-4000-8000-000000000005', 'Digital Marketing & SEO Intern', 'Learn B2B SaaS growth by executing keyword research, publishing optimized landing page copy, and tracking weekly organic traffic trends.', E'Responsibilities:\n- Conduct keyword and competitor audits.\n- Coordinate blog drafts, LinkedIn calendars, and email newsletters.\n- Track impressions and clicks inside Google Search Console and GA4.\n\nQualifications:\n- Clear writing skills and strong interest in SaaS marketing analytics.', 'Paid stipend, remote-friendly setup, mentor feedback, and performance letter.', 'internship', 'hybrid', 'entry', 'Delhi NCR', 10000, 16000, 'INR', 'month', array['SEO', 'Content Writing', 'Google Analytics', 'Social Media'], 2, 'approved', 274, 'growth@yamunagrowth.example.com'),
  ('40000000-0000-4000-8000-000000000016', '20000000-0000-4000-8000-000000000009', null, '10000000-0000-4000-8000-000000000003', 'Product Operations Intern', 'Partner with clinic onboarding specialists and product managers in Chennai to collect user feedback, test feature releases, and keep help docs updated.', E'Responsibilities:\n- Log and prioritize customer feature requests.\n- Assist with pre-release QA checklists across web and mobile apps.\n- Update customer onboarding walkthrough guides.\n\nQualifications:\n- Organized, detail-oriented student or fresh graduate from any discipline.', 'Paid monthly stipend, real healthcare SaaS experience, and full-time referral track.', 'internship', 'onsite', 'fresher', 'Chennai', 12000, 17000, 'INR', 'month', array['Product Ops', 'QA Testing', 'Documentation', 'Excel'], 2, 'approved', 190, 'internships@coromandelhealth.example.com'),

  -- 6 DEDICATED REMOTE ROLES
  ('40000000-0000-4000-8000-000000000017', '20000000-0000-4000-8000-000000000001', null, '10000000-0000-4000-8000-000000000010', 'Remote Application Security Engineer', 'Guide secure-by-default engineering practices across distributed product teams via threat modeling, PR security reviews, and PostgreSQL RLS hardening.', E'Responsibilities:\n- Audit API authentication, OAuth flows, and cloud IAM roles.\n- Automate SAST/dependency checks inside GitHub Actions.\n- Partner on incident response runbooks.\n\nQualifications:\n- 3+ years in AppSec, DevSecOps, or backend security engineering.', '100% remote, ₹50,000 home-office allowance, flexible IST hours, and health cover.', 'full_time', 'remote', 'senior', 'Remote', 2000000, 3200000, 'INR', 'year', array['AppSec', 'OWASP', 'PostgreSQL RLS', 'CI/CD', 'IAM'], 1, 'approved', 289, 'security@asteriskcloud.example.com'),
  ('40000000-0000-4000-8000-000000000018', '20000000-0000-4000-8000-000000000005', null, '10000000-0000-4000-8000-000000000005', 'Growth Marketing Specialist (Remote)', 'Own organic SEO strategy, lifecycle email automation, and university acquisition experiments from anywhere in India.', E'Responsibilities:\n- Plan monthly SEO content roadmaps and conversion tests.\n- Analyze lead-to-enrollment funnels in GA4 and spreadsheets.\n- Collaborate with product writers on landing page messaging.\n\nQualifications:\n- 2+ years in B2B, SaaS, or EdTech growth marketing.', 'Fully remote, quarterly Kolkata offsite, generous leave, and course reimbursement.', 'full_time', 'remote', 'mid', 'Remote', 750000, 1250000, 'INR', 'year', array['SEO', 'GA4', 'Email Marketing', 'Copywriting', 'Conversion'], 1, 'approved', 214, 'careers@northstarcivic.example.com'),
  ('40000000-0000-4000-8000-000000000019', '20000000-0000-4000-8000-000000000002', null, '10000000-0000-4000-8000-000000000008', 'Part-Time Customer Success Associate (Remote)', 'Flexible 20–25 hours/week remote role supporting merchant clients over chat and email, documenting FAQs, and coordinating bug reports.', E'Responsibilities:\n- Respond promptly to customer onboarding and billing questions.\n- Maintain clear help-center guides.\n- Escalate reproducible bugs with clear notes to engineering.\n\nQualifications:\n- Strong written English and customer-first mindset.', '100% remote, flexible daytime hours, reliable monthly payout, and full-time option.', 'part_time', 'remote', 'entry', 'Remote', 22000, 32000, 'INR', 'month', array['Customer Success', 'Communication', 'Zendesk', 'Documentation'], 2, 'approved', 301, 'support-jobs@hooghlydigital.example.com'),
  ('40000000-0000-4000-8000-000000000020', '20000000-0000-4000-8000-000000000004', null, '10000000-0000-4000-8000-000000000002', 'Lead Product Designer (Remote)', 'Lead end-to-end UX architecture and visual direction for B2B SaaS clients with a calm, async-first distributed design team.', E'Responsibilities:\n- Own discovery workshops, information architecture, and design QA.\n- Build multi-brand Figma component systems.\n- Present design rationale directly to client executives.\n\nQualifications:\n- 5+ years designing complex web apps and dashboards.', 'Fully remote globally, async 4-day deep work cadence, annual studio retreat.', 'full_time', 'remote', 'lead', 'Remote', 2400000, 3500000, 'INR', 'year', array['Product Design', 'Figma', 'Design Systems', 'UX Strategy'], 1, 'approved', 198, 'design@clearpathdesign.example.com'),
  ('40000000-0000-4000-8000-000000000021', '20000000-0000-4000-8000-000000000008', null, '10000000-0000-4000-8000-000000000007', 'Compliance & Risk Analyst (Remote)', 'Monitor regulatory updates, coordinate KYC audit documentation, and maintain policy controls for our digital advisory suite.', E'Responsibilities:\n- Review vendor and client onboarding compliance files.\n- Prepare quarterly audit evidence packages.\n- Partner with legal and product leads on policy changes.\n\nQualifications:\n- 1–3 years in fintech compliance, audit, or risk operations.', 'Remote flexibility across India, health cover, and exam reimbursement.', 'full_time', 'remote', 'mid', 'Remote', 900000, 1400000, 'INR', 'year', array['Compliance', 'KYC/AML', 'Risk Analysis', 'Documentation'], 1, 'approved', 109, 'risk@westcoastfinserve.example.com'),
  ('40000000-0000-4000-8000-000000000022', '20000000-0000-4000-8000-000000000001', null, '10000000-0000-4000-8000-000000000001', 'DevOps & Cloud Infrastructure Contract Engineer', '6-month remote contract helping migrate multi-region staging environments to Terraform and harden Kubernetes autoscaling policies.', E'Responsibilities:\n- Author modular Terraform templates for AWS and GCP.\n- Improve CI/CD build speed and observability alerting.\n- Document handover runbooks for internal SREs.\n\nQualifications:\n- 3+ years with Terraform, Kubernetes, Docker, and Linux.', 'Remote async work, monthly retainer invoice, and renewal option.', 'contract', 'remote', 'senior', 'Remote', 140000, 210000, 'INR', 'month', array['Terraform', 'Kubernetes', 'AWS', 'Docker', 'CI/CD'], 1, 'approved', 168, 'infra@asteriskcloud.example.com'),

  -- 8 FREELANCE PROJECTS
  ('40000000-0000-4000-8000-000000000023', '20000000-0000-4000-8000-000000000004', null, '10000000-0000-4000-8000-000000000002', 'Freelance Landing Page Designer', 'Beginner-friendly freelance project to design and polish a responsive SaaS product landing page in Figma (desktop + mobile breakpoints) with clean typography and clear CTAs.', E'Deliverables:\n- Wireframe review and 2 visual hero directions.\n- Final high-fidelity desktop (1440px) and mobile (390px) Figma frames.\n- Exported icon/color specs ready for developer handoff.\n\nQualifications:\n- Portfolio showing modern web landing pages and strong layout spacing.', 'Milestone payment (50% kickoff, 50% delivery), remote async timeline, follow-up gigs.', 'freelance', 'remote', 'entry', 'Remote', 25000, 45000, 'INR', 'project', array['Figma', 'Landing Pages', 'UI Design', 'Responsive Design'], 2, 'approved', 465, 'freelance@clearpathdesign.example.com'),
  ('40000000-0000-4000-8000-000000000024', '20000000-0000-4000-8000-000000000005', null, '10000000-0000-4000-8000-000000000004', 'Freelance Dashboard Analyst', 'Scoped 3-week freelance engagement to clean survey and enrollment datasets and deliver an interactive Power BI or Looker Studio executive dashboard.', E'Deliverables:\n- Data cleaning notebook or SQL script.\n- 3-page interactive dashboard covering cohort completion, city breakdown, and drop-offs.\n- Short Loom walkthrough and documentation note.\n\nQualifications:\n- Experience building clear business dashboards in Power BI, Tableau, or Looker Studio.', 'Fixed project fee, fully remote, clear data dictionary provided at kickoff.', 'freelance', 'remote', 'entry', 'Kolkata / Remote', 30000, 55000, 'INR', 'project', array['Power BI', 'SQL', 'Excel', 'Looker Studio', 'Data Cleaning'], 1, 'approved', 389, 'projects@northstarcivic.example.com'),
  ('40000000-0000-4000-8000-000000000025', '20000000-0000-4000-8000-000000000004', null, '10000000-0000-4000-8000-000000000002', 'Freelance Design System Architect', '6-week contract to audit an existing B2B SaaS interface, define semantic typography/color tokens, and deliver 30+ WCAG-compliant Figma components.', E'Deliverables:\n- Component audit matrix.\n- Variable tokens for spacing, radius, and surface contrast.\n- Documented Figma library with variants and interactive states.', 'Two-stage milestone billing, async schedule, potential quarterly retainer.', 'freelance', 'remote', 'senior', 'Remote', 120000, 190000, 'INR', 'project', array['Figma', 'Design Systems', 'WCAG', 'Design Tokens'], 1, 'approved', 192, 'systems@clearpathdesign.example.com'),
  ('40000000-0000-4000-8000-000000000026', '20000000-0000-4000-8000-000000000002', null, '10000000-0000-4000-8000-000000000009', 'Freelance Technical Documentation Writer', 'Author REST API endpoint guides, developer quickstarts, and webhook integration walkthroughs in Markdown for an upcoming platform release.', E'Deliverables:\n- Getting-started guide with verified curl and JavaScript examples.\n- Reference docs for 18 API endpoints.\n- Troubleshooting FAQ page.', 'Hourly billing, optional kickoff meeting in Kolkata, direct engineering review.', 'freelance', 'remote', 'mid', 'Kolkata / Remote', 1200, 2000, 'INR', 'hour', array['Technical Writing', 'OpenAPI', 'Markdown', 'REST APIs'], 1, 'approved', 147, 'docs@hooghlydigital.example.com'),
  ('40000000-0000-4000-8000-000000000027', '20000000-0000-4000-8000-000000000010', null, '10000000-0000-4000-8000-000000000001', 'Freelance React & Tailwind Website Builder', 'Convert an approved 6-page Figma marketing site into a fast, SEO-ready React + TypeScript application with contact form integration.', E'Deliverables:\n- Clean modular React + Tailwind CSS codebase.\n- 90+ mobile performance score and semantic HTML tags.\n- Contact form wired to REST endpoint with validation.', 'Fixed-budget sprint (2–3 weeks), fast invoice clearance on deployment.', 'freelance', 'remote', 'mid', 'Delhi NCR / Remote', 45000, 75000, 'INR', 'project', array['React', 'TypeScript', 'Tailwind CSS', 'SEO'], 1, 'approved', 334, 'web@yamunagrowth.example.com'),
  ('40000000-0000-4000-8000-000000000028', '20000000-0000-4000-8000-000000000003', null, '10000000-0000-4000-8000-000000000004', 'Freelance Python Scraping & ETL Consultant', 'Build a clean, rate-limited Python script to aggregate public tax circular notices and store structured records inside PostgreSQL.', E'Deliverables:\n- Documented Python script with retries and error logging.\n- PostgreSQL schema migration and upsert loader.\n- Cron scheduling instructions.', 'Fixed fee, remote engagement, transparent scope and acceptance tests.', 'freelance', 'remote', 'mid', 'Hyderabad / Remote', 40000, 65000, 'INR', 'project', array['Python', 'PostgreSQL', 'ETL', 'APIs'], 1, 'approved', 251, 'eng-contract@deccanfinedge.example.com'),
  ('40000000-0000-4000-8000-000000000029', '20000000-0000-4000-8000-000000000008', null, '10000000-0000-4000-8000-000000000009', 'Freelance Personal Finance Content Strategist', 'Write 8 well-researched educational guides covering mutual funds, tax planning, and SIP calculators for first-time Indian investors.', E'Deliverables:\n- 8 long-form articles (1,200–1,500 words each) in plain language.\n- Verified factual citations and concise SEO meta descriptions.\n- One round of editorial revisions per article.', 'Per-project payout, flexible deadlines, ongoing monthly column opportunity.', 'freelance', 'remote', 'mid', 'Mumbai / Remote', 32000, 52000, 'INR', 'project', array['Finance Writing', 'SEO', 'Research', 'Editing'], 2, 'approved', 162, 'editorial@westcoastfinserve.example.com'),
  ('40000000-0000-4000-8000-000000000030', '20000000-0000-4000-8000-000000000009', null, '10000000-0000-4000-8000-000000000008', 'Freelance QA Tester (Web & Mobile Clinics App)', 'Execute structured regression test scripts across Android, iOS, and desktop web booking flows prior to our quarterly hospital software release.', E'Deliverables:\n- Completed test-case spreadsheet with pass/fail evidence.\n- Reproducible bug tickets with screenshots/video recordings.\n- Retest confirmation on critical fixes.', 'Hourly contract rate, remote work with flexible evening or weekend slots.', 'freelance', 'remote', 'entry', 'Chennai / Remote', 600, 1100, 'INR', 'hour', array['Manual QA', 'Test Cases', 'Bug Reporting', 'Web & Mobile Testing'], 2, 'approved', 288, 'qa-freelance@coromandelhealth.example.com')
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
  apply_email = excluded.apply_email,
  status = 'approved';

-- 7. Immediately reload PostgREST schema cache
notify pgrst, 'reload schema';
