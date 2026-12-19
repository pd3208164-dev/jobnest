import React, { useCallback, useEffect, useState } from 'react';
import {
  LayoutDashboard,
  Briefcase,
  Users,
  Building2,
  Tags,
  Flag,
  Mail,
  Trash2,
} from 'lucide-react';
import { DashboardShell } from '../components/DashboardShell';
import type { DashboardNavItem } from '../components/DashboardShell';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../components/Toast';
import {
  supabase,
  formatRelativeDate,
  isSchemaMissingError,
  slugify,
} from '../lib/supabase';
import type {
  Company,
  ContactMessage,
  Job,
  JobCategory,
  JobStatus,
  Profile,
  Report,
  ReportStatus,
  UserRole,
} from '../types/database';
import {
  JOB_STATUS_LABELS,
  JOB_TYPE_LABELS,
  REPORT_STATUS_LABELS,
} from '../types/database';

export function AdminDashboard() {
  const { setSchemaMissing } = useAuth();
  const { showToast } = useToast();

  const [tab, setTab] = useState('overview');
  const [jobs, setJobs] = useState<Job[]>([]);
  const [users, setUsers] = useState<Profile[]>([]);
  const [companies, setCompanies] = useState<Company[]>([]);
  const [categories, setCategories] = useState<JobCategory[]>([]);
  const [reports, setReports] = useState<Report[]>([]);
  const [messages, setMessages] = useState<ContactMessage[]>([]);
  const [loading, setLoading] = useState(true);

  // Category creation state
  const [newCatName, setNewCatName] = useState('');
  const [newCatDesc, setNewCatDesc] = useState('');
  const [addingCat, setAddingCat] = useState(false);

  // Job filter
  const [jobStatusFilter, setJobStatusFilter] = useState<string>('all');

  const loadData = useCallback(async () => {
    setLoading(true);
    const [jobsRes, usersRes, compRes, catsRes, repsRes, msgsRes] = await Promise.all([
      supabase
        .from('jobs')
        .select('*, company:companies(*), category:job_categories(*)')
        .order('created_at', { ascending: false }),
      supabase.from('profiles').select('*').order('created_at', { ascending: false }),
      supabase.from('companies').select('*').order('created_at', { ascending: false }),
      supabase.from('job_categories').select('*').order('name'),
      supabase
        .from('reports')
        .select('*, job:jobs(id, title, status), reporter:profiles(full_name, email)')
        .order('created_at', { ascending: false }),
      supabase.from('contact_messages').select('*').order('created_at', { ascending: false }),
    ]);

    if (
      (jobsRes.error && isSchemaMissingError(jobsRes.error)) ||
      (usersRes.error && isSchemaMissingError(usersRes.error))
    ) {
      setSchemaMissing(true);
    } else {
      setSchemaMissing(false);
    }

    setJobs((jobsRes.data as Job[]) || []);
    setUsers((usersRes.data as Profile[]) || []);
    setCompanies((compRes.data as Company[]) || []);
    setCategories((catsRes.data as JobCategory[]) || []);
    setReports((repsRes.data as Report[]) || []);
    setMessages((msgsRes.data as ContactMessage[]) || []);
    setLoading(false);
  }, [setSchemaMissing]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleModerateJob = async (job: Job, status: JobStatus) => {
    const { error } = await supabase
      .from('jobs')
      .update({ status })
      .eq('id', job.id);
    if (error) {
      showToast(error.message, 'error');
      return;
    }

    await supabase.from('notifications').insert({
      user_id: job.recruiter_id,
      title: `Listing ${JOB_STATUS_LABELS[status].toLowerCase()}`,
      message: `Your job listing "${job.title}" is now marked as ${JOB_STATUS_LABELS[status]}.`,
      link: '/dashboard/recruiter',
    });

    setJobs((prev) => prev.map((j) => (j.id === job.id ? { ...j, status } : j)));
    showToast(`Listing marked as ${JOB_STATUS_LABELS[status]}.`, 'success');
  };

  const handleDeleteJob = async (id: string) => {
    const { error } = await supabase.from('jobs').delete().eq('id', id);
    if (error) showToast(error.message, 'error');
    else {
      setJobs((prev) => prev.filter((j) => j.id !== id));
      showToast('Listing removed.', 'info');
    }
  };

  const handleUpdateUserRole = async (profile: Profile, role: UserRole) => {
    const { error } = await supabase
      .from('profiles')
      .update({ role })
      .eq('id', profile.id);
    if (error) showToast(error.message, 'error');
    else {
      setUsers((prev) => prev.map((u) => (u.id === profile.id ? { ...u, role } : u)));
      showToast('User role updated.', 'success');
    }
  };

  const handleToggleUserActive = async (profile: Profile) => {
    const next = !profile.is_active;
    const { error } = await supabase
      .from('profiles')
      .update({ is_active: next })
      .eq('id', profile.id);
    if (error) showToast(error.message, 'error');
    else {
      setUsers((prev) =>
        prev.map((u) => (u.id === profile.id ? { ...u, is_active: next } : u))
      );
      showToast(next ? 'User reactivated.' : 'User suspended.', 'info');
    }
  };

  const handleToggleCompanyVerified = async (company: Company) => {
    const next = !company.is_verified;
    const { error } = await supabase
      .from('companies')
      .update({ is_verified: next })
      .eq('id', company.id);
    if (error) showToast(error.message, 'error');
    else {
      setCompanies((prev) =>
        prev.map((c) => (c.id === company.id ? { ...c, is_verified: next } : c))
      );
      showToast(next ? 'Company verified.' : 'Verification removed.', 'success');
    }
  };

  const handleAddCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCatName.trim()) return;
    setAddingCat(true);
    const { data, error } = await supabase
      .from('job_categories')
      .insert({
        name: newCatName.trim(),
        slug: slugify(newCatName),
        description: newCatDesc.trim() || null,
      })
      .select()
      .single();
    setAddingCat(false);

    if (error) showToast(error.message, 'error');
    else {
      setCategories((prev) => [...prev, data as JobCategory].sort((a, b) => a.name.localeCompare(b.name)));
      setNewCatName('');
      setNewCatDesc('');
      showToast('Category added.', 'success');
    }
  };

  const handleDeleteCategory = async (id: string) => {
    const { error } = await supabase.from('job_categories').delete().eq('id', id);
    if (error) showToast(error.message, 'error');
    else {
      setCategories((prev) => prev.filter((c) => c.id !== id));
      showToast('Category deleted.', 'info');
    }
  };

  const handleUpdateReport = async (id: string, status: ReportStatus) => {
    const { error } = await supabase.from('reports').update({ status }).eq('id', id);
    if (error) showToast(error.message, 'error');
    else {
      setReports((prev) => prev.map((r) => (r.id === id ? { ...r, status } : r)));
      showToast('Report status updated.', 'success');
    }
  };

  const handleUpdateMessageStatus = async (id: string, status: 'new' | 'read' | 'replied') => {
    const { error } = await supabase
      .from('contact_messages')
      .update({ status })
      .eq('id', id);
    if (error) showToast(error.message, 'error');
    else {
      setMessages((prev) => prev.map((m) => (m.id === id ? { ...m, status } : m)));
    }
  };

  const pendingJobs = jobs.filter((j) => j.status === 'pending');
  const openReports = reports.filter((r) => r.status === 'open');
  const newMessages = messages.filter((m) => m.status === 'new');

  const navItems: DashboardNavItem[] = [
    { id: 'overview', label: 'Overview', icon: LayoutDashboard },
    { id: 'jobs', label: 'Listings Queue', icon: Briefcase, badge: pendingJobs.length },
    { id: 'users', label: 'Users', icon: Users },
    { id: 'companies', label: 'Companies', icon: Building2 },
    { id: 'categories', label: 'Categories', icon: Tags },
    { id: 'reports', label: 'Reports', icon: Flag, badge: openReports.length },
    { id: 'messages', label: 'Contact Inbox', icon: Mail, badge: newMessages.length },
  ];

  const displayedJobs =
    jobStatusFilter === 'all' ? jobs : jobs.filter((j) => j.status === jobStatusFilter);

  return (
    <DashboardShell
      workspaceLabel="Admin Console"
      navItems={navItems}
      activeTab={tab}
      onSelectTab={setTab}
    >
      {tab === 'overview' && (
        <div className="space-y-8">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white border border-[#E2E8F0] rounded-lg p-5">
              <p className="text-xs text-[#64748B]">Registered users</p>
              <p className="mt-2 text-2xl font-bold text-[#0F1E36] tabular-nums">{users.length}</p>
            </div>
            <div className="bg-white border border-[#E2E8F0] rounded-lg p-5">
              <p className="text-xs text-[#64748B]">Pending approvals</p>
              <p className="mt-2 text-2xl font-bold text-amber-700 tabular-nums">
                {pendingJobs.length}
              </p>
            </div>
            <div className="bg-white border border-[#E2E8F0] rounded-lg p-5">
              <p className="text-xs text-[#64748B]">Companies</p>
              <p className="mt-2 text-2xl font-bold text-[#0F1E36] tabular-nums">{companies.length}</p>
            </div>
            <div className="bg-white border border-[#E2E8F0] rounded-lg p-5">
              <p className="text-xs text-[#64748B]">Open reports</p>
              <p className="mt-2 text-2xl font-bold text-red-700 tabular-nums">{openReports.length}</p>
            </div>
          </div>

          <section className="bg-white border border-[#E2E8F0] rounded-lg overflow-hidden">
            <div className="px-5 py-4 border-b border-[#E2E8F0] flex items-center justify-between">
              <h2 className="text-base font-semibold text-[#0F1E36]">Listings awaiting review</h2>
              <button
                type="button"
                onClick={() => setTab('jobs')}
                className="text-sm text-[#1D4ED8] cursor-pointer"
              >
                Open queue
              </button>
            </div>
            {loading ? (
              <div className="p-8 text-sm text-[#64748B]">Loading moderation queue…</div>
            ) : pendingJobs.length === 0 ? (
              <div className="p-8 text-center text-sm text-[#475569]">
                All submitted listings have been reviewed.
              </div>
            ) : (
              <div className="divide-y divide-[#F1F5F9]">
                {pendingJobs.slice(0, 5).map((job) => (
                  <div
                    key={job.id}
                    className="px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div>
                      <p className="text-sm font-semibold text-[#0F1E36]">{job.title}</p>
                      <p className="text-xs text-[#64748B]">
                        {job.company?.name} · {JOB_TYPE_LABELS[job.job_type]} · {formatRelativeDate(job.created_at)}
                      </p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleModerateJob(job, 'approved')}
                        className="px-3 py-1.5 text-xs font-medium text-white bg-[#0D9488] hover:bg-[#0F766E] rounded-md cursor-pointer"
                      >
                        Approve
                      </button>
                      <button
                        type="button"
                        onClick={() => handleModerateJob(job, 'rejected')}
                        className="px-3 py-1.5 text-xs font-medium text-red-700 bg-red-50 hover:bg-red-100 rounded-md cursor-pointer"
                      >
                        Reject
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}

      {tab === 'jobs' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-1 p-1 bg-[#F1F5F9] rounded-lg w-fit">
            {(['all', 'pending', 'approved', 'rejected', 'closed'] as const).map((status) => (
              <button
                key={status}
                type="button"
                onClick={() => setJobStatusFilter(status)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md cursor-pointer capitalize ${
                  jobStatusFilter === status
                    ? 'bg-white text-[#0F1E36] shadow-sm'
                    : 'text-[#475569] hover:text-[#0F1E36]'
                }`}
              >
                {status}
              </button>
            ))}
          </div>

          <div className="bg-white border border-[#E2E8F0] rounded-lg overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-[#F8FAFC] text-xs text-[#64748B] border-b border-[#E2E8F0]">
                <tr>
                  <th className="py-3 px-5 font-medium">Listing</th>
                  <th className="py-3 px-5 font-medium">Type</th>
                  <th className="py-3 px-5 font-medium">Status</th>
                  <th className="py-3 px-5 font-medium text-right">Moderation</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F1F5F9]">
                {displayedJobs.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="py-10 text-center text-[#64748B]">
                      No listings in this status.
                    </td>
                  </tr>
                ) : (
                  displayedJobs.map((job) => (
                    <tr key={job.id}>
                      <td className="py-3.5 px-5 font-medium text-[#0F172A]">
                        {job.title}
                        <p className="text-xs font-normal text-[#64748B]">
                          {job.company?.name} · {formatRelativeDate(job.created_at)}
                        </p>
                      </td>
                      <td className="py-3.5 px-5 text-[#475569]">{JOB_TYPE_LABELS[job.job_type]}</td>
                      <td className="py-3.5 px-5 font-medium text-[#0F1E36]">
                        {JOB_STATUS_LABELS[job.status]}
                      </td>
                      <td className="py-3.5 px-5">
                        <div className="flex items-center justify-end gap-3">
                          {job.status !== 'approved' && (
                            <button
                              type="button"
                              onClick={() => handleModerateJob(job, 'approved')}
                              className="text-xs font-medium text-[#0D9488] hover:underline cursor-pointer"
                            >
                              Approve
                            </button>
                          )}
                          {job.status !== 'rejected' && (
                            <button
                              type="button"
                              onClick={() => handleModerateJob(job, 'rejected')}
                              className="text-xs font-medium text-amber-700 hover:underline cursor-pointer"
                            >
                              Reject
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => handleDeleteJob(job.id)}
                            aria-label="Delete job"
                            className="text-[#94A3B8] hover:text-red-700 cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'users' && (
        <div className="bg-white border border-[#E2E8F0] rounded-lg overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-[#F8FAFC] text-xs text-[#64748B] border-b border-[#E2E8F0]">
              <tr>
                <th className="py-3 px-5 font-medium">Name</th>
                <th className="py-3 px-5 font-medium">Email</th>
                <th className="py-3 px-5 font-medium">Role</th>
                <th className="py-3 px-5 font-medium">Account</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F1F5F9]">
              {users.map((u) => (
                <tr key={u.id}>
                  <td className="py-3.5 px-5 font-medium text-[#0F172A]">{u.full_name || '—'}</td>
                  <td className="py-3.5 px-5 text-[#475569]">{u.email}</td>
                  <td className="py-3.5 px-5">
                    <select
                      value={u.role}
                      onChange={(e) => handleUpdateUserRole(u, e.target.value as UserRole)}
                      className="px-2.5 py-1 text-xs border border-[#CBD5E1] rounded-md bg-white"
                    >
                      <option value="job_seeker">Job Seeker</option>
                      <option value="recruiter">Recruiter</option>
                      <option value="admin">Admin</option>
                    </select>
                  </td>
                  <td className="py-3.5 px-5">
                    <button
                      type="button"
                      onClick={() => handleToggleUserActive(u)}
                      className={`text-xs font-medium cursor-pointer ${
                        u.is_active ? 'text-[#0D9488]' : 'text-red-700'
                      }`}
                    >
                      {u.is_active ? 'Active (suspend)' : 'Suspended (activate)'}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {tab === 'companies' && (
        <div className="bg-white border border-[#E2E8F0] rounded-lg overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-[#F8FAFC] text-xs text-[#64748B] border-b border-[#E2E8F0]">
              <tr>
                <th className="py-3 px-5 font-medium">Company</th>
                <th className="py-3 px-5 font-medium">Industry</th>
                <th className="py-3 px-5 font-medium">Verification</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F1F5F9]">
              {companies.map((c) => (
                <tr key={c.id}>
                  <td className="py-3.5 px-5 font-medium text-[#0F172A]">
                    {c.name}
                    <p className="text-xs font-normal text-[#64748B]">{c.headquarters || '—'}</p>
                  </td>
                  <td className="py-3.5 px-5 text-[#475569]">{c.industry || '—'}</td>
                  <td className="py-3.5 px-5">
                    <button
                      type="button"
                      onClick={() => handleToggleCompanyVerified(c)}
                      className={`text-xs font-medium cursor-pointer ${
                        c.is_verified ? 'text-[#0D9488]' : 'text-[#1D4ED8]'
                      }`}
                    >
                      {c.is_verified ? 'Verified (revoke)' : 'Mark as verified'}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {tab === 'categories' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <form
            onSubmit={handleAddCategory}
            className="lg:col-span-4 bg-white border border-[#E2E8F0] rounded-lg p-5 h-fit space-y-3"
          >
            <h2 className="text-base font-semibold text-[#0F1E36]">Add category</h2>
            <input
              type="text"
              required
              value={newCatName}
              onChange={(e) => setNewCatName(e.target.value)}
              placeholder="Category name"
              className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-lg"
            />
            <textarea
              rows={3}
              value={newCatDesc}
              onChange={(e) => setNewCatDesc(e.target.value)}
              placeholder="Short description (optional)"
              className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-lg"
            />
            <button
              type="submit"
              disabled={addingCat}
              className="w-full py-2 text-sm font-medium text-white bg-[#1D4ED8] hover:bg-[#1E40AF] rounded-lg cursor-pointer"
            >
              {addingCat ? 'Adding…' : 'Create category'}
            </button>
          </form>

          <div className="lg:col-span-8 bg-white border border-[#E2E8F0] rounded-lg divide-y divide-[#F1F5F9]">
            {categories.map((cat) => (
              <div key={cat.id} className="px-5 py-3.5 flex items-center justify-between gap-4">
                <div>
                  <p className="text-sm font-semibold text-[#0F1E36]">{cat.name}</p>
                  <p className="text-xs text-[#64748B]">{cat.description || cat.slug}</p>
                </div>
                <button
                  type="button"
                  onClick={() => handleDeleteCategory(cat.id)}
                  aria-label="Delete category"
                  className="text-[#94A3B8] hover:text-red-700 cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === 'reports' && (
        <div className="bg-white border border-[#E2E8F0] rounded-lg divide-y divide-[#F1F5F9]">
          {reports.length === 0 ? (
            <div className="p-10 text-center text-sm text-[#475569]">No reported listings.</div>
          ) : (
            reports.map((rep) => (
              <div key={rep.id} className="p-5 flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                <div>
                  <p className="text-sm font-semibold text-[#0F1E36]">
                    {rep.reason} · {rep.job?.title || 'Deleted job'}
                  </p>
                  <p className="text-xs text-[#64748B] mt-0.5">
                    Reported by {rep.reporter?.email || 'user'} · {formatRelativeDate(rep.created_at)}
                  </p>
                  {rep.details && (
                    <p className="text-sm text-[#334155] mt-2">{rep.details}</p>
                  )}
                </div>
                <select
                  value={rep.status}
                  onChange={(e) => handleUpdateReport(rep.id, e.target.value as ReportStatus)}
                  className="px-3 py-1.5 text-xs border border-[#CBD5E1] rounded-lg bg-white shrink-0"
                >
                  {(Object.keys(REPORT_STATUS_LABELS) as ReportStatus[]).map((s) => (
                    <option key={s} value={s}>{REPORT_STATUS_LABELS[s]}</option>
                  ))}
                </select>
              </div>
            ))
          )}
        </div>
      )}

      {tab === 'messages' && (
        <div className="bg-white border border-[#E2E8F0] rounded-lg divide-y divide-[#F1F5F9]">
          {messages.length === 0 ? (
            <div className="p-10 text-center text-sm text-[#475569]">No contact inquiries yet.</div>
          ) : (
            messages.map((m) => (
              <div key={m.id} className="p-5 flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                <div>
                  <p className="text-sm font-semibold text-[#0F1E36]">{m.subject}</p>
                  <p className="text-xs text-[#64748B]">
                    {m.name} ({m.email}) · {formatRelativeDate(m.created_at)}
                  </p>
                  <p className="text-sm text-[#334155] mt-2 whitespace-pre-line">{m.message}</p>
                </div>
                <select
                  value={m.status}
                  onChange={(e) =>
                    handleUpdateMessageStatus(m.id, e.target.value as 'new' | 'read' | 'replied')
                  }
                  className="px-3 py-1.5 text-xs border border-[#CBD5E1] rounded-lg bg-white shrink-0"
                >
                  <option value="new">New</option>
                  <option value="read">Read</option>
                  <option value="replied">Replied</option>
                </select>
              </div>
            ))
          )}
        </div>
      )}
    </DashboardShell>
  );
}
