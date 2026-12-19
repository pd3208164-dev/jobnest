import React, { useEffect, useState } from 'react';
import { useParams, Link, useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  Bookmark,
  BookmarkCheck,
  Building2,
  ExternalLink,
  Flag,
  Upload,
  CheckCircle2,
  X,
} from 'lucide-react';
import {
  supabase,
  formatRelativeDate,
  formatSalary,
  getSafeExternalUrl,
  formatSupabaseError,
} from '../lib/supabase';
import type { SupabaseErrorInfo } from '../lib/supabase';
import type { Job } from '../types/database';
import {
  EXPERIENCE_LABELS,
  JOB_TYPE_LABELS,
  WORK_MODE_LABELS,
} from '../types/database';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../components/Toast';
import { DatabaseErrorPanel } from '../components/DatabaseErrorPanel';
import { SampleDataBanner } from '../components/SampleDataBanner';
import { getFallbackJobById } from '../data/fallbackListings';

export function JobDetailsPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { user, profile, refreshProfile } = useAuth();
  const { showToast } = useToast();

  const [job, setJob] = useState<Job | null>(null);
  const [loading, setLoading] = useState(true);
  const [dbError, setDbError] = useState<SupabaseErrorInfo | null>(null);
  const [fallbackReason, setFallbackReason] = useState<'empty' | 'error' | null>(null);
  const [isSaved, setIsSaved] = useState(false);
  const [alreadyApplied, setAlreadyApplied] = useState(false);
  const [saving, setSaving] = useState(false);

  // Application drawer/modal
  const [applyOpen, setApplyOpen] = useState(false);
  const [coverLetter, setCoverLetter] = useState('');
  const [portfolioUrl, setPortfolioUrl] = useState('');
  const [resumeFile, setResumeFile] = useState<File | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // Report modal
  const [reportOpen, setReportOpen] = useState(false);
  const [reportReason, setReportReason] = useState('Misleading or inaccurate information');
  const [reportDetails, setReportDetails] = useState('');
  const [reporting, setReporting] = useState(false);

  useEffect(() => {
    if (!id) return;
    const jobId = id;
    let active = true;

    async function load() {
      setLoading(true);
      setDbError(null);
      setFallbackReason(null);
      const { data, error } = await supabase
        .from('jobs')
        .select('*, company:companies(*), category:job_categories(*)')
        .eq('id', jobId)
        .maybeSingle();

      if (!active) return;

      if (error) {
        console.error('[JobNest] Supabase JobDetailsPage query failed:', error);
        const fallback = getFallbackJobById(jobId);
        if (fallback) {
          setDbError(formatSupabaseError(error));
          setFallbackReason('error');
          setJob(fallback);
          setLoading(false);
          return;
        }
        setDbError(formatSupabaseError(error));
        setJob(null);
        setLoading(false);
        return;
      }

      if (!data) {
        const fallback = getFallbackJobById(jobId);
        if (fallback) {
          setFallbackReason('empty');
          setJob(fallback);
          setLoading(false);
          return;
        }
        setJob(null);
        setLoading(false);
        return;
      }

      setJob(data as Job);
      // Increment view count quietly
      supabase.rpc('increment_job_view', { target_job_id: jobId }).then(() => {});

      if (user?.id) {
        const [savedRes, appRes] = await Promise.all([
          supabase
            .from('saved_jobs')
            .select('id')
            .eq('user_id', user.id)
            .eq('job_id', jobId)
            .maybeSingle(),
          supabase
            .from('applications')
            .select('id')
            .eq('applicant_id', user.id)
            .eq('job_id', jobId)
            .maybeSingle(),
        ]);
        if (active) {
          setIsSaved(Boolean(savedRes.data));
          setAlreadyApplied(Boolean(appRes.data));
        }
      }
      setLoading(false);
    }

    load();
    return () => {
      active = false;
    };
  }, [id, user?.id]);

  useEffect(() => {
    if (profile?.portfolio_url) {
      setPortfolioUrl(profile.portfolio_url);
    }
  }, [profile?.portfolio_url]);

  const handleToggleSave = async () => {
    if (!user || !job) {
      showToast('Sign in to save this job.', 'info');
      navigate('/login');
      return;
    }
    setSaving(true);
    if (isSaved) {
      const { error } = await supabase
        .from('saved_jobs')
        .delete()
        .eq('user_id', user.id)
        .eq('job_id', job.id);
      if (error) showToast(error.message, 'error');
      else {
        setIsSaved(false);
        showToast('Removed from saved jobs.', 'info');
      }
    } else {
      const { error } = await supabase
        .from('saved_jobs')
        .insert({ user_id: user.id, job_id: job.id });
      if (error) showToast(error.message, 'error');
      else {
        setIsSaved(true);
        showToast('Job saved to your dashboard.', 'success');
      }
    }
    setSaving(false);
  };

  const handleApplySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !job) return;

    if (coverLetter.trim().length < 20) {
      showToast('Please write a brief cover note (at least 20 characters).', 'error');
      return;
    }

    setSubmitting(true);
    let resumePath = profile?.resume_url || null;
    let resumeName = profile?.resume_filename || null;

    if (resumeFile) {
      const maxSize = 5 * 1024 * 1024;
      if (resumeFile.size > maxSize) {
        showToast('Resume file must be under 5 MB.', 'error');
        setSubmitting(false);
        return;
      }
      const ext = resumeFile.name.split('.').pop()?.toLowerCase() || 'pdf';
      const storagePath = `${user.id}/${Date.now()}_${resumeFile.name.replace(/[^a-zA-Z0-9._-]/g, '_')}`;
      const uploadRes = await supabase.storage
        .from('resumes')
        .upload(storagePath, resumeFile, {
          upsert: true,
          contentType: resumeFile.type || (ext === 'pdf' ? 'application/pdf' : 'application/octet-stream'),
        });
      if (uploadRes.error) {
        showToast(`Resume upload failed: ${uploadRes.error.message}`, 'error');
        setSubmitting(false);
        return;
      }
      resumePath = storagePath;
      resumeName = resumeFile.name;

      // Keep profile's default resume in sync if missing
      if (!profile?.resume_url) {
        await supabase
          .from('profiles')
          .update({ resume_url: storagePath, resume_filename: resumeFile.name })
          .eq('id', user.id);
        refreshProfile();
      }
    }

    const safePortfolio = portfolioUrl.trim() ? getSafeExternalUrl(portfolioUrl) : null;
    if (portfolioUrl.trim() && !safePortfolio) {
      showToast('Please enter a valid http/https portfolio URL.', 'error');
      setSubmitting(false);
      return;
    }

    const { error } = await supabase.from('applications').insert({
      job_id: job.id,
      applicant_id: user.id,
      cover_letter: coverLetter.trim(),
      resume_url: resumePath,
      resume_filename: resumeName,
      portfolio_url: safePortfolio,
      status: 'submitted',
    });

    if (error) {
      showToast(
        error.code === '23505'
          ? 'You have already applied to this listing.'
          : error.message,
        'error'
      );
      setSubmitting(false);
      return;
    }

    // Notify recruiter
    await supabase.from('notifications').insert({
      user_id: job.recruiter_id,
      title: 'New application received',
      message: `${profile?.full_name || user.email} applied for ${job.title}.`,
      link: '/dashboard/recruiter',
    });

    setAlreadyApplied(true);
    setApplyOpen(false);
    setSubmitting(false);
    showToast('Application submitted successfully.', 'success');
  };

  const handleReportSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !job) {
      showToast('Please sign in to report a listing.', 'info');
      navigate('/login');
      return;
    }
    setReporting(true);
    const { error } = await supabase.from('reports').insert({
      job_id: job.id,
      reporter_id: user.id,
      reason: reportReason,
      details: reportDetails.trim() || null,
    });
    if (error) {
      showToast(error.message, 'error');
    } else {
      showToast('Report submitted for moderation review.', 'success');
      setReportOpen(false);
      setReportDetails('');
    }
    setReporting(false);
  };

  if (loading) {
    return (
      <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
        <div className="h-5 w-28 bg-[#E2E8F0] rounded animate-pulse" />
        <div className="mt-6 h-10 w-2/3 bg-[#E2E8F0] rounded animate-pulse" />
        <div className="mt-4 h-4 w-1/2 bg-[#F1F5F9] rounded animate-pulse" />
        <div className="mt-10 h-64 bg-white border border-[#E2E8F0] rounded-lg animate-pulse" />
      </div>
    );
  }

  if (dbError) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-12">
        <DatabaseErrorPanel
          title="Could not load job listing from Supabase"
          tableName="public.jobs"
          error={dbError}
        />
        <Link
          to="/jobs"
          className="mt-6 inline-flex items-center gap-2 text-sm font-medium text-[#1D4ED8] hover:text-[#1E40AF]"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to Explore Jobs
        </Link>
      </div>
    );
  }

  if (!job) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-20 text-center">
        <h1 className="text-2xl font-bold text-[#0F1E36]">Listing not found</h1>
        <p className="mt-2 text-sm text-[#475569]">
          This opportunity may have been closed, removed, or is still awaiting approval.
        </p>
        <Link
          to="/jobs"
          className="mt-6 inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium text-white bg-[#1D4ED8] hover:bg-[#1E40AF] rounded-lg"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to Explore Jobs
        </Link>
      </div>
    );
  }

  const websiteUrl = getSafeExternalUrl(job.company?.website);

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
      <Link
        to="/jobs"
        className="inline-flex items-center gap-1.5 text-sm text-[#475569] hover:text-[#0F1E36]"
      >
        <ArrowLeft className="w-4 h-4" />
        Back to opportunities
      </Link>

      {fallbackReason && (
        <SampleDataBanner reason={fallbackReason} error={dbError} />
      )}

      <div className="mt-6 grid grid-cols-1 lg:grid-cols-12 gap-8">
        {/* Main Content */}
        <div className="lg:col-span-8 space-y-6">
          <div className="bg-white border border-[#E2E8F0] rounded-lg p-6 sm:p-8">
            <div className="flex items-start justify-between gap-4">
              <div className="flex items-center gap-4 min-w-0">
                <div className="w-12 h-12 rounded-lg bg-[#F1F5F9] border border-[#E2E8F0] flex items-center justify-center shrink-0 overflow-hidden">
                  {job.company?.logo_url ? (
                    <img
                      src={job.company.logo_url}
                      alt={job.company.name}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <Building2 className="w-6 h-6 text-[#475569]" />
                  )}
                </div>
                <div className="min-w-0">
                  <p className="text-sm font-medium text-[#334155]">
                    {job.company?.name || 'Hiring Company'}
                    {job.company?.is_verified && (
                      <span className="text-[#0D9488] font-normal"> · Verified company</span>
                    )}
                  </p>
                  <p className="text-xs text-[#64748B] tabular-nums">
                    Posted {formatRelativeDate(job.created_at)} · {job.views_count} views
                  </p>
                </div>
              </div>
            </div>

            <h1 className="mt-5 text-2xl sm:text-3xl font-bold tracking-tight text-[#0F1E36]">
              {job.title}
            </h1>

            <div className="mt-3 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-sm text-[#475569]">
              <span>{JOB_TYPE_LABELS[job.job_type]}</span>
              <span aria-hidden="true">·</span>
              <span>{WORK_MODE_LABELS[job.work_mode]}</span>
              <span aria-hidden="true">·</span>
              <span>{job.location}</span>
              <span aria-hidden="true">·</span>
              <span>{EXPERIENCE_LABELS[job.experience_level]}</span>
              {job.category?.name && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>{job.category.name}</span>
                </>
              )}
            </div>

            <div className="mt-6 pt-6 border-t border-[#F1F5F9]">
              <h2 className="text-base font-semibold text-[#0F1E36]">Role overview</h2>
              <div className="mt-3 text-sm sm:text-[15px] text-[#334155] leading-relaxed whitespace-pre-line">
                {job.description}
              </div>
            </div>

            {job.requirements && (
              <div className="mt-8 pt-6 border-t border-[#F1F5F9]">
                <h2 className="text-base font-semibold text-[#0F1E36]">Requirements</h2>
                <div className="mt-3 text-sm sm:text-[15px] text-[#334155] leading-relaxed whitespace-pre-line">
                  {job.requirements}
                </div>
              </div>
            )}

            {job.benefits && (
              <div className="mt-8 pt-6 border-t border-[#F1F5F9]">
                <h2 className="text-base font-semibold text-[#0F1E36]">Benefits & perks</h2>
                <div className="mt-3 text-sm sm:text-[15px] text-[#334155] leading-relaxed whitespace-pre-line">
                  {job.benefits}
                </div>
              </div>
            )}

            {job.skills_required?.length > 0 && (
              <div className="mt-8 pt-6 border-t border-[#F1F5F9]">
                <h2 className="text-base font-semibold text-[#0F1E36]">Skills</h2>
                <p className="mt-2.5 text-sm text-[#475569]">
                  {job.skills_required.join(' · ')}
                </p>
              </div>
            )}
          </div>
        </div>

        {/* Sticky Sidebar */}
        <aside className="lg:col-span-4 space-y-6">
          <div className="bg-white border border-[#E2E8F0] rounded-lg p-6 lg:sticky lg:top-24">
            <p className="text-xs text-[#64748B]">Compensation</p>
            <p className="mt-1 text-xl font-bold text-[#0F1E36] tabular-nums">
              {formatSalary(
                job.salary_min,
                job.salary_max,
                job.salary_currency,
                job.salary_period
              )}
            </p>

            <dl className="mt-5 pt-5 border-t border-[#F1F5F9] space-y-3 text-sm">
              <div className="flex justify-between gap-4">
                <dt className="text-[#64748B]">Openings</dt>
                <dd className="font-medium text-[#0F172A] tabular-nums">{job.openings}</dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-[#64748B]">Work mode</dt>
                <dd className="font-medium text-[#0F172A]">{WORK_MODE_LABELS[job.work_mode]}</dd>
              </div>
              {job.application_deadline && (
                <div className="flex justify-between gap-4">
                  <dt className="text-[#64748B]">Deadline</dt>
                  <dd className="font-medium text-[#0F172A] tabular-nums">
                    {new Date(job.application_deadline).toLocaleDateString('en-US', {
                      month: 'short',
                      day: 'numeric',
                      year: 'numeric',
                    })}
                  </dd>
                </div>
              )}
            </dl>

            <div className="mt-6 space-y-2.5">
              {job.is_sample || fallbackReason ? (
                <a
                  href={`mailto:${job.apply_email || 'careers@example.com'}?subject=${encodeURIComponent(`Application for ${job.title}`)}`}
                  className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 text-sm font-medium text-white bg-[#1D4ED8] hover:bg-[#1E40AF] rounded-lg transition-colors"
                >
                  Apply via email
                </a>
              ) : alreadyApplied ? (
                <div className="flex items-center justify-center gap-2 py-2.5 px-4 bg-[#ECFDF5] border border-[#0D9488]/30 text-[#0F766E] rounded-lg text-sm font-medium">
                  <CheckCircle2 className="w-4 h-4" />
                  Application submitted
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    if (!user) {
                      showToast('Sign in or register as a candidate to apply.', 'info');
                      navigate('/login', { state: { from: `/jobs/${job.id}` } });
                      return;
                    }
                    setApplyOpen(true);
                  }}
                  className="w-full py-2.5 px-4 text-sm font-medium text-white bg-[#1D4ED8] hover:bg-[#1E40AF] rounded-lg transition-colors cursor-pointer"
                >
                  Apply for this role
                </button>
              )}

              {job.apply_email && (
                <p className="text-xs text-center text-[#64748B] truncate">
                  Contact: {job.apply_email}
                </p>
              )}

              {!job.is_sample && !fallbackReason && (
                <button
                  type="button"
                  disabled={saving}
                  onClick={handleToggleSave}
                  className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 text-sm font-medium text-[#0F1E36] bg-[#F1F5F9] hover:bg-[#E2E8F0] rounded-lg transition-colors cursor-pointer"
                >
                  {isSaved ? (
                    <>
                      <BookmarkCheck className="w-4 h-4 text-[#1D4ED8]" />
                      Saved
                    </>
                  ) : (
                    <>
                      <Bookmark className="w-4 h-4" />
                      Save listing
                    </>
                  )}
                </button>
              )}
            </div>

            {job.company && (
              <div className="mt-6 pt-6 border-t border-[#F1F5F9]">
                <h3 className="text-sm font-semibold text-[#0F1E36]">
                  About {job.company.name}
                </h3>
                {job.company.description && (
                  <p className="mt-2 text-xs text-[#475569] leading-relaxed line-clamp-4">
                    {job.company.description}
                  </p>
                )}
                <div className="mt-3 text-xs text-[#64748B] space-y-1">
                  {job.company.industry && <p>{job.company.industry}</p>}
                  {job.company.headquarters && <p>{job.company.headquarters}</p>}
                  {job.company.company_size && <p>{job.company.company_size} employees</p>}
                </div>
                {websiteUrl && (
                  <a
                    href={websiteUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="mt-3 inline-flex items-center gap-1 text-xs font-medium text-[#1D4ED8] hover:text-[#1E40AF]"
                  >
                    Visit website
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                )}
              </div>
            )}

            <button
              type="button"
              onClick={() => setReportOpen(true)}
              className="mt-6 inline-flex items-center gap-1.5 text-xs text-[#64748B] hover:text-red-700 cursor-pointer"
            >
              <Flag className="w-3.5 h-3.5" />
              Report this listing
            </button>
          </div>
        </aside>
      </div>

      {/* Application Modal */}
      {applyOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B1628]/50 p-4">
          <div className="bg-white rounded-xl border border-[#E2E8F0] max-w-lg w-full p-6 max-h-[90vh] overflow-y-auto">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h2 className="text-lg font-bold text-[#0F1E36]">Apply to {job.title}</h2>
                <p className="text-xs text-[#64748B] mt-0.5">{job.company?.name}</p>
              </div>
              <button
                type="button"
                onClick={() => setApplyOpen(false)}
                className="text-[#64748B] hover:text-[#0F172A] p-1"
                aria-label="Close application modal"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleApplySubmit} className="mt-5 space-y-4">
              <div>
                <label className="block text-sm font-medium text-[#0F172A] mb-1">
                  Resume (PDF, DOC, or DOCX — max 5 MB)
                </label>
                {profile?.resume_filename && !resumeFile && (
                  <p className="text-xs text-[#0D9488] mb-2">
                    On file: {profile.resume_filename} (upload a new file below to replace)
                  </p>
                )}
                <label className="flex items-center justify-center gap-2 border border-dashed border-[#CBD5E1] hover:border-[#1D4ED8] rounded-lg p-4 text-sm text-[#475569] cursor-pointer bg-[#F8FAFC] transition-colors">
                  <Upload className="w-4 h-4 text-[#1D4ED8]" />
                  <span className="truncate">
                    {resumeFile ? resumeFile.name : 'Choose resume file'}
                  </span>
                  <input
                    type="file"
                    accept=".pdf,.doc,.docx"
                    className="hidden"
                    onChange={(e) => setResumeFile(e.target.files?.[0] || null)}
                  />
                </label>
              </div>

              <div>
                <label className="block text-sm font-medium text-[#0F172A] mb-1">
                  Portfolio or LinkedIn URL (optional)
                </label>
                <input
                  type="url"
                  value={portfolioUrl}
                  onChange={(e) => setPortfolioUrl(e.target.value)}
                  placeholder="https://..."
                  className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-lg focus:outline-none focus:border-[#1D4ED8]"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-[#0F172A] mb-1">
                  Cover note
                </label>
                <textarea
                  required
                  rows={5}
                  value={coverLetter}
                  onChange={(e) => setCoverLetter(e.target.value)}
                  placeholder="Briefly explain your relevant experience and why this role interests you…"
                  className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-lg focus:outline-none focus:border-[#1D4ED8] resize-y"
                />
              </div>

              <div className="flex items-center justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setApplyOpen(false)}
                  className="px-4 py-2 text-sm font-medium text-[#475569] hover:text-[#0F172A] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-5 py-2 text-sm font-medium text-white bg-[#1D4ED8] hover:bg-[#1E40AF] disabled:opacity-60 rounded-lg transition-colors cursor-pointer"
                >
                  {submitting ? 'Submitting…' : 'Submit application'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Report Modal */}
      {reportOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B1628]/50 p-4">
          <div className="bg-white rounded-xl border border-[#E2E8F0] max-w-md w-full p-6">
            <div className="flex items-start justify-between gap-4">
              <h2 className="text-lg font-bold text-[#0F1E36]">Report listing</h2>
              <button
                type="button"
                onClick={() => setReportOpen(false)}
                className="text-[#64748B] hover:text-[#0F172A] p-1"
                aria-label="Close report modal"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleReportSubmit} className="mt-4 space-y-4">
              <div>
                <label className="block text-sm font-medium text-[#0F172A] mb-1">
                  Reason
                </label>
                <select
                  value={reportReason}
                  onChange={(e) => setReportReason(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-lg focus:outline-none focus:border-[#1D4ED8]"
                >
                  <option>Misleading or inaccurate information</option>
                  <option>Suspected scam or fraud</option>
                  <option>Spam or duplicate listing</option>
                  <option>Discriminatory or inappropriate content</option>
                  <option>Other</option>
                </select>
              </div>
              <div>
                <label className="block text-sm font-medium text-[#0F172A] mb-1">
                  Additional details (optional)
                </label>
                <textarea
                  rows={3}
                  value={reportDetails}
                  onChange={(e) => setReportDetails(e.target.value)}
                  placeholder="Share context to help our moderation team review…"
                  className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-lg focus:outline-none focus:border-[#1D4ED8]"
                />
              </div>
              <div className="flex justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setReportOpen(false)}
                  className="px-4 py-2 text-sm text-[#475569] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={reporting}
                  className="px-4 py-2 text-sm font-medium text-white bg-red-600 hover:bg-red-700 disabled:opacity-60 rounded-lg cursor-pointer"
                >
                  {reporting ? 'Submitting…' : 'Submit report'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
