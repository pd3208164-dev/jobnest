export type UserRole = 'job_seeker' | 'recruiter' | 'admin';

export type JobType =
  | 'full_time'
  | 'part_time'
  | 'internship'
  | 'freelance'
  | 'fresher'
  | 'contract';

export type WorkMode = 'onsite' | 'remote' | 'hybrid';

export type ExperienceLevel = 'entry' | 'fresher' | 'mid' | 'senior' | 'lead';

export type JobStatus = 'pending' | 'approved' | 'rejected' | 'closed';

export type ApplicationStatus =
  | 'submitted'
  | 'reviewed'
  | 'shortlisted'
  | 'interview'
  | 'rejected'
  | 'hired'
  | 'withdrawn';

export type ReportStatus = 'open' | 'reviewing' | 'resolved' | 'dismissed';

export type SalaryPeriod = 'year' | 'month' | 'hour' | 'project';

export interface Profile {
  id: string;
  email: string;
  full_name: string;
  role: UserRole;
  headline: string | null;
  bio: string | null;
  location: string | null;
  phone: string | null;
  skills: string[];
  experience_years: number;
  education: string | null;
  portfolio_url: string | null;
  linkedin_url: string | null;
  resume_url: string | null;
  resume_filename: string | null;
  avatar_url: string | null;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface JobCategory {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  is_active: boolean;
  created_at: string;
}

export interface Company {
  id: string;
  owner_id: string;
  name: string;
  slug: string;
  industry: string | null;
  company_size: string | null;
  founded_year: number | null;
  headquarters: string | null;
  website: string | null;
  logo_url: string | null;
  cover_url: string | null;
  description: string | null;
  is_verified: boolean;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface Job {
  id: string;
  company_id: string;
  recruiter_id: string;
  category_id: string | null;
  title: string;
  description: string;
  requirements: string | null;
  benefits: string | null;
  job_type: JobType;
  work_mode: WorkMode;
  experience_level: ExperienceLevel;
  location: string;
  salary_min: number | null;
  salary_max: number | null;
  salary_currency: string;
  salary_period: SalaryPeriod;
  skills_required: string[];
  openings: number;
  application_deadline: string | null;
  status: JobStatus;
  rejection_reason: string | null;
  views_count: number;
  apply_email?: string | null;
  is_sample?: boolean;
  created_at: string;
  updated_at: string;
  company?: Company | null;
  category?: JobCategory | null;
}

export interface Application {
  id: string;
  job_id: string;
  applicant_id: string;
  cover_letter: string | null;
  resume_url: string | null;
  resume_filename: string | null;
  portfolio_url: string | null;
  status: ApplicationStatus;
  recruiter_notes: string | null;
  created_at: string;
  updated_at: string;
  job?: Job | null;
  applicant?: Profile | null;
}

export interface SavedJob {
  id: string;
  job_id: string;
  user_id: string;
  created_at: string;
  job?: Job | null;
}

export interface Notification {
  id: string;
  user_id: string;
  title: string;
  message: string;
  link: string | null;
  is_read: boolean;
  created_at: string;
}

export interface Report {
  id: string;
  job_id: string;
  reporter_id: string | null;
  reason: string;
  details: string | null;
  status: ReportStatus;
  admin_notes: string | null;
  created_at: string;
  updated_at: string;
  job?: Job | null;
  reporter?: Profile | null;
}

export interface ContactMessage {
  id: string;
  name: string;
  email: string;
  subject: string;
  message: string;
  status: 'new' | 'read' | 'replied';
  created_at: string;
}

export const JOB_TYPE_LABELS: Record<JobType, string> = {
  full_time: 'Full-Time',
  part_time: 'Part-Time',
  internship: 'Internship',
  freelance: 'Freelance',
  fresher: 'Fresher',
  contract: 'Contract',
};

export const WORK_MODE_LABELS: Record<WorkMode, string> = {
  onsite: 'On-site',
  remote: 'Remote',
  hybrid: 'Hybrid',
};

export const EXPERIENCE_LABELS: Record<ExperienceLevel, string> = {
  entry: 'Entry level',
  fresher: 'Fresher (0–1 yr)',
  mid: 'Mid level (2–5 yrs)',
  senior: 'Senior (5+ yrs)',
  lead: 'Lead / Principal',
};

export const JOB_STATUS_LABELS: Record<JobStatus, string> = {
  pending: 'Pending review',
  approved: 'Published',
  rejected: 'Rejected',
  closed: 'Closed',
};

export const APPLICATION_STATUS_LABELS: Record<ApplicationStatus, string> = {
  submitted: 'Submitted',
  reviewed: 'Reviewed',
  shortlisted: 'Shortlisted',
  interview: 'Interview',
  rejected: 'Not selected',
  hired: 'Hired',
  withdrawn: 'Withdrawn',
};

export const REPORT_STATUS_LABELS: Record<ReportStatus, string> = {
  open: 'Open',
  reviewing: 'Reviewing',
  resolved: 'Resolved',
  dismissed: 'Dismissed',
};
