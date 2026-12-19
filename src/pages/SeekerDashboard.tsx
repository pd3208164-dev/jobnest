import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  LayoutDashboard,
  FileText,
  Bookmark,
  User,
  Bell,
  Upload,
  ExternalLink,
  Trash2,
  Check,
} from 'lucide-react';
import { DashboardShell } from '../components/DashboardShell';
import type { DashboardNavItem } from '../components/DashboardShell';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../components/Toast';
import {
  supabase,
  formatRelativeDate,
  formatSalary,
  getSafeExternalUrl,
  isSchemaMissingError,
} from '../lib/supabase';
import type { Application, Notification, SavedJob } from '../types/database';
import {
  APPLICATION_STATUS_LABELS,
  JOB_TYPE_LABELS,
  WORK_MODE_LABELS,
} from '../types/database';

export function SeekerDashboard() {
  const {
    user,
    profile,
    refreshProfile,
    unreadNotifications,
    refreshUnreadCount,
    setSchemaMissing,
  } = useAuth();
  const { showToast } = useToast();

  const [tab, setTab] = useState('overview');
  const [applications, setApplications] = useState<Application[]>([]);
  const [savedJobs, setSavedJobs] = useState<SavedJob[]>([]);
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [loading, setLoading] = useState(true);

  // Profile form state
  const [fullName, setFullName] = useState('');
  const [headline, setHeadline] = useState('');
  const [location, setLocation] = useState('');
  const [phone, setPhone] = useState('');
  const [skillsText, setSkillsText] = useState('');
  const [experienceYears, setExperienceYears] = useState(0);
  const [education, setEducation] = useState('');
  const [portfolioUrl, setPortfolioUrl] = useState('');
  const [linkedinUrl, setLinkedinUrl] = useState('');
  const [bio, setBio] = useState('');
  const [savingProfile, setSavingProfile] = useState(false);
  const [uploadingResume, setUploadingResume] = useState(false);

  const loadData = useCallback(async () => {
    if (!user?.id) return;
    setLoading(true);
    const [appsRes, savedRes, notifRes] = await Promise.all([
      supabase
        .from('applications')
        .select('*, job:jobs(*, company:companies(*))')
        .eq('applicant_id', user.id)
        .order('created_at', { ascending: false }),
      supabase
        .from('saved_jobs')
        .select('*, job:jobs(*, company:companies(*), category:job_categories(*))')
        .eq('user_id', user.id)
        .order('created_at', { ascending: false }),
      supabase
        .from('notifications')
        .select('*')
        .eq('user_id', user.id)
        .order('created_at', { ascending: false })
        .limit(50),
    ]);

    if (
      (appsRes.error && isSchemaMissingError(appsRes.error)) ||
      (savedRes.error && isSchemaMissingError(savedRes.error))
    ) {
      setSchemaMissing(true);
    } else {
      setSchemaMissing(false);
    }

    setApplications((appsRes.data as Application[]) || []);
    setSavedJobs((savedRes.data as SavedJob[]) || []);
    setNotifications((notifRes.data as Notification[]) || []);
    refreshUnreadCount();
    setLoading(false);
  }, [user?.id, refreshUnreadCount, setSchemaMissing]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  useEffect(() => {
    if (profile) {
      setFullName(profile.full_name || '');
      setHeadline(profile.headline || '');
      setLocation(profile.location || '');
      setPhone(profile.phone || '');
      setSkillsText((profile.skills || []).join(', '));
      setExperienceYears(profile.experience_years || 0);
      setEducation(profile.education || '');
      setPortfolioUrl(profile.portfolio_url || '');
      setLinkedinUrl(profile.linkedin_url || '');
      setBio(profile.bio || '');
    }
  }, [profile]);

  const handleWithdraw = async (appId: string) => {
    const { error } = await supabase
      .from('applications')
      .update({ status: 'withdrawn' })
      .eq('id', appId);
    if (error) showToast(error.message, 'error');
    else {
      showToast('Application withdrawn.', 'info');
      loadData();
    }
  };

  const handleRemoveSaved = async (savedId: string) => {
    const { error } = await supabase.from('saved_jobs').delete().eq('id', savedId);
    if (error) showToast(error.message, 'error');
    else {
      setSavedJobs((prev) => prev.filter((s) => s.id !== savedId));
      showToast('Removed from saved jobs.', 'info');
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user?.id) return;

    const safePortfolio = portfolioUrl.trim() ? getSafeExternalUrl(portfolioUrl) : null;
    const safeLinkedin = linkedinUrl.trim() ? getSafeExternalUrl(linkedinUrl) : null;
    if (portfolioUrl.trim() && !safePortfolio) {
      showToast('Enter a valid http/https portfolio URL.', 'error');
      return;
    }
    if (linkedinUrl.trim() && !safeLinkedin) {
      showToast('Enter a valid http/https LinkedIn URL.', 'error');
      return;
    }

    setSavingProfile(true);
    const skills = skillsText
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);

    const { error } = await supabase
      .from('profiles')
      .update({
        full_name: fullName.trim(),
        headline: headline.trim() || null,
        location: location.trim() || null,
        phone: phone.trim() || null,
        skills,
        experience_years: Number(experienceYears) || 0,
        education: education.trim() || null,
        portfolio_url: safePortfolio,
        linkedin_url: safeLinkedin,
        bio: bio.trim() || null,
      })
      .eq('id', user.id);

    setSavingProfile(false);
    if (error) showToast(error.message, 'error');
    else {
      await refreshProfile();
      showToast('Profile updated.', 'success');
    }
  };

  const handleResumeUpload = async (file?: File | null) => {
    if (!file || !user?.id) return;
    if (file.size > 5 * 1024 * 1024) {
      showToast('Resume must be under 5 MB.', 'error');
      return;
    }
    setUploadingResume(true);
    const path = `${user.id}/${Date.now()}_${file.name.replace(/[^a-zA-Z0-9._-]/g, '_')}`;
    const { error: uploadErr } = await supabase.storage
      .from('resumes')
      .upload(path, file, { upsert: true });

    if (uploadErr) {
      showToast(`Upload failed: ${uploadErr.message}`, 'error');
      setUploadingResume(false);
      return;
    }

    const { error: dbErr } = await supabase
      .from('profiles')
      .update({ resume_url: path, resume_filename: file.name })
      .eq('id', user.id);

    setUploadingResume(false);
    if (dbErr) showToast(dbErr.message, 'error');
    else {
      await refreshProfile();
      showToast('Resume uploaded securely.', 'success');
    }
  };

  const handleOpenResume = async () => {
    if (!profile?.resume_url) return;
    const { data, error } = await supabase.storage
      .from('resumes')
      .createSignedUrl(profile.resume_url, 120);
    if (error || !data?.signedUrl) {
      showToast(error?.message || 'Could not generate resume link.', 'error');
      return;
    }
    const a = document.createElement('a');
    a.href = data.signedUrl;
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    a.click();
  };

  const handleMarkAllRead = async () => {
    if (!user?.id) return;
    const { error } = await supabase
      .from('notifications')
      .update({ is_read: true })
      .eq('user_id', user.id)
      .eq('is_read', false);
    if (error) showToast(error.message, 'error');
    else {
      setNotifications((prev) => prev.map((n) => ({ ...n, is_read: true })));
      refreshUnreadCount();
    }
  };

  const handleDeleteNotification = async (id: string) => {
    const { error } = await supabase.from('notifications').delete().eq('id', id);
    if (!error) {
      setNotifications((prev) => prev.filter((n) => n.id !== id));
      refreshUnreadCount();
    }
  };

  const shortlistedCount = applications.filter((a) =>
    ['shortlisted', 'interview', 'hired'].includes(a.status)
  ).length;

  const navItems: DashboardNavItem[] = [
    { id: 'overview', label: 'Overview', icon: LayoutDashboard },
    { id: 'applications', label: 'Applications', icon: FileText, badge: applications.length },
    { id: 'saved', label: 'Saved Jobs', icon: Bookmark, badge: savedJobs.length },
    { id: 'profile', label: 'Profile & Resume', icon: User },
    { id: 'notifications', label: 'Notifications', icon: Bell, badge: unreadNotifications },
  ];

  const statusColor = (status: string) => {
    if (['shortlisted', 'interview', 'hired'].includes(status)) return 'text-[#0D9488]';
    if (['rejected', 'withdrawn'].includes(status)) return 'text-red-700';
    if (status === 'reviewed') return 'text-[#1D4ED8]';
    return 'text-[#475569]';
  };

  return (
    <DashboardShell
      workspaceLabel="Candidate Workspace"
      navItems={navItems}
      activeTab={tab}
      onSelectTab={setTab}
      headerAction={
        <Link
          to="/jobs"
          className="px-4 py-2 text-sm font-medium text-white bg-[#1D4ED8] hover:bg-[#1E40AF] rounded-lg transition-colors whitespace-nowrap"
        >
          Find jobs
        </Link>
      }
    >
      {tab === 'overview' && (
        <div className="space-y-8">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white border border-[#E2E8F0] rounded-lg p-5">
              <p className="text-xs text-[#64748B]">Applications sent</p>
              <p className="mt-2 text-2xl font-bold text-[#0F1E36] tabular-nums">
                {applications.length}
              </p>
            </div>
            <div className="bg-white border border-[#E2E8F0] rounded-lg p-5">
              <p className="text-xs text-[#64748B]">Shortlisted / Interview</p>
              <p className="mt-2 text-2xl font-bold text-[#0D9488] tabular-nums">
                {shortlistedCount}
              </p>
            </div>
            <div className="bg-white border border-[#E2E8F0] rounded-lg p-5">
              <p className="text-xs text-[#64748B]">Saved listings</p>
              <p className="mt-2 text-2xl font-bold text-[#0F1E36] tabular-nums">
                {savedJobs.length}
              </p>
            </div>
            <div className="bg-white border border-[#E2E8F0] rounded-lg p-5">
              <p className="text-xs text-[#64748B]">Resume status</p>
              <p className="mt-2 text-base font-semibold text-[#0F1E36]">
                {profile?.resume_filename ? 'Uploaded' : 'Missing'}
              </p>
            </div>
          </div>

          <section className="bg-white border border-[#E2E8F0] rounded-lg overflow-hidden">
            <div className="px-5 py-4 border-b border-[#E2E8F0] flex items-center justify-between">
              <h2 className="text-base font-semibold text-[#0F1E36]">Recent applications</h2>
              <button
                type="button"
                onClick={() => setTab('applications')}
                className="text-sm text-[#1D4ED8] hover:text-[#1E40AF] cursor-pointer"
              >
                View all
              </button>
            </div>
            {loading ? (
              <div className="p-8 text-sm text-[#64748B]">Loading applications…</div>
            ) : applications.length === 0 ? (
              <div className="p-10 text-center">
                <p className="text-sm text-[#475569]">
                  You have not applied to any opportunities yet.
                </p>
                <Link
                  to="/jobs"
                  className="mt-4 inline-flex px-4 py-2 text-sm font-medium text-white bg-[#1D4ED8] rounded-lg"
                >
                  Explore open roles
                </Link>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm text-left">
                  <thead className="bg-[#F8FAFC] text-xs text-[#64748B] border-b border-[#E2E8F0]">
                    <tr>
                      <th className="py-3 px-5 font-medium">Role</th>
                      <th className="py-3 px-5 font-medium">Company</th>
                      <th className="py-3 px-5 font-medium">Applied</th>
                      <th className="py-3 px-5 font-medium">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#F1F5F9]">
                    {applications.slice(0, 5).map((app) => (
                      <tr key={app.id} className="hover:bg-[#F8FAFC]">
                        <td className="py-3.5 px-5 font-medium text-[#0F172A]">
                          <Link to={`/jobs/${app.job_id}`} className="hover:text-[#1D4ED8]">
                            {app.job?.title || 'Opportunity'}
                          </Link>
                        </td>
                        <td className="py-3.5 px-5 text-[#475569]">
                          {app.job?.company?.name || '—'}
                        </td>
                        <td className="py-3.5 px-5 text-[#64748B] tabular-nums">
                          {formatRelativeDate(app.created_at)}
                        </td>
                        <td className={`py-3.5 px-5 font-medium ${statusColor(app.status)}`}>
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

      {tab === 'applications' && (
        <div className="bg-white border border-[#E2E8F0] rounded-lg overflow-hidden">
          <div className="px-5 py-4 border-b border-[#E2E8F0]">
            <h2 className="text-base font-semibold text-[#0F1E36]">My applications</h2>
          </div>
          {applications.length === 0 ? (
            <div className="p-10 text-center text-sm text-[#475569]">
              No applications submitted yet.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead className="bg-[#F8FAFC] text-xs text-[#64748B] border-b border-[#E2E8F0]">
                  <tr>
                    <th className="py-3 px-5 font-medium">Role</th>
                    <th className="py-3 px-5 font-medium">Company</th>
                    <th className="py-3 px-5 font-medium">Submitted</th>
                    <th className="py-3 px-5 font-medium">Status</th>
                    <th className="py-3 px-5 font-medium text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F1F5F9]">
                  {applications.map((app) => (
                    <tr key={app.id} className="hover:bg-[#F8FAFC]">
                      <td className="py-3.5 px-5 font-medium text-[#0F172A]">
                        <Link to={`/jobs/${app.job_id}`} className="hover:text-[#1D4ED8]">
                          {app.job?.title || 'Opportunity'}
                        </Link>
                      </td>
                      <td className="py-3.5 px-5 text-[#475569]">
                        {app.job?.company?.name || '—'}
                      </td>
                      <td className="py-3.5 px-5 text-[#64748B] tabular-nums">
                        {formatRelativeDate(app.created_at)}
                      </td>
                      <td className={`py-3.5 px-5 font-medium ${statusColor(app.status)}`}>
                        {APPLICATION_STATUS_LABELS[app.status]}
                      </td>
                      <td className="py-3.5 px-5 text-right">
                        {app.status === 'submitted' ? (
                          <button
                            type="button"
                            onClick={() => handleWithdraw(app.id)}
                            className="text-xs font-medium text-red-700 hover:underline cursor-pointer"
                          >
                            Withdraw
                          </button>
                        ) : (
                          <span className="text-xs text-[#94A3B8]">—</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {tab === 'saved' && (
        <div>
          {savedJobs.length === 0 ? (
            <div className="bg-white border border-[#E2E8F0] rounded-lg p-12 text-center">
              <Bookmark className="w-8 h-8 text-[#94A3B8] mx-auto" />
              <p className="mt-3 text-sm text-[#475569]">
                No saved listings yet. Bookmark roles while browsing to compare them here.
              </p>
              <Link
                to="/jobs"
                className="mt-5 inline-flex px-4 py-2 text-sm font-medium text-white bg-[#1D4ED8] rounded-lg"
              >
                Browse jobs
              </Link>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              {savedJobs.map((item) => {
                const job = item.job;
                if (!job) return null;
                return (
                  <div
                    key={item.id}
                    className="bg-white border border-[#E2E8F0] rounded-lg p-5 flex flex-col justify-between"
                  >
                    <div>
                      <p className="text-xs text-[#64748B]">{job.company?.name || 'Company'}</p>
                      <Link to={`/jobs/${job.id}`}>
                        <h3 className="mt-1 text-base font-semibold text-[#0F1E36] hover:text-[#1D4ED8]">
                          {job.title}
                        </h3>
                      </Link>
                      <p className="mt-1.5 text-xs text-[#475569]">
                        {JOB_TYPE_LABELS[job.job_type]} · {WORK_MODE_LABELS[job.work_mode]} · {job.location}
                      </p>
                    </div>
                    <div className="mt-4 pt-4 border-t border-[#F1F5F9] flex items-center justify-between gap-3">
                      <span className="text-sm font-semibold text-[#0F1E36] tabular-nums">
                        {formatSalary(job.salary_min, job.salary_max, job.salary_currency, job.salary_period)}
                      </span>
                      <div className="flex items-center gap-3">
                        <button
                          type="button"
                          onClick={() => handleRemoveSaved(item.id)}
                          className="text-xs text-[#64748B] hover:text-red-700 cursor-pointer"
                        >
                          Remove
                        </button>
                        <Link
                          to={`/jobs/${job.id}`}
                          className="text-xs font-medium text-[#1D4ED8] hover:text-[#1E40AF]"
                        >
                          Apply
                        </Link>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {tab === 'profile' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <form
            onSubmit={handleSaveProfile}
            className="lg:col-span-8 bg-white border border-[#E2E8F0] rounded-lg p-6 space-y-4"
          >
            <h2 className="text-base font-semibold text-[#0F1E36]">Personal profile</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-[#475569] mb-1">Full name</label>
                <input
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-lg focus:outline-none focus:border-[#1D4ED8]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#475569] mb-1">Headline</label>
                <input
                  type="text"
                  value={headline}
                  onChange={(e) => setHeadline(e.target.value)}
                  placeholder="Frontend Developer · React & TypeScript"
                  className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-lg focus:outline-none focus:border-[#1D4ED8]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#475569] mb-1">Location</label>
                <input
                  type="text"
                  value={location}
                  onChange={(e) => setLocation(e.target.value)}
                  placeholder="City, Country"
                  className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-lg focus:outline-none focus:border-[#1D4ED8]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#475569] mb-1">Phone</label>
                <input
                  type="text"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-lg focus:outline-none focus:border-[#1D4ED8]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#475569] mb-1">Years of experience</label>
                <input
                  type="number"
                  min={0}
                  max={60}
                  value={experienceYears}
                  onChange={(e) => setExperienceYears(Number(e.target.value))}
                  className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-lg focus:outline-none focus:border-[#1D4ED8] tabular-nums"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#475569] mb-1">Education</label>
                <input
                  type="text"
                  value={education}
                  onChange={(e) => setEducation(e.target.value)}
                  placeholder="B.S. Computer Science"
                  className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-lg focus:outline-none focus:border-[#1D4ED8]"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#475569] mb-1">
                Skills (comma-separated)
              </label>
              <input
                type="text"
                value={skillsText}
                onChange={(e) => setSkillsText(e.target.value)}
                placeholder="TypeScript, React, SQL, Figma"
                className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-lg focus:outline-none focus:border-[#1D4ED8]"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-[#475569] mb-1">Portfolio URL</label>
                <input
                  type="url"
                  value={portfolioUrl}
                  onChange={(e) => setPortfolioUrl(e.target.value)}
                  placeholder="https://..."
                  className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-lg focus:outline-none focus:border-[#1D4ED8]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#475569] mb-1">LinkedIn URL</label>
                <input
                  type="url"
                  value={linkedinUrl}
                  onChange={(e) => setLinkedinUrl(e.target.value)}
                  placeholder="https://linkedin.com/in/..."
                  className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-lg focus:outline-none focus:border-[#1D4ED8]"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#475569] mb-1">Summary</label>
              <textarea
                rows={4}
                value={bio}
                onChange={(e) => setBio(e.target.value)}
                placeholder="Highlight your background and what roles you are targeting…"
                className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-lg focus:outline-none focus:border-[#1D4ED8]"
              />
            </div>

            <button
              type="submit"
              disabled={savingProfile}
              className="px-5 py-2.5 text-sm font-medium text-white bg-[#1D4ED8] hover:bg-[#1E40AF] disabled:opacity-60 rounded-lg cursor-pointer"
            >
              {savingProfile ? 'Saving…' : 'Save profile'}
            </button>
          </form>

          <div className="lg:col-span-4 space-y-6">
            <div className="bg-white border border-[#E2E8F0] rounded-lg p-6">
              <h2 className="text-base font-semibold text-[#0F1E36]">Resume document</h2>
              <p className="mt-1.5 text-xs text-[#475569] leading-relaxed">
                Upload a PDF, DOC, or DOCX (max 5 MB). Your file is stored privately
                and shared only with recruiters for roles you apply to.
              </p>

              {profile?.resume_filename && (
                <div className="mt-4 p-3 bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg flex items-center justify-between gap-2">
                  <span className="text-xs font-medium text-[#0F172A] truncate">
                    {profile.resume_filename}
                  </span>
                  <button
                    type="button"
                    onClick={handleOpenResume}
                    className="inline-flex items-center gap-1 text-xs font-medium text-[#1D4ED8] hover:text-[#1E40AF] shrink-0 cursor-pointer"
                  >
                    Open
                    <ExternalLink className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}

              <label className="mt-4 flex items-center justify-center gap-2 border border-dashed border-[#CBD5E1] hover:border-[#1D4ED8] rounded-lg p-4 text-sm text-[#475569] cursor-pointer bg-[#F8FAFC] transition-colors">
                <Upload className="w-4 h-4 text-[#1D4ED8]" />
                <span>{uploadingResume ? 'Uploading…' : 'Upload new resume'}</span>
                <input
                  type="file"
                  accept=".pdf,.doc,.docx"
                  disabled={uploadingResume}
                  className="hidden"
                  onChange={(e) => handleResumeUpload(e.target.files?.[0])}
                />
              </label>
            </div>
          </div>
        </div>
      )}

      {tab === 'notifications' && (
        <div className="bg-white border border-[#E2E8F0] rounded-lg overflow-hidden">
          <div className="px-5 py-4 border-b border-[#E2E8F0] flex items-center justify-between">
            <h2 className="text-base font-semibold text-[#0F1E36]">Notifications</h2>
            {unreadNotifications > 0 && (
              <button
                type="button"
                onClick={handleMarkAllRead}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-[#1D4ED8] hover:text-[#1E40AF] cursor-pointer"
              >
                <Check className="w-3.5 h-3.5" />
                Mark all read
              </button>
            )}
          </div>
          {notifications.length === 0 ? (
            <div className="p-10 text-center text-sm text-[#475569]">
              No notifications yet.
            </div>
          ) : (
            <ul className="divide-y divide-[#F1F5F9]">
              {notifications.map((n) => (
                <li
                  key={n.id}
                  className={`px-5 py-4 flex items-start justify-between gap-4 ${
                    !n.is_read ? 'bg-[#EFF6FF]/40' : ''
                  }`}
                >
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-[#0F1E36]">{n.title}</p>
                    <p className="text-sm text-[#475569] mt-0.5">{n.message}</p>
                    <p className="text-xs text-[#94A3B8] mt-1 tabular-nums">
                      {formatRelativeDate(n.created_at)}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleDeleteNotification(n.id)}
                    aria-label="Delete notification"
                    className="text-[#94A3B8] hover:text-red-700 p-1 cursor-pointer shrink-0"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </DashboardShell>
  );
}
