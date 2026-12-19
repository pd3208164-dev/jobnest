import React, { useEffect, useState, useCallback } from 'react';
import { useSearchParams, useNavigate } from 'react-router-dom';
import { Search, MapPin, SlidersHorizontal, X, Briefcase } from 'lucide-react';
import { supabase, isSchemaMissingError, formatSupabaseError } from '../lib/supabase';
import type { SupabaseErrorInfo } from '../lib/supabase';
import type {
  Job,
  JobCategory,
  JobType,
  WorkMode,
  ExperienceLevel,
} from '../types/database';
import {
  JOB_TYPE_LABELS,
  WORK_MODE_LABELS,
  EXPERIENCE_LABELS,
} from '../types/database';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../components/Toast';
import { JobCard } from '../components/JobCard';
import { JobCardSkeleton } from '../components/LoadingSkeleton';
import { SampleDataBanner } from '../components/SampleDataBanner';
import { FALLBACK_CATEGORIES, FALLBACK_JOBS } from '../data/fallbackListings';

interface JobsPageProps {
  presetType?: JobType;
  presetWorkMode?: WorkMode;
  title?: string;
  subtitle?: string;
}

export function JobsPage({
  presetType,
  presetWorkMode,
  title = 'Explore opportunities',
  subtitle = 'Search across approved full-time roles, internships, remote jobs, and freelance projects.',
}: JobsPageProps) {
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();
  const { user, setSchemaMissing } = useAuth();
  const { showToast } = useToast();

  const [keyword, setKeyword] = useState(searchParams.get('q') || '');
  const [locationFilter, setLocationFilter] = useState(searchParams.get('location') || '');
  const [jobType, setJobType] = useState<string>(
    presetType || searchParams.get('type') || ''
  );
  const [workMode, setWorkMode] = useState<string>(
    presetWorkMode || searchParams.get('mode') || ''
  );
  const [categoryId, setCategoryId] = useState<string>(
    searchParams.get('category') || ''
  );
  const [experience, setExperience] = useState<string>(
    searchParams.get('exp') || ''
  );
  const [sortBy, setSortBy] = useState<'newest' | 'salary' | 'views'>('newest');

  const [jobs, setJobs] = useState<Job[]>([]);
  const [categories, setCategories] = useState<JobCategory[]>([]);
  const [savedIds, setSavedIds] = useState<Set<string>>(new Set());
  const [loading, setLoading] = useState(true);
  const [fallbackReason, setFallbackReason] = useState<'empty' | 'error' | null>(null);
  const [dbError, setDbError] = useState<SupabaseErrorInfo | null>(null);
  const [savingId, setSavingId] = useState<string | null>(null);
  const [filtersOpen, setFiltersOpen] = useState(false);

  // Sync when switching preset routes (/internships, /remote, /freelance, /jobs)
  useEffect(() => {
    setJobType(presetType || searchParams.get('type') || '');
    setWorkMode(presetWorkMode || searchParams.get('mode') || '');
    setCategoryId(searchParams.get('category') || '');
    setKeyword(searchParams.get('q') || '');
    setLocationFilter(searchParams.get('location') || '');
  }, [presetType, presetWorkMode, searchParams]);

  useEffect(() => {
    supabase
      .from('job_categories')
      .select('*')
      .eq('is_active', true)
      .order('name')
      .then(({ data, error }) => {
        if (!error && data && data.length > 0) {
          setCategories(data as JobCategory[]);
        } else {
          setCategories(FALLBACK_CATEGORIES);
        }
      });
  }, []);

  const applyClientFilters = useCallback(
    (source: Job[]) => {
      let list = [...source];
      if (jobType) list = list.filter((j) => j.job_type === jobType);
      if (workMode) list = list.filter((j) => j.work_mode === workMode);
      if (categoryId) list = list.filter((j) => j.category_id === categoryId);
      if (experience) list = list.filter((j) => j.experience_level === experience);

      const q = keyword.trim().toLowerCase();
      const loc = locationFilter.trim().toLowerCase();
      if (q) {
        list = list.filter(
          (j) =>
            j.title.toLowerCase().includes(q) ||
            j.description.toLowerCase().includes(q) ||
            (j.company?.name || '').toLowerCase().includes(q) ||
            (j.skills_required || []).some((s) => s.toLowerCase().includes(q))
        );
      }
      if (loc) {
        list = list.filter(
          (j) =>
            j.location.toLowerCase().includes(loc) ||
            (loc === 'remote' && j.work_mode === 'remote')
        );
      }

      if (sortBy === 'newest') {
        list.sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
      } else if (sortBy === 'salary') {
        list.sort((a, b) => (b.salary_max ?? 0) - (a.salary_max ?? 0));
      } else {
        list.sort((a, b) => (b.views_count ?? 0) - (a.views_count ?? 0));
      }
      return list;
    },
    [jobType, workMode, categoryId, experience, keyword, locationFilter, sortBy]
  );

  const fetchJobs = useCallback(async () => {
    setLoading(true);
    setDbError(null);
    setFallbackReason(null);

    let req = supabase
      .from('jobs')
      .select('*, company:companies(*), category:job_categories(*)')
      .eq('status', 'approved');

    if (jobType) req = req.eq('job_type', jobType);
    if (workMode) req = req.eq('work_mode', workMode);
    if (categoryId) req = req.eq('category_id', categoryId);
    if (experience) req = req.eq('experience_level', experience);

    if (sortBy === 'newest') {
      req = req.order('created_at', { ascending: false });
    } else if (sortBy === 'salary') {
      req = req.order('salary_max', { ascending: false, nullsFirst: false });
    } else {
      req = req.order('views_count', { ascending: false });
    }

    const { data, error } = await req.limit(100);

    if (error) {
      const errInfo = formatSupabaseError(error);
      console.error('[JobNest] Supabase JobsPage query failed:', error);
      setDbError(errInfo);
      setSchemaMissing(isSchemaMissingError(error));
      setFallbackReason('error');
      setJobs(applyClientFilters(FALLBACK_JOBS));
    } else {
      setSchemaMissing(false);
      const liveRows = (data as Job[]) || [];
      if (liveRows.length === 0) {
        // Also verify whether the entire DB has 0 approved rows so we fall back seamlessly
        const filteredFallback = applyClientFilters(FALLBACK_JOBS);
        if (filteredFallback.length > 0 || !hasActiveFiltersRef.current) {
          console.warn('[JobNest] Supabase returned 0 approved rows; showing built-in sample listings.');
          setFallbackReason('empty');
          setJobs(filteredFallback);
        } else {
          setJobs([]);
        }
      } else {
        setJobs(applyClientFilters(liveRows));
      }
    }

    if (user?.id && !error) {
      const savedRes = await supabase
        .from('saved_jobs')
        .select('job_id')
        .eq('user_id', user.id);
      if (!savedRes.error) {
        setSavedIds(new Set((savedRes.data || []).map((r) => r.job_id)));
      }
    }

    setLoading(false);
  }, [jobType, workMode, categoryId, experience, sortBy, applyClientFilters, user?.id, setSchemaMissing]);

  useEffect(() => {
    const timer = window.setTimeout(fetchJobs, 180);
    return () => window.clearTimeout(timer);
  }, [fetchJobs]);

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
      showToast('Please sign in to save jobs.', 'info');
      navigate('/login');
      return;
    }
    setSavingId(jobId);
    if (savedIds.has(jobId)) {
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

  const resetFilters = () => {
    setKeyword('');
    setLocationFilter('');
    if (!presetType) setJobType('');
    if (!presetWorkMode) setWorkMode('');
    setCategoryId('');
    setExperience('');
    setSortBy('newest');
    setSearchParams({});
  };

  const hasActiveFilters = Boolean(
    keyword ||
      locationFilter ||
      categoryId ||
      experience ||
      (!presetType && jobType) ||
      (!presetWorkMode && workMode)
  );
  const hasActiveFiltersRef = React.useRef(hasActiveFilters);
  hasActiveFiltersRef.current = hasActiveFilters;

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
      <div className="max-w-3xl">
        <h1 className="text-3xl font-bold tracking-tight text-[#0F1E36]">
          {title}
        </h1>
        <p className="mt-2 text-sm sm:text-base text-[#475569]">{subtitle}</p>
      </div>

      {/* Search & Controls Bar */}
      <div className="mt-8 bg-white border border-[#E2E8F0] rounded-lg p-4">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
          <div className="md:col-span-5 flex items-center gap-2.5 px-3 py-2 bg-[#F8FAFC] border border-[#E2E8F0] rounded-md">
            <Search className="w-4 h-4 text-[#64748B] shrink-0" />
            <input
              type="text"
              value={keyword}
              onChange={(e) => setKeyword(e.target.value)}
              placeholder="Title, skill, or company name"
              className="w-full text-sm bg-transparent focus:outline-none text-[#0F172A] placeholder:text-[#94A3B8]"
            />
          </div>
          <div className="md:col-span-3 flex items-center gap-2.5 px-3 py-2 bg-[#F8FAFC] border border-[#E2E8F0] rounded-md">
            <MapPin className="w-4 h-4 text-[#64748B] shrink-0" />
            <input
              type="text"
              value={locationFilter}
              onChange={(e) => setLocationFilter(e.target.value)}
              placeholder="Location"
              className="w-full text-sm bg-transparent focus:outline-none text-[#0F172A] placeholder:text-[#94A3B8]"
            />
          </div>
          <div className="md:col-span-2">
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as 'newest' | 'salary' | 'views')}
              aria-label="Sort opportunities"
              className="w-full h-full px-3 py-2 text-sm bg-[#F8FAFC] border border-[#E2E8F0] rounded-md text-[#0F172A] focus:outline-none"
            >
              <option value="newest">Newest first</option>
              <option value="salary">Highest pay</option>
              <option value="views">Most viewed</option>
            </select>
          </div>
          <div className="md:col-span-2">
            <button
              type="button"
              onClick={() => setFiltersOpen((o) => !o)}
              className="w-full h-full inline-flex items-center justify-center gap-2 px-3 py-2 text-sm font-medium text-[#0F1E36] bg-[#F1F5F9] hover:bg-[#E2E8F0] rounded-md transition-colors cursor-pointer"
            >
              <SlidersHorizontal className="w-4 h-4" />
              Filters
            </button>
          </div>
        </div>

        {(filtersOpen || (!presetType && !presetWorkMode)) && (
          <div className="mt-4 pt-4 border-t border-[#F1F5F9] grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {!presetType && (
              <div>
                <label className="block text-xs font-medium text-[#475569] mb-1">
                  Opportunity type
                </label>
                <select
                  value={jobType}
                  onChange={(e) => setJobType(e.target.value)}
                  className="w-full px-3 py-2 text-sm bg-white border border-[#E2E8F0] rounded-md focus:outline-none focus:border-[#1D4ED8]"
                >
                  <option value="">All types</option>
                  {(Object.keys(JOB_TYPE_LABELS) as JobType[]).map((t) => (
                    <option key={t} value={t}>
                      {JOB_TYPE_LABELS[t]}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {!presetWorkMode && (
              <div>
                <label className="block text-xs font-medium text-[#475569] mb-1">
                  Work mode
                </label>
                <select
                  value={workMode}
                  onChange={(e) => setWorkMode(e.target.value)}
                  className="w-full px-3 py-2 text-sm bg-white border border-[#E2E8F0] rounded-md focus:outline-none focus:border-[#1D4ED8]"
                >
                  <option value="">Any mode</option>
                  {(Object.keys(WORK_MODE_LABELS) as WorkMode[]).map((m) => (
                    <option key={m} value={m}>
                      {WORK_MODE_LABELS[m]}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div>
              <label className="block text-xs font-medium text-[#475569] mb-1">
                Category
              </label>
              <select
                value={categoryId}
                onChange={(e) => setCategoryId(e.target.value)}
                className="w-full px-3 py-2 text-sm bg-white border border-[#E2E8F0] rounded-md focus:outline-none focus:border-[#1D4ED8]"
              >
                <option value="">All categories</option>
                {categories.map((cat) => (
                  <option key={cat.id} value={cat.id}>
                    {cat.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#475569] mb-1">
                Experience
              </label>
              <select
                value={experience}
                onChange={(e) => setExperience(e.target.value)}
                className="w-full px-3 py-2 text-sm bg-white border border-[#E2E8F0] rounded-md focus:outline-none focus:border-[#1D4ED8]"
              >
                <option value="">Any level</option>
                {(Object.keys(EXPERIENCE_LABELS) as ExperienceLevel[]).map((lvl) => (
                  <option key={lvl} value={lvl}>
                    {EXPERIENCE_LABELS[lvl]}
                  </option>
                ))}
              </select>
            </div>
          </div>
        )}
      </div>

      {fallbackReason && (
        <SampleDataBanner
          reason={fallbackReason}
          error={dbError}
          onRetry={fetchJobs}
        />
      )}

      {/* Results Header */}
      <div className="mt-6 mb-5 flex items-center justify-between gap-4">
        <p className="text-sm text-[#475569] tabular-nums">
          {loading
            ? 'Loading opportunities…'
            : `${jobs.length} ${jobs.length === 1 ? 'listing' : 'listings'} found`}
        </p>
        {hasActiveFilters && (
          <button
            type="button"
            onClick={resetFilters}
            className="inline-flex items-center gap-1 text-sm text-[#1D4ED8] hover:text-[#1E40AF] cursor-pointer"
          >
            <X className="w-4 h-4" />
            Clear filters
          </button>
        )}
      </div>

      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {Array.from({ length: 6 }).map((_, i) => (
            <JobCardSkeleton key={i} />
          ))}
        </div>
      ) : jobs.length === 0 ? (
        <div className="bg-white border border-[#E2E8F0] rounded-lg p-12 text-center">
          <Briefcase className="w-8 h-8 text-[#94A3B8] mx-auto" />
          <h2 className="mt-4 text-lg font-semibold text-[#0F1E36]">
            No matching opportunities
          </h2>
          <p className="mt-2 text-sm text-[#475569] max-w-md mx-auto">
            {hasActiveFilters
              ? 'Try broadening your keywords or removing one of the active filters.'
              : 'There are currently no approved listings in this section. Check back soon or post an opportunity as a recruiter.'}
          </p>
          {hasActiveFilters && (
            <button
              type="button"
              onClick={resetFilters}
              className="mt-5 px-4 py-2 text-sm font-medium text-[#1D4ED8] bg-[#EFF6FF] hover:bg-[#DBEAFE] rounded-lg transition-colors cursor-pointer"
            >
              Reset all filters
            </button>
          )}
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
    </div>
  );
}
