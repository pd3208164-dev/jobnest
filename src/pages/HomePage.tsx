import React, { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Search, MapPin, ArrowRight, Briefcase, Laptop, GraduationCap, Compass } from 'lucide-react';
import { supabase, isSchemaMissingError, formatSupabaseError } from '../lib/supabase';
import type { SupabaseErrorInfo } from '../lib/supabase';
import type { Job, JobCategory } from '../types/database';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../components/Toast';
import { JobCard } from '../components/JobCard';
import { JobCardSkeleton } from '../components/LoadingSkeleton';
import { SampleDataBanner } from '../components/SampleDataBanner';
import {
  FALLBACK_CATEGORIES,
  FALLBACK_COMPANIES,
  FALLBACK_JOBS,
} from '../data/fallbackListings';

const HERO_IMG = '/src/assets/images/hero_workspace_1797674323988.jpg';
const ENG_IMG = '/src/assets/images/company_engineering_1797674324955.jpg';
const REMOTE_IMG = '/src/assets/images/remote_work_1797674325741.jpg';

interface PlatformCounts {
  activeJobs: number;
  companies: number;
  internships: number;
  remoteRoles: number;
}

export function HomePage() {
  const navigate = useNavigate();
  const { user, setSchemaMissing } = useAuth();
  const { showToast } = useToast();

  const [query, setQuery] = useState('');
  const [location, setLocation] = useState('');
  const [jobs, setJobs] = useState<Job[]>([]);
  const [categories, setCategories] = useState<JobCategory[]>([]);
  const [savedIds, setSavedIds] = useState<Set<string>>(new Set());
  const [counts, setCounts] = useState<PlatformCounts>({
    activeJobs: 0,
    companies: 0,
    internships: 0,
    remoteRoles: 0,
  });
  const [loading, setLoading] = useState(true);
  const [fallbackReason, setFallbackReason] = useState<'empty' | 'error' | null>(null);
  const [dbError, setDbError] = useState<SupabaseErrorInfo | null>(null);
  const [savingId, setSavingId] = useState<string | null>(null);

  const loadHomeData = useCallback(async () => {
    setLoading(true);
    setDbError(null);
    setFallbackReason(null);
    const [
      jobsRes,
      catsRes,
      activeJobsCount,
      companiesCount,
      internshipsCount,
      remoteCount,
    ] = await Promise.all([
      supabase
        .from('jobs')
        .select('*, company:companies(*), category:job_categories(*)')
        .eq('status', 'approved')
        .order('created_at', { ascending: false })
        .limit(6),
      supabase
        .from('job_categories')
        .select('*')
        .eq('is_active', true)
        .order('name')
        .limit(8),
      supabase
        .from('jobs')
        .select('id', { count: 'exact', head: true })
        .eq('status', 'approved'),
      supabase
        .from('companies')
        .select('id', { count: 'exact', head: true })
        .eq('is_active', true),
      supabase
        .from('jobs')
        .select('id', { count: 'exact', head: true })
        .eq('status', 'approved')
        .eq('job_type', 'internship'),
      supabase
        .from('jobs')
        .select('id', { count: 'exact', head: true })
        .eq('status', 'approved')
        .eq('work_mode', 'remote'),
    ]);

    const liveJobs = (!jobsRes.error && (jobsRes.data as Job[])) || [];
    const liveCats = (!catsRes.error && (catsRes.data as JobCategory[])) || [];

    if (jobsRes.error) {
      const errInfo = formatSupabaseError(jobsRes.error);
      console.error('[JobNest] Supabase HomePage jobs query failed:', jobsRes.error);
      setDbError(errInfo);
      setSchemaMissing(isSchemaMissingError(jobsRes.error));
      setFallbackReason('error');
      setJobs(FALLBACK_JOBS.slice(0, 6));
      setCategories(liveCats.length > 0 ? liveCats : FALLBACK_CATEGORIES.slice(0, 8));
      setCounts({
        activeJobs: FALLBACK_JOBS.length,
        companies: FALLBACK_COMPANIES.length,
        internships: FALLBACK_JOBS.filter((j) => j.job_type === 'internship').length,
        remoteRoles: FALLBACK_JOBS.filter((j) => j.work_mode === 'remote').length,
      });
    } else if (liveJobs.length === 0) {
      console.warn('[JobNest] Supabase returned 0 approved jobs on HomePage; displaying sample catalog.');
      setSchemaMissing(false);
      setFallbackReason('empty');
      setJobs(FALLBACK_JOBS.slice(0, 6));
      setCategories(liveCats.length > 0 ? liveCats : FALLBACK_CATEGORIES.slice(0, 8));
      setCounts({
        activeJobs: FALLBACK_JOBS.length,
        companies: (companiesCount.count ?? 0) > 0 ? (companiesCount.count ?? 0) : FALLBACK_COMPANIES.length,
        internships: FALLBACK_JOBS.filter((j) => j.job_type === 'internship').length,
        remoteRoles: FALLBACK_JOBS.filter((j) => j.work_mode === 'remote').length,
      });
    } else {
      setSchemaMissing(false);
      setFallbackReason(null);
      setJobs(liveJobs);
      setCategories(liveCats.length > 0 ? liveCats : FALLBACK_CATEGORIES.slice(0, 8));
      setCounts({
        activeJobs: activeJobsCount.count ?? liveJobs.length,
        companies: companiesCount.count ?? 0,
        internships: internshipsCount.count ?? 0,
        remoteRoles: remoteCount.count ?? 0,
      });
    }

    if (user?.id && !jobsRes.error) {
      const savedRes = await supabase
        .from('saved_jobs')
        .select('job_id')
        .eq('user_id', user.id);
      if (!savedRes.error) {
        setSavedIds(new Set((savedRes.data || []).map((r) => r.job_id)));
      }
    } else {
      setSavedIds(new Set());
    }

    setLoading(false);
  }, [user?.id, setSchemaMissing]);

  useEffect(() => {
    loadHomeData();
  }, [loadHomeData]);

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const params = new URLSearchParams();
    if (query.trim()) params.set('q', query.trim());
    if (location.trim()) params.set('location', location.trim());
    navigate(`/jobs${params.toString() ? `?${params.toString()}` : ''}`);
  };

  const handleToggleSave = async (jobId: string) => {
    if (fallbackReason) {
      const nextSaved = !savedIds.has(jobId);
      setSavedIds((prev) => {
        const next = new Set(prev);
        if (nextSaved) next.add(jobId);
        else next.delete(jobId);
        return next;
      });
      showToast(
        nextSaved
          ? 'Bookmarked in preview. Run the 30-listing SQL to persist saves.'
          : 'Removed bookmark from preview.',
        'info'
      );
      return;
    }
    if (!user) {
      showToast('Please sign in to save opportunities.', 'info');
      navigate('/login');
      return;
    }
    setSavingId(jobId);
    const alreadySaved = savedIds.has(jobId);
    if (alreadySaved) {
      const { error } = await supabase
        .from('saved_jobs')
        .delete()
        .eq('user_id', user.id)
        .eq('job_id', jobId);
      if (error) {
        showToast(error.message, 'error');
      } else {
        setSavedIds((prev) => {
          const next = new Set(prev);
          next.delete(jobId);
          return next;
        });
        showToast('Removed from saved jobs.', 'info');
      }
    } else {
      const { error } = await supabase
        .from('saved_jobs')
        .insert({ user_id: user.id, job_id: jobId });
      if (error) {
        showToast(error.message, 'error');
      } else {
        setSavedIds((prev) => new Set(prev).add(jobId));
        showToast('Saved to your dashboard.', 'success');
      }
    }
    setSavingId(null);
  };

  return (
    <div>
      {/* Hero Section */}
      <section className="bg-white border-b border-[#E2E8F0]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14 lg:py-20">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-stretch">
            <div className="lg:col-span-7 flex flex-col justify-center">
              <p className="text-sm font-medium text-[#0D9488] tracking-wide">
                Jobs, internships, and freelance work
              </p>
              <h1
                className="mt-3 text-[clamp(2.25rem,4vw,3.5rem)] font-bold tracking-tight text-[#0F1E36] leading-[1.1]"
                style={{ textWrap: 'balance' }}
              >
                Your next opportunity starts here.
              </h1>
              <p className="mt-5 text-base sm:text-lg text-[#475569] leading-relaxed max-w-xl">
                Connect directly with hiring teams across full-time roles,
                internships, remote positions, and project-based freelance work
                on one transparent platform.
              </p>

              <form
                onSubmit={handleSearch}
                className="mt-8 bg-[#F8FAFC] border border-[#CBD5E1] rounded-lg p-2 flex flex-col sm:flex-row gap-2 max-w-2xl"
              >
                <div className="flex-1 flex items-center gap-2.5 px-3 py-2 bg-white rounded-md border border-[#E2E8F0]">
                  <Search className="w-4 h-4 text-[#64748B] shrink-0" />
                  <input
                    type="text"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder="Role, skill, or keyword"
                    aria-label="Search role, skill, or keyword"
                    className="w-full text-sm text-[#0F172A] placeholder:text-[#94A3B8] focus:outline-none bg-transparent"
                  />
                </div>
                <div className="sm:w-48 flex items-center gap-2.5 px-3 py-2 bg-white rounded-md border border-[#E2E8F0]">
                  <MapPin className="w-4 h-4 text-[#64748B] shrink-0" />
                  <input
                    type="text"
                    value={location}
                    onChange={(e) => setLocation(e.target.value)}
                    placeholder="City or remote"
                    aria-label="Filter by location"
                    className="w-full text-sm text-[#0F172A] placeholder:text-[#94A3B8] focus:outline-none bg-transparent"
                  />
                </div>
                <button
                  type="submit"
                  className="px-6 py-2.5 text-sm font-medium text-white bg-[#1D4ED8] hover:bg-[#1E40AF] rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Search jobs
                </button>
              </form>

              <div className="mt-5 flex flex-wrap items-center gap-x-3 gap-y-2 text-xs text-[#64748B]">
                <span>Explore quickly:</span>
                <Link to="/internships" className="text-[#334155] hover:text-[#1D4ED8] underline underline-offset-4">
                  Internships
                </Link>
                <span aria-hidden="true">·</span>
                <Link to="/remote" className="text-[#334155] hover:text-[#1D4ED8] underline underline-offset-4">
                  Remote roles
                </Link>
                <span aria-hidden="true">·</span>
                <Link to="/freelance" className="text-[#334155] hover:text-[#1D4ED8] underline underline-offset-4">
                  Freelance projects
                </Link>
                <span aria-hidden="true">·</span>
                <Link to="/jobs?type=fresher" className="text-[#334155] hover:text-[#1D4ED8] underline underline-offset-4">
                  Fresher openings
                </Link>
              </div>
            </div>

            <div className="lg:col-span-5">
              <div className="relative w-full h-72 sm:h-96 lg:h-full min-h-[320px] rounded-xl overflow-hidden bg-[#0F1E36] border border-[#E2E8F0]">
                <img
                  src={HERO_IMG}
                  alt="Professionals collaborating at a bright modern workspace"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              </div>
            </div>
          </div>

          {/* Live Metrics Row */}
          <div className="mt-12 pt-8 border-t border-[#E2E8F0] grid grid-cols-2 lg:grid-cols-4 gap-6">
            <div>
              <p className="text-2xl sm:text-3xl font-bold text-[#0F1E36] tabular-nums">
                {counts.activeJobs}
              </p>
              <p className="mt-1 text-sm text-[#64748B]">Published listings</p>
            </div>
            <div>
              <p className="text-2xl sm:text-3xl font-bold text-[#0F1E36] tabular-nums">
                {counts.companies}
              </p>
              <p className="mt-1 text-sm text-[#64748B]">Hiring companies</p>
            </div>
            <div>
              <p className="text-2xl sm:text-3xl font-bold text-[#0F1E36] tabular-nums">
                {counts.internships}
              </p>
              <p className="mt-1 text-sm text-[#64748B]">Open internships</p>
            </div>
            <div>
              <p className="text-2xl sm:text-3xl font-bold text-[#0F1E36] tabular-nums">
                {counts.remoteRoles}
              </p>
              <p className="mt-1 text-sm text-[#64748B]">Remote opportunities</p>
            </div>
          </div>
        </div>
      </section>

      {/* Latest Opportunities */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-8">
          <div>
            <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#0F1E36]">
              Latest opportunities
            </h2>
            <p className="mt-1.5 text-sm text-[#475569]">
              Recently approved roles posted directly by employers on JobNest.
            </p>
          </div>
          <Link
            to="/jobs"
            className="inline-flex items-center gap-1.5 text-sm font-medium text-[#1D4ED8] hover:text-[#1E40AF] whitespace-nowrap shrink-0"
          >
            Browse all openings
            <ArrowRight className="w-4 h-4" />
          </Link>
        </div>

        {fallbackReason && (
          <div className="mb-6">
            <SampleDataBanner
              reason={fallbackReason}
              error={dbError}
              onRetry={loadHomeData}
            />
          </div>
        )}

        {loading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {Array.from({ length: 6 }).map((_, i) => (
              <JobCardSkeleton key={i} />
            ))}
          </div>
        ) : jobs.length === 0 ? (
          <div className="bg-white border border-[#E2E8F0] rounded-lg p-12 text-center">
            <div className="w-12 h-12 rounded-lg bg-[#EFF6FF] text-[#1D4ED8] flex items-center justify-center mx-auto">
              <Briefcase className="w-6 h-6" />
            </div>
            <h3 className="mt-4 text-lg font-semibold text-[#0F1E36]">
              No published roles yet
            </h3>
            <p className="mt-2 text-sm text-[#475569] max-w-md mx-auto">
              Live listings appear here as soon as recruiters publish them and
              an admin approves them. Create a recruiter account to post your
              first role.
            </p>
            <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
              <Link
                to="/register?role=recruiter"
                className="px-5 py-2.5 text-sm font-medium text-white bg-[#1D4ED8] hover:bg-[#1E40AF] rounded-lg transition-colors"
              >
                Post a job
              </Link>
              <Link
                to="/companies"
                className="px-5 py-2.5 text-sm font-medium text-[#0F1E36] bg-[#F1F5F9] hover:bg-[#E2E8F0] rounded-lg transition-colors"
              >
                View companies
              </Link>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {jobs.map((job) => (
              <JobCard
                key={job.id}
                job={job}
                isSaved={savedIds.has(job.id)}
                onToggleSave={handleToggleSave}
                saving={savingId === job.id}
              />
            ))}
          </div>
        )}
      </section>

      {/* Opportunity Tracks (Asymmetric Editorial Grid) */}
      <section className="bg-white border-y border-[#E2E8F0]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16">
          <div className="max-w-2xl mb-10">
            <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#0F1E36]">
              Explore by work format
            </h2>
            <p className="mt-2 text-sm text-[#475569]">
              Filter straight to the type of engagement that fits your stage and
              schedule.
            </p>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <Link
              to="/jobs?type=full_time"
              className="group lg:col-span-7 relative rounded-xl overflow-hidden border border-[#E2E8F0] min-h-[280px] flex flex-col justify-end"
            >
              <img
                src={ENG_IMG}
                alt="Modern technology office for full-time teams"
                referrerPolicy="no-referrer"
                className="absolute inset-0 w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.02]"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-[#0B1628]/90 via-[#0B1628]/45 to-transparent" />
              <div className="relative p-7 text-white">
                <p className="text-xs font-medium text-[#5EEAD4]">Track 01</p>
                <h3 className="mt-1 text-2xl font-bold">Full-time and fresher roles</h3>
                <p className="mt-2 text-sm text-[#E2E8F0] max-w-md">
                  Long-term engineering, product, design, operations, and
                  early-career graduate positions.
                </p>
              </div>
            </Link>

            <Link
              to="/remote"
              className="group lg:col-span-5 relative rounded-xl overflow-hidden border border-[#E2E8F0] min-h-[280px] flex flex-col justify-end"
            >
              <img
                src={REMOTE_IMG}
                alt="Quiet home office setup for remote work"
                referrerPolicy="no-referrer"
                className="absolute inset-0 w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.02]"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-[#0B1628]/90 via-[#0B1628]/45 to-transparent" />
              <div className="relative p-7 text-white">
                <p className="text-xs font-medium text-[#5EEAD4]">Track 02</p>
                <h3 className="mt-1 text-2xl font-bold">Remote-first teams</h3>
                <p className="mt-2 text-sm text-[#E2E8F0]">
                  Distributed positions built around asynchronous execution and
                  flexible geography.
                </p>
              </div>
            </Link>

            <Link
              to="/internships"
              className="lg:col-span-6 bg-[#F8FAFC] hover:bg-[#F1F5F9] border border-[#E2E8F0] rounded-xl p-7 transition-colors flex flex-col justify-between"
            >
              <div>
                <GraduationCap className="w-6 h-6 text-[#0D9488]" />
                <h3 className="mt-4 text-xl font-bold text-[#0F1E36]">
                  Internships & campus cohorts
                </h3>
                <p className="mt-2 text-sm text-[#475569] leading-relaxed">
                  Structured paid internships for students and recent graduates
                  seeking hands-on mentorship and portfolio experience.
                </p>
              </div>
              <span className="mt-6 inline-flex items-center gap-1.5 text-sm font-medium text-[#1D4ED8]">
                Browse internships <ArrowRight className="w-4 h-4" />
              </span>
            </Link>

            <Link
              to="/freelance"
              className="lg:col-span-6 bg-[#F8FAFC] hover:bg-[#F1F5F9] border border-[#E2E8F0] rounded-xl p-7 transition-colors flex flex-col justify-between"
            >
              <div>
                <Laptop className="w-6 h-6 text-[#1D4ED8]" />
                <h3 className="mt-4 text-xl font-bold text-[#0F1E36]">
                  Freelance & contract engagements
                </h3>
                <p className="mt-2 text-sm text-[#475569] leading-relaxed">
                  Scoped project briefs, hourly consulting, and short-term
                  specialist contracts with transparent budgets.
                </p>
              </div>
              <span className="mt-6 inline-flex items-center gap-1.5 text-sm font-medium text-[#1D4ED8]">
                Explore freelance work <ArrowRight className="w-4 h-4" />
              </span>
            </Link>
          </div>
        </div>
      </section>

      {/* Categories Directory */}
      {categories.length > 0 && (
        <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16">
          <div className="flex items-end justify-between gap-4 mb-8">
            <div>
              <h2 className="text-2xl font-bold tracking-tight text-[#0F1E36]">
                Browse by discipline
              </h2>
              <p className="mt-1 text-sm text-[#475569]">
                Departments curated directly in the JobNest catalog.
              </p>
            </div>
            <Link
              to="/jobs"
              className="text-sm font-medium text-[#1D4ED8] hover:text-[#1E40AF] whitespace-nowrap shrink-0"
            >
              All categories
            </Link>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 border-t border-l border-[#E2E8F0] bg-white rounded-lg overflow-hidden">
            {categories.map((cat) => (
              <Link
                key={cat.id}
                to={`/jobs?category=${cat.id}`}
                className="p-5 border-r border-b border-[#E2E8F0] hover:bg-[#F8FAFC] transition-colors group"
              >
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-sm font-semibold text-[#0F1E36] group-hover:text-[#1D4ED8] transition-colors">
                    {cat.name}
                  </h3>
                  <Compass className="w-4 h-4 text-[#94A3B8] group-hover:text-[#1D4ED8] transition-colors shrink-0" />
                </div>
                {cat.description && (
                  <p className="mt-2 text-xs text-[#64748B] line-clamp-2 leading-relaxed">
                    {cat.description}
                  </p>
                )}
              </Link>
            ))}
          </div>
        </section>
      )}

      {/* Dual CTA Band */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pb-20 pt-4">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="bg-[#0F1E36] text-white rounded-xl p-8 sm:p-10 flex flex-col justify-between">
            <div>
              <p className="text-xs font-medium text-[#5EEAD4]">For candidates</p>
              <h2 className="mt-2 text-2xl font-bold">
                Build your profile once, apply in seconds.
              </h2>
              <p className="mt-3 text-sm text-[#CBD5E1] leading-relaxed">
                Upload your resume securely, save shortlisted listings, and
                track every application stage inside your personal dashboard.
              </p>
            </div>
            <div className="mt-8">
              <Link
                to="/register?role=job_seeker"
                className="inline-flex items-center justify-center px-5 py-2.5 text-sm font-medium text-[#0F1E36] bg-white hover:bg-[#F1F5F9] rounded-lg transition-colors"
              >
                Create candidate account
              </Link>
            </div>
          </div>

          <div className="bg-white border border-[#E2E8F0] rounded-xl p-8 sm:p-10 flex flex-col justify-between">
            <div>
              <p className="text-xs font-medium text-[#1D4ED8]">For recruiters</p>
              <h2 className="mt-2 text-2xl font-bold text-[#0F1E36]">
                Hire faster with organized applicant pipelines.
              </h2>
              <p className="mt-3 text-sm text-[#475569] leading-relaxed">
                Set up your company page, publish vetted listings, review
                resumes with protected storage links, and shortlist candidates
                with ease.
              </p>
            </div>
            <div className="mt-8">
              <Link
                to="/register?role=recruiter"
                className="inline-flex items-center justify-center px-5 py-2.5 text-sm font-medium text-white bg-[#1D4ED8] hover:bg-[#1E40AF] rounded-lg transition-colors"
              >
                Start hiring today
              </Link>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
