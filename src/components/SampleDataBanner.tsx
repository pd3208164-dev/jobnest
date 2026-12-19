import { useState } from 'react';
import { Info, Check, Copy, ExternalLink, RefreshCw } from 'lucide-react';
import { SUPABASE_SQL_EDITOR_URL } from '../lib/supabase';
import type { SupabaseErrorInfo } from '../lib/supabase';
import seed30Sql from '../../supabase/seed_30_listings.sql?raw';

interface SampleDataBannerProps {
  reason: 'empty' | 'error';
  error?: SupabaseErrorInfo | null;
  onRetry?: () => void;
}

export function SampleDataBanner({
  reason,
  error,
  onRetry,
}: SampleDataBannerProps) {
  const [copied, setCopied] = useState(false);

  const handleCopySql = async () => {
    try {
      await navigator.clipboard.writeText(seed30Sql);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2500);
    } catch {
      const textarea = document.createElement('textarea');
      textarea.value = seed30Sql;
      document.body.appendChild(textarea);
      textarea.select();
      document.execCommand('copy');
      document.body.removeChild(textarea);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2500);
    }
  };

  return (
    <div className="bg-[#F0F9FF] border border-[#BAE6FD] rounded-lg px-4 py-3 my-5 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
      <div className="flex items-start gap-2.5 min-w-0">
        <Info className="w-4 h-4 text-[#0369A1] shrink-0 mt-0.5" />
        <div className="text-xs sm:text-sm text-[#0C4A6E] min-w-0">
          <span className="font-semibold">Showing sample catalog:</span>{' '}
          {reason === 'error' && error ? (
            <span>
              Supabase could not load live rows
              {error.code ? ` (${error.code})` : ''}:{' '}
              <span className="font-mono text-xs break-words">{error.message}</span>
            </span>
          ) : (
            <span>
              Supabase currently returned 0 approved rows. Run the 30-listing SQL script to load these permanently into your database.
            </span>
          )}
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2 shrink-0">
        {onRetry && (
          <button
            type="button"
            onClick={onRetry}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#0C4A6E] bg-white border border-[#BAE6FD] hover:bg-[#E0F2FE] rounded-md transition-colors whitespace-nowrap cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Retry
          </button>
        )}
        <button
          type="button"
          onClick={handleCopySql}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-[#1D4ED8] hover:bg-[#1E40AF] rounded-md transition-colors whitespace-nowrap cursor-pointer"
        >
          {copied ? (
            <>
              <Check className="w-3.5 h-3.5" />
              SQL copied
            </>
          ) : (
            <>
              <Copy className="w-3.5 h-3.5" />
              Copy 30-listing SQL
            </>
          )}
        </button>
        <a
          href={SUPABASE_SQL_EDITOR_URL}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#0C4A6E] bg-white border border-[#BAE6FD] hover:bg-[#E0F2FE] rounded-md transition-colors whitespace-nowrap"
        >
          SQL Editor
          <ExternalLink className="w-3.5 h-3.5" />
        </a>
      </div>
    </div>
  );
}
