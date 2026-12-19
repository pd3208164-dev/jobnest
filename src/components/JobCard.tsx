import React from 'react';
import { Link } from 'react-router-dom';
import { Bookmark, BookmarkCheck, ArrowUpRight, Building2 } from 'lucide-react';
import type { Job } from '../types/database';
import { JOB_TYPE_LABELS, WORK_MODE_LABELS } from '../types/database';
import { formatRelativeDate, formatSalary } from '../lib/supabase';

interface JobCardProps {
  job: Job;
  isSaved?: boolean;
  onToggleSave?: (jobId: string) => void;
  saving?: boolean;
}

export function JobCard({ job, isSaved, onToggleSave, saving }: JobCardProps) {
  const companyName = job.company?.name || 'Hiring Company';
  const companyLogo = job.company?.logo_url;

  return (
    <article className="group bg-white border border-[#E2E8F0] hover:border-[#CBD5E1] rounded-lg p-5 transition-colors duration-150 flex flex-col justify-between h-full">
      <div>
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-lg bg-[#F1F5F9] border border-[#E2E8F0] flex items-center justify-center shrink-0 overflow-hidden">
              {companyLogo ? (
                <img
                  src={companyLogo}
                  alt={companyName}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              ) : (
                <Building2 className="w-5 h-5 text-[#475569]" />
              )}
            </div>
            <div className="min-w-0">
              <p className="text-sm font-medium text-[#334155] truncate">
                {companyName}
                {job.company?.is_verified && (
                  <span className="text-[#0D9488] font-normal"> · Verified</span>
                )}
              </p>
              <p className="text-xs text-[#64748B] truncate tabular-nums">
                {formatRelativeDate(job.created_at)}
              </p>
            </div>
          </div>

          {onToggleSave && (
            <button
              type="button"
              disabled={saving}
              onClick={(e) => {
                e.preventDefault();
                onToggleSave(job.id);
              }}
              aria-label={isSaved ? 'Remove from saved jobs' : 'Save job'}
              className={`p-2 rounded-lg transition-colors shrink-0 cursor-pointer ${
                isSaved
                  ? 'text-[#1D4ED8] bg-[#EFF6FF]'
                  : 'text-[#64748B] hover:text-[#0F172A] hover:bg-[#F1F5F9]'
              }`}
            >
              {isSaved ? (
                <BookmarkCheck className="w-4 h-4" />
              ) : (
                <Bookmark className="w-4 h-4" />
              )}
            </button>
          )}
        </div>

        <Link to={`/jobs/${job.id}`} className="block mt-4">
          <h3 className="text-lg font-semibold text-[#0F172A] group-hover:text-[#1D4ED8] transition-colors leading-snug">
            {job.title}
          </h3>
        </Link>

        <div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[#475569]">
          <span>{JOB_TYPE_LABELS[job.job_type] || job.job_type}</span>
          <span aria-hidden="true">·</span>
          <span>{WORK_MODE_LABELS[job.work_mode] || job.work_mode}</span>
          <span aria-hidden="true">·</span>
          <span className="truncate max-w-[180px]">{job.location}</span>
          {job.category?.name && (
            <>
              <span aria-hidden="true">·</span>
              <span>{job.category.name}</span>
            </>
          )}
        </div>

        <p className="mt-3 text-sm text-[#475569] line-clamp-2 leading-relaxed">
          {job.description}
        </p>
      </div>

      <div className="mt-5 pt-4 border-t border-[#F1F5F9] flex items-center justify-between gap-3">
        <span className="text-sm font-semibold text-[#0F1E36] tabular-nums truncate">
          {formatSalary(
            job.salary_min,
            job.salary_max,
            job.salary_currency,
            job.salary_period
          )}
        </span>
        <Link
          to={`/jobs/${job.id}`}
          className="inline-flex items-center gap-1 text-sm font-medium text-[#1D4ED8] hover:text-[#1E40AF] whitespace-nowrap shrink-0"
        >
          View details
          <ArrowUpRight className="w-4 h-4" />
        </Link>
      </div>
    </article>
  );
}
