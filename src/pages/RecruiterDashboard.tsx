import React, { useCallback, useEffect, useState } from 'react';
import {
  LayoutDashboard,
  Briefcase,
  Users,
  Building2,
  Bell,
  Plus,
  X,
  ExternalLink,
  Trash2,
  Pencil,
  Upload,
} from 'lucide-react';
import { DashboardShell } from '../components/DashboardShell';
import type { DashboardNavItem } from '../components/DashboardShell';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../components/Toast';
import {
  supabase,
  formatRelativeDate,
  getSafeExternalUrl,
  isSchemaMissingError,
  slugify,
} from '../lib/supabase';
import type {
  Application,
  ApplicationStatus,
  Company,
  ExperienceLevel,
  Job,
  JobCategory,
  JobType,
  Notification,
  SalaryPeriod,
  WorkMode,
} from '../types/database';
import {
  APPLICATION_STATUS_LABELS,
  EXPERIENCE_LABELS,
  JOB_STATUS_LABELS,
  JOB_TYPE_LABELS,
  WORK_MODE_LABELS,
} from '../types/database';

const EMPTY_JOB_FORM = {
  title: '',
  company_id: '',
  category_id: '',
  job_type: 'full_time' as JobType,
  work_mode: 'onsite' as WorkMode,
  experience_level: 'mid' as ExperienceLevel,
  location: '',
  salary_min: '',
  salary_max: '',
  salary_currency: 'USD',
  salary_period: 'year' as SalaryPeriod,
  openings: '1',
  application_deadline: '',
  skills: '',
  description: '',
  requirements: '',
  benefits: '',
};

export function RecruiterDashboard() {
  const {
    user,
    unreadNotifications,
    refreshUnreadCount,
    setSchemaMissing,
  } = useAuth();
  const { showToast } = useToast();

  const [tab, setTab] = useState('overview');
  const [companies, setCompanies] = useState<Company[]>([]);
  const [jobs, setJobs] = useState<Job[]>([]);
  const [applications, setApplications] = useState<Application[]>([]);
  const [categories, setCategories] = useState<JobCategory[]>([]);
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [loading, setLoading] = useState(true);

  // Job modal state
  const [jobModalOpen, setJobModalOpen] = useState(false);
  const [editingJobId, setEditingJobId] = useState<string | null>(null);
  const [jobForm, setJobForm] = useState(EMPTY_JOB_FORM);
  const [savingJob, setSavingJob] = useState(false);

  // Company form state
  const [companyName, setCompanyName] = useState('');
  const [industry, setIndustry] = useState('');
  const [companySize, setCompanySize] = useState('');
  const [headquarters, setHeadquarters] = useState('');
  const [website, setWebsite] = useState('');
  const [companyDesc, setCompanyDesc] = useState('');
  const [editingCompanyId, setEditingCompanyId] = useState<string | null>(null);
  const [savingCompany, setSavingCompany] = useState(false);
  const [uploadingLogo, setUploadingLogo] = useState(false);
  const [companyLogoUrl, setCompanyLogoUrl] = useState<string | null>(null);

  // Applicant filters
  const [filterJobId, setFilterJobId] = useState('');
  const [filterAppStatus, setFilterAppStatus] = useState('');

  const loadData = useCallback(async () => {
    if (!user?.id) return;
    setLoading(true);
    const [compRes, jobsRes, catsRes, notifRes] = await Promise.all([
      supabase
        .from('companies')
        .select('*')
        .eq('owner_id', user.id)
        .order('created_at', { ascending: false }),
      supabase
        .from('jobs')
        .select('*, company:companies(*), category:job_categories(*)')
        .eq('recruiter_id', user.id)
        .order('created_at', { ascending: false }),
      supabase.from('job_categories').select('*').eq('is_active', true).order('name'),
      supabase
        .from('notifications')
        .select('*')
        .eq('user_id', user.id)
        .order('created_at', { ascending: false })
        .limit(50),
    ]);

    if (
      (compRes.error && isSchemaMissingError(compRes.error)) ||
      (jobsRes.error && isSchemaMissingError(jobsRes.error))
    ) {
      setSchemaMissing(true);
    } else {
      setSchemaMissing(false);
    }

    const compList = (compRes.data as Company[]) || [];
    const jobList = (jobsRes.data as Job[]) || [];
    setCompanies(compList);
    setJobs(jobList);
    setCategories((catsRes.data as JobCategory[]) || []);
    setNotifications((notifRes.data as Notification[]) || []);
    refreshUnreadCount();

    if (jobList.length > 0) {
      const jobIds = jobList.map((j) => j.id);
      const appsRes = await supabase
        .from('applications')
        .select('*, job:jobs(id, title), applicant:profiles(*)')
        .in('job_id', jobIds)
        .order('created_at', { ascending: false });
      setApplications((appsRes.data as Application[]) || []);
    } else {
      setApplications([]);
    }

    if (compList.length > 0 && !editingCompanyId) {
      const c = compList[0];
      setEditingCompanyId(c.id);
      setCompanyName(c.name);
      setIndustry(c.industry || '');
      setCompanySize(c.company_size || '');
      setHeadquarters(c.headquarters || '');
      setWebsite(c.website || '');
      setCompanyDesc(c.description || '');
      setCompanyLogoUrl(c.logo_url || null);
    }

    setLoading(false);
  }, [user?.id, editingCompanyId, refreshUnreadCount, setSchemaMissing]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const openNewJobModal = () => {
    if (companies.length === 0) {
      showToast('Create your company profile first before posting a job.', 'info');
      setTab('company');
      return;
    }
    setEditingJobId(null);
    setJobForm({
      ...EMPTY_JOB_FORM,
      company_id: companies[0].id,
      category_id: categories[0]?.id || '',
    });
    setJobModalOpen(true);
  };

  const openEditJobModal = (job: Job) => {
    setEditingJobId(job.id);
    setJobForm({
      title: job.title,
      company_id: job.company_id,
      category_id: job.category_id || '',
      job_type: job.job_type,
      work_mode: job.work_mode,
      experience_level: job.experience_level,
      location: job.location,
      salary_min: job.salary_min != null ? String(job.salary_min) : '',
      salary_max: job.salary_max != null ? String(job.salary_max) : '',
      salary_currency: job.salary_currency || 'USD',
      salary_period: job.salary_period || 'year',
      openings: String(job.openings || 1),
      application_deadline: job.application_deadline || '',
      skills: (job.skills_required || []).join(', '),
      description: job.description,
      requirements: job.requirements || '',
      benefits: job.benefits || '',
    });
    setJobModalOpen(true);
  };

  const handleSaveJob = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user?.id) return;
    if (!jobForm.title.trim() || !jobForm.description.trim() || !jobForm.company_id) {
      showToast('Complete the required title, company, and description fields.', 'error');
      return;
    }

    const sMin = jobForm.salary_min ? Number(jobForm.salary_min) : null;
    const sMax = jobForm.salary_max ? Number(jobForm.salary_max) : null;
    if (sMin != null && sMax != null && sMax < sMin) {
      showToast('Maximum salary must be greater than or equal to minimum salary.', 'error');
      return;
    }

    setSavingJob(true);
    const payload = {
      company_id: jobForm.company_id,
      recruiter_id: user.id,
      category_id: jobForm.category_id || null,
      title: jobForm.title.trim(),
      description: jobForm.description.trim(),
      requirements: jobForm.requirements.trim() || null,
      benefits: jobForm.benefits.trim() || null,
      job_type: jobForm.job_type,
      work_mode: jobForm.work_mode,
      experience_level: jobForm.experience_level,
      location: jobForm.location.trim() || (jobForm.work_mode === 'remote' ? 'Remote' : 'Unspecified'),
      salary_min: sMin,
      salary_max: sMax,
      salary_currency: jobForm.salary_currency || 'USD',
      salary_period: jobForm.salary_period,
      openings: Math.max(1, Number(jobForm.openings) || 1),
      application_deadline: jobForm.application_deadline || null,
      skills_required: jobForm.skills
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean),
    };

    if (editingJobId) {
      const { error } = await supabase.from('jobs').update(payload).eq('id', editingJobId);
      if (error) showToast(error.message, 'error');
      else {
        showToast('Listing updated.', 'success');
        setJobModalOpen(false);
        loadData();
      }
    } else {
      const { error } = await supabase
        .from('jobs')
        .insert({ ...payload, status: 'pending' });
      if (error) showToast(error.message, 'error');
      else {
        showToast('Listing submitted for admin approval.', 'success');
        setJobModalOpen(false);
        loadData();
      }
    }
    setSavingJob(false);
  };

  const handleToggleJobClose = async (job: Job) => {
    const nextStatus = job.status === 'closed' ? 'pending' : 'closed';
    const { error } = await supabase
      .from('jobs')
      .update({ status: nextStatus })
      .eq('id', job.id);
    if (error) showToast(error.message, 'error');
    else {
      showToast(
        nextStatus === 'closed' ? 'Listing closed.' : 'Listing resubmitted for review.',
        'info'
      );
      loadData();
    }
  };

  const handleDeleteJob = async (jobId: string) => {
    const { error } = await supabase.from('jobs').delete().eq('id', jobId);
    if (error) showToast(error.message, 'error');
    else {
      showToast('Listing deleted.', 'info');
      loadData();
    }
  };

  const handleUpdateApplicationStatus = async (
    app: Application,
    nextStatus: ApplicationStatus
  ) => {
    const { error } = await supabase
      .from('applications')
      .update({ status: nextStatus })
      .eq('id', app.id);
    if (error) {
      showToast(error.message, 'error');
      return;
    }

    await supabase.from('notifications').insert({
      user_id: app.applicant_id,
      title: 'Application status updated',
      message: `Your application for ${app.job?.title || 'a role'} is now ${APPLICATION_STATUS_LABELS[nextStatus]}.`,
      link: '/dashboard/seeker',
    });

    setApplications((prev) =>
      prev.map((a) => (a.id === app.id ? { ...a, status: nextStatus } : a))
    );
    showToast(`Applicant marked as ${APPLICATION_STATUS_LABELS[nextStatus]}.`, 'success');
  };

  const handleViewApplicantResume = async (resumePath: string) => {
    const { data, error } = await supabase.storage
      .from('resumes')
      .createSignedUrl(resumePath, 120);
    if (error || !data?.signedUrl) {
      showToast(error?.message || 'Unable to access resume file.', 'error');
      return;
    }
    const a = document.createElement('a');
    a.href = data.signedUrl;
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    a.click();
  };

  const handleLogoUpload = async (file?: File | null) => {
    if (!file || !user?.id) return;
    if (file.size > 3 * 1024 * 1024) {
      showToast('Logo must be under 3 MB.', 'error');
      return;
    }
    setUploadingLogo(true);
    const path = `${user.id}/logo_${Date.now()}_${file.name.replace(/[^a-zA-Z0-9._-]/g, '_')}`;
    const { error } = await supabase.storage
      .from('company-assets')
      .upload(path, file, { upsert: true });
    if (error) {
      showToast(error.message, 'error');
      setUploadingLogo(false);
      return;
    }
    const { data } = supabase.storage.from('company-assets').getPublicUrl(path);
    setCompanyLogoUrl(data.publicUrl);
    setUploadingLogo(false);
    showToast('Logo uploaded. Save company profile to apply.', 'success');
  };

  const handleSaveCompany = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user?.id || !companyName.trim()) return;

    const safeWebsite = website.trim() ? getSafeExternalUrl(website) : null;
    if (website.trim() && !safeWebsite) {
      showToast('Enter a valid http/https website URL.', 'error');
      return;
    }

    setSavingCompany(true);
    const basePayload = {
      name: companyName.trim(),
      industry: industry.trim() || null,
      company_size: companySize.trim() || null,
      headquarters: headquarters.trim() || null,
      website: safeWebsite,
      description: companyDesc.trim() || null,
      logo_url: companyLogoUrl,
    };

    if (editingCompanyId) {
      const { error } = await supabase
        .from('companies')
        .update(basePayload)
        .eq('id', editingCompanyId);
      if (error) showToast(error.message, 'error');
      else {
        showToast('Company profile updated.', 'success');
        loadData();
      }
    } else {
      const slug = `${slugify(companyName)}-${Date.now().toString(36).slice(-4)}`;
      const { data, error } = await supabase
        .from('companies')
        .insert({ ...basePayload, owner_id: user.id, slug })
        .select()
        .single();
      if (error) showToast(error.message, 'error');
      else {
        setEditingCompanyId(data.id);
        showToast('Company profile created.', 'success');
        loadData();
      }
    }
    setSavingCompany(false);
  };

  const filteredApplications = applications.filter((a) => {
    if (filterJobId && a.job_id !== filterJobId) return false;
    if (filterAppStatus && a.status !== filterAppStatus) return false;
    return true;
  });

  const navItems: DashboardNavItem[] = [
    { id: 'overview', label: 'Overview', icon: LayoutDashboard },
    { id: 'jobs', label: 'Job Listings', icon: Briefcase, badge: jobs.length },
    { id: 'applicants', label: 'Applicants', icon: Users, badge: applications.length },
    { id: 'company', label: 'Company Profile', icon: Building2 },
    { id: 'notifications', label: 'Notifications', icon: Bell, badge: unreadNotifications },
  ];

  const publishedCount = jobs.filter((j) => j.status === 'approved').length;
  const shortlistedCount = applications.filter((a) =>
    ['shortlisted', 'interview', 'hired'].includes(a.status)
  ).length;

  return (
    <DashboardShell
      workspaceLabel="Recruiter Workspace"
      navItems={navItems}
      activeTab={tab}
      onSelectTab={setTab}
      headerAction={
        <button
          type="button"
          onClick={openNewJobModal}
          className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium text-white bg-[#1D4ED8] hover:bg-[#1E40AF] rounded-lg transition-colors whitespace-nowrap cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          Post job
        </button>
      }
    >
      {tab === 'overview' && (
        <div className="space-y-8">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white border border-[#E2E8F0] rounded-lg p-5">
              <p className="text-xs text-[#64748B]">Total listings</p>
              <p className="mt-2 text-2xl font-bold text-[#0F1E36] tabular-nums">{jobs.length}</p>
            </div>
            <div className="bg-white border border-[#E2E8F0] rounded-lg p-5">
              <p className="text-xs text-[#64748B]">Published roles</p>
              <p className="mt-2 text-2xl font-bold text-[#0D9488] tabular-nums">{publishedCount}</p>
            </div>
            <div className="bg-white border border-[#E2E8F0] rounded-lg p-5">
              <p className="text-xs text-[#64748B]">Total applicants</p>
              <p className="mt-2 text-2xl font-bold text-[#0F1E36] tabular-nums">{applications.length}</p>
            </div>
            <div className="bg-white border border-[#E2E8F0] rounded-lg p-5">
              <p className="text-xs text-[#64748B]">Shortlisted</p>
              <p className="mt-2 text-2xl font-bold text-[#1D4ED8] tabular-nums">{shortlistedCount}</p>
            </div>
          </div>

          {companies.length === 0 && !loading && (
            <div className="bg-white border border-[#E2E8F0] rounded-lg p-8 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h2 className="text-base font-semibold text-[#0F1E36]">
                  Set up your company profile first
                </h2>
                <p className="text-sm text-[#475569] mt-1">
                  Every job listing is linked to a company profile so candidates know who is hiring.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setTab('company')}
                className="px-4 py-2 text-sm font-medium text-white bg-[#1D4ED8] rounded-lg shrink-0 cursor-pointer"
              >
                Create company profile
              </button>
            </div>
          )}

          <section className="bg-white border border-[#E2E8F0] rounded-lg overflow-hidden">
            <div className="px-5 py-4 border-b border-[#E2E8F0] flex items-center justify-between">
              <h2 className="text-base font-semibold text-[#0F1E36]">Recent applicants</h2>
              <button
                type="button"
                onClick={() => setTab('applicants')}
                className="text-sm text-[#1D4ED8] cursor-pointer"
              >
                Manage all
              </button>
            </div>
            {applications.length === 0 ? (
              <div className="p-8 text-center text-sm text-[#475569]">
                No applications received yet.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm text-left">
                  <thead className="bg-[#F8FAFC] text-xs text-[#64748B] border-b border-[#E2E8F0]">
                    <tr>
                      <th className="py-3 px-5 font-medium">Candidate</th>
                      <th className="py-3 px-5 font-medium">Role</th>
                      <th className="py-3 px-5 font-medium">Applied</th>
                      <th className="py-3 px-5 font-medium">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#F1F5F9]">
                    {applications.slice(0, 5).map((app) => (
                      <tr key={app.id}>
                        <td className="py-3.5 px-5 font-medium text-[#0F172A]">
                          {app.applicant?.full_name || app.applicant?.email || 'Candidate'}
                        </td>
                        <td className="py-3.5 px-5 text-[#475569]">{app.job?.title}</td>
                        <td className="py-3.5 px-5 text-[#64748B] tabular-nums">
                          {formatRelativeDate(app.created_at)}
                        </td>
                        <td className="py-3.5 px-5 text-[#0F1E36]">
                          {APPLICATION_STATUS_LABELS[app.status]}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>
      )}

      {tab === 'jobs' && (
        <div className="bg-white border border-[#E2E8F0] rounded-lg overflow-hidden">
          <div className="px-5 py-4 border-b border-[#E2E8F0] flex items-center justify-between">
            <h2 className="text-base font-semibold text-[#0F1E36]">Your job listings</h2>
            <button
              type="button"
              onClick={openNewJobModal}
              className="text-sm font-medium text-[#1D4ED8] hover:text-[#1E40AF] cursor-pointer"
            >
              + Post listing
            </button>
          </div>
          {jobs.length === 0 ? (
            <div className="p-10 text-center text-sm text-[#475569]">
              You have not created any job listings yet.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead className="bg-[#F8FAFC] text-xs text-[#64748B] border-b border-[#E2E8F0]">
                  <tr>
                    <th className="py-3 px-5 font-medium">Title</th>
                    <th className="py-3 px-5 font-medium">Type</th>
                    <th className="py-3 px-5 font-medium">Status</th>
                    <th className="py-3 px-5 font-medium">Views</th>
                    <th className="py-3 px-5 font-medium text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F1F5F9]">
                  {jobs.map((job) => (
                    <tr key={job.id} className="hover:bg-[#F8FAFC]">
                      <td className="py-3.5 px-5 font-medium text-[#0F172A]">
                        {job.title}
                        <p className="text-xs text-[#64748B] font-normal">
                          {job.company?.name} · {job.location}
                        </p>
                      </td>
                      <td className="py-3.5 px-5 text-[#475569]">
                        {JOB_TYPE_LABELS[job.job_type]}
                      </td>
                      <td className="py-3.5 px-5">
                        <span
                          className={`font-medium ${
                            job.status === 'approved'
                              ? 'text-[#0D9488]'
                              : job.status === 'rejected'
                                ? 'text-red-700'
                                : job.status === 'pending'
                                  ? 'text-amber-700'
                                  : 'text-[#64748B]'
                          }`}
                        >
                          {JOB_STATUS_LABELS[job.status]}
                        </span>
                      </td>
                      <td className="py-3.5 px-5 text-[#475569] tabular-nums">
                        {job.views_count}
                      </td>
                      <td className="py-3.5 px-5">
                        <div className="flex items-center justify-end gap-3">
                          <button
                            type="button"
                            onClick={() => openEditJobModal(job)}
                            className="text-xs font-medium text-[#1D4ED8] hover:underline inline-flex items-center gap-1 cursor-pointer"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                            Edit
                          </button>
                          <button
                            type="button"
                            onClick={() => handleToggleJobClose(job)}
                            className="text-xs text-[#475569] hover:text-[#0F172A] cursor-pointer"
                          >
                            {job.status === 'closed' ? 'Reopen' : 'Close'}
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteJob(job.id)}
                            aria-label="Delete listing"
                            className="text-[#94A3B8] hover:text-red-700 cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {tab === 'applicants' && (
        <div className="space-y-4">
          <div className="bg-white border border-[#E2E8F0] rounded-lg p-4 flex flex-wrap gap-3">
            <select
              value={filterJobId}
              onChange={(e) => setFilterJobId(e.target.value)}
              className="px-3 py-2 text-sm border border-[#E2E8F0] rounded-md bg-[#F8FAFC]"
            >
              <option value="">All roles</option>
              {jobs.map((j) => (
                <option key={j.id} value={j.id}>
                  {j.title}
                </option>
              ))}
            </select>
            <select
              value={filterAppStatus}
              onChange={(e) => setFilterAppStatus(e.target.value)}
              className="px-3 py-2 text-sm border border-[#E2E8F0] rounded-md bg-[#F8FAFC]"
            >
              <option value="">All statuses</option>
              {(Object.keys(APPLICATION_STATUS_LABELS) as ApplicationStatus[]).map((s) => (
                <option key={s} value={s}>
                  {APPLICATION_STATUS_LABELS[s]}
                </option>
              ))}
            </select>
          </div>

          <div className="bg-white border border-[#E2E8F0] rounded-lg divide-y divide-[#F1F5F9]">
            {filteredApplications.length === 0 ? (
              <div className="p-10 text-center text-sm text-[#475569]">
                No matching applicants.
              </div>
            ) : (
              filteredApplications.map((app) => {
                const portfolio = getSafeExternalUrl(app.portfolio_url || app.applicant?.portfolio_url);
                return (
                  <div key={app.id} className="p-5 flex flex-col lg:flex-row lg:items-start justify-between gap-4">
                    <div className="min-w-0 flex-1">
                      <p className="text-base font-semibold text-[#0F1E36]">
                        {app.applicant?.full_name || 'Candidate'}
                      </p>
                      <p className="text-xs text-[#64748B] mt-0.5">
                        {app.applicant?.email} · Applied for{' '}
                        <span className="font-medium text-[#334155]">{app.job?.title}</span> ·{' '}
                        {formatRelativeDate(app.created_at)}
                      </p>
                      {app.cover_letter && (
                        <p className="mt-3 text-sm text-[#334155] leading-relaxed max-w-3xl whitespace-pre-line">
                          {app.cover_letter}
                        </p>
                      )}
                      <div className="mt-3 flex flex-wrap items-center gap-4 text-xs">
                        {app.resume_url && (
                          <button
                            type="button"
                            onClick={() => handleViewApplicantResume(app.resume_url!)}
                            className="inline-flex items-center gap-1 font-medium text-[#1D4ED8] hover:underline cursor-pointer"
                          >
                            View resume ({app.resume_filename || 'document'})
                            <ExternalLink className="w-3.5 h-3.5" />
                          </button>
                        )}
                        {portfolio && (
                          <a
                            href={portfolio}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 text-[#0D9488] hover:underline"
                          >
                            Portfolio
                            <ExternalLink className="w-3.5 h-3.5" />
                          </a>
                        )}
                      </div>
                    </div>

                    <div className="shrink-0 w-full lg:w-48">
                      <label className="block text-xs text-[#64748B] mb-1">Stage</label>
                      <select
                        value={app.status}
                        onChange={(e) =>
                          handleUpdateApplicationStatus(app, e.target.value as ApplicationStatus)
                        }
                        className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-lg bg-white focus:outline-none focus:border-[#1D4ED8]"
                      >
                        {(Object.keys(APPLICATION_STATUS_LABELS) as ApplicationStatus[])
                          .filter((s) => s !== 'withdrawn')
                          .map((s) => (
                            <option key={s} value={s}>
                              {APPLICATION_STATUS_LABELS[s]}
                            </option>
                          ))}
                      </select>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}

      {tab === 'company' && (
        <form
          onSubmit={handleSaveCompany}
          className="bg-white border border-[#E2E8F0] rounded-lg p-6 max-w-3xl space-y-5"
        >
          <h2 className="text-base font-semibold text-[#0F1E36]">
            {editingCompanyId ? 'Edit company profile' : 'Create company profile'}
          </h2>

          <div className="flex items-center gap-4">
            <div className="w-16 h-16 rounded-lg bg-[#F1F5F9] border border-[#E2E8F0] flex items-center justify-center overflow-hidden shrink-0">
              {companyLogoUrl ? (
                <img
                  src={companyLogoUrl}
                  alt="Company logo"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              ) : (
                <Building2 className="w-7 h-7 text-[#64748B]" />
              )}
            </div>
            <label className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-[#0F1E36] bg-[#F1F5F9] hover:bg-[#E2E8F0] rounded-lg cursor-pointer transition-colors">
              <Upload className="w-4 h-4" />
              {uploadingLogo ? 'Uploading…' : 'Upload logo'}
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp"
                className="hidden"
                onChange={(e) => handleLogoUpload(e.target.files?.[0])}
              />
            </label>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-[#475569] mb-1">Company name *</label>
              <input
                type="text"
                required
                value={companyName}
                onChange={(e) => setCompanyName(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-lg focus:outline-none focus:border-[#1D4ED8]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#475569] mb-1">Industry</label>
              <input
                type="text"
                value={industry}
                onChange={(e) => setIndustry(e.target.value)}
                placeholder="Software & Technology"
                className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-lg focus:outline-none focus:border-[#1D4ED8]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#475569] mb-1">Company size</label>
              <input
                type="text"
                value={companySize}
                onChange={(e) => setCompanySize(e.target.value)}
                placeholder="50–200"
                className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-lg focus:outline-none focus:border-[#1D4ED8]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#475569] mb-1">Headquarters</label>
              <input
                type="text"
                value={headquarters}
                onChange={(e) => setHeadquarters(e.target.value)}
                placeholder="Austin, TX"
                className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-lg focus:outline-none focus:border-[#1D4ED8]"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#475569] mb-1">Website URL</label>
            <input
              type="url"
              value={website}
              onChange={(e) => setWebsite(e.target.value)}
              placeholder="https://company.com"
              className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-lg focus:outline-none focus:border-[#1D4ED8]"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-[#475569] mb-1">About the company</label>
            <textarea
              rows={4}
              value={companyDesc}
              onChange={(e) => setCompanyDesc(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-lg focus:outline-none focus:border-[#1D4ED8]"
            />
          </div>

          <button
            type="submit"
            disabled={savingCompany}
            className="px-5 py-2.5 text-sm font-medium text-white bg-[#1D4ED8] hover:bg-[#1E40AF] disabled:opacity-60 rounded-lg cursor-pointer"
          >
            {savingCompany ? 'Saving…' : 'Save company profile'}
          </button>
        </form>
      )}

      {tab === 'notifications' && (
        <div className="bg-white border border-[#E2E8F0] rounded-lg divide-y divide-[#F1F5F9]">
          <div className="px-5 py-4 border-b border-[#E2E8F0] flex justify-between items-center">
            <h2 className="text-base font-semibold text-[#0F1E36]">Notifications</h2>
            {unreadNotifications > 0 && (
              <button
                type="button"
                onClick={async () => {
                  if (!user?.id) return;
                  await supabase
                    .from('notifications')
                    .update({ is_read: true })
                    .eq('user_id', user.id);
                  setNotifications((prev) => prev.map((n) => ({ ...n, is_read: true })));
                  refreshUnreadCount();
                }}
                className="text-xs font-medium text-[#1D4ED8] cursor-pointer"
              >
                Mark all read
              </button>
            )}
          </div>
          {notifications.length === 0 ? (
            <div className="p-10 text-center text-sm text-[#475569]">No notifications yet.</div>
          ) : (
            notifications.map((n) => (
              <div key={n.id} className="px-5 py-4">
                <p className="text-sm font-semibold text-[#0F1E36]">{n.title}</p>
                <p className="text-sm text-[#475569] mt-0.5">{n.message}</p>
                <p className="text-xs text-[#94A3B8] mt-1 tabular-nums">
                  {formatRelativeDate(n.created_at)}
                </p>
              </div>
            ))
          )}
        </div>
      )}

      {/* Post / Edit Job Modal */}
      {jobModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B1628]/50 p-4">
          <div className="bg-white border border-[#E2E8F0] rounded-xl max-w-2xl w-full max-h-[90vh] overflow-y-auto p-6">
            <div className="flex items-start justify-between gap-4">
              <h2 className="text-lg font-bold text-[#0F1E36]">
                {editingJobId ? 'Edit job listing' : 'Post a new opportunity'}
              </h2>
              <button
                type="button"
                onClick={() => setJobModalOpen(false)}
                className="text-[#64748B] hover:text-[#0F172A] p-1"
                aria-label="Close modal"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveJob} className="mt-5 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-[#475569] mb-1">Job title *</label>
                  <input
                    type="text"
                    required
                    value={jobForm.title}
                    onChange={(e) => setJobForm({ ...jobForm, title: e.target.value })}
                    placeholder="Senior Product Designer"
                    className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-lg focus:outline-none focus:border-[#1D4ED8]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#475569] mb-1">Company *</label>
                  <select
                    required
                    value={jobForm.company_id}
                    onChange={(e) => setJobForm({ ...jobForm, company_id: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-lg bg-white"
                  >
                    {companies.map((c) => (
                      <option key={c.id} value={c.id}>{c.name}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#475569] mb-1">Category</label>
                  <select
                    value={jobForm.category_id}
                    onChange={(e) => setJobForm({ ...jobForm, category_id: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-lg bg-white"
                  >
                    <option value="">Uncategorized</option>
                    {categories.map((c) => (
                      <option key={c.id} value={c.id}>{c.name}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#475569] mb-1">Type</label>
                  <select
                    value={jobForm.job_type}
                    onChange={(e) => setJobForm({ ...jobForm, job_type: e.target.value as JobType })}
                    className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-lg bg-white"
                  >
                    {(Object.keys(JOB_TYPE_LABELS) as JobType[]).map((t) => (
                      <option key={t} value={t}>{JOB_TYPE_LABELS[t]}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#475569] mb-1">Work mode</label>
                  <select
                    value={jobForm.work_mode}
                    onChange={(e) => setJobForm({ ...jobForm, work_mode: e.target.value as WorkMode })}
                    className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-lg bg-white"
                  >
                    {(Object.keys(WORK_MODE_LABELS) as WorkMode[]).map((m) => (
                      <option key={m} value={m}>{WORK_MODE_LABELS[m]}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#475569] mb-1">Experience</label>
                  <select
                    value={jobForm.experience_level}
                    onChange={(e) =>
                      setJobForm({ ...jobForm, experience_level: e.target.value as ExperienceLevel })
                    }
                    className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-lg bg-white"
                  >
                    {(Object.keys(EXPERIENCE_LABELS) as ExperienceLevel[]).map((l) => (
                      <option key={l} value={l}>{EXPERIENCE_LABELS[l]}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#475569] mb-1">Location</label>
                  <input
                    type="text"
                    value={jobForm.location}
                    onChange={(e) => setJobForm({ ...jobForm, location: e.target.value })}
                    placeholder="Remote / New York, NY"
                    className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-lg"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#475569] mb-1">Min salary</label>
                  <input
                    type="number"
                    min={0}
                    value={jobForm.salary_min}
                    onChange={(e) => setJobForm({ ...jobForm, salary_min: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-lg tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#475569] mb-1">Max salary</label>
                  <input
                    type="number"
                    min={0}
                    value={jobForm.salary_max}
                    onChange={(e) => setJobForm({ ...jobForm, salary_max: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-lg tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#475569] mb-1">Currency</label>
                  <input
                    type="text"
                    maxLength={3}
                    value={jobForm.salary_currency}
                    onChange={(e) =>
                      setJobForm({ ...jobForm, salary_currency: e.target.value.toUpperCase() })
                    }
                    className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-lg uppercase"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#475569] mb-1">Period</label>
                  <select
                    value={jobForm.salary_period}
                    onChange={(e) =>
                      setJobForm({ ...jobForm, salary_period: e.target.value as SalaryPeriod })
                    }
                    className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-lg bg-white"
                  >
                    <option value="year">Per year</option>
                    <option value="month">Per month</option>
                    <option value="hour">Per hour</option>
                    <option value="project">Per project</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-[#475569] mb-1">Skills (comma-separated)</label>
                  <input
                    type="text"
                    value={jobForm.skills}
                    onChange={(e) => setJobForm({ ...jobForm, skills: e.target.value })}
                    placeholder="React, TypeScript, PostgreSQL"
                    className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#475569] mb-1">Application deadline</label>
                  <input
                    type="date"
                    value={jobForm.application_deadline}
                    onChange={(e) => setJobForm({ ...jobForm, application_deadline: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-lg"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#475569] mb-1">Role description *</label>
                <textarea
                  required
                  rows={4}
                  value={jobForm.description}
                  onChange={(e) => setJobForm({ ...jobForm, description: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-lg"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#475569] mb-1">Requirements</label>
                <textarea
                  rows={3}
                  value={jobForm.requirements}
                  onChange={(e) => setJobForm({ ...jobForm, requirements: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-lg"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#475569] mb-1">Benefits</label>
                <textarea
                  rows={2}
                  value={jobForm.benefits}
                  onChange={(e) => setJobForm({ ...jobForm, benefits: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-lg"
                />
              </div>

              <div className="flex justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setJobModalOpen(false)}
                  className="px-4 py-2 text-sm text-[#475569] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingJob}
                  className="px-5 py-2 text-sm font-medium text-white bg-[#1D4ED8] hover:bg-[#1E40AF] disabled:opacity-60 rounded-lg cursor-pointer"
                >
                  {savingJob ? 'Saving…' : editingJobId ? 'Save changes' : 'Submit for approval'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </DashboardShell>
  );
}
