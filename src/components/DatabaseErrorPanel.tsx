import { useState } from 'react';
import { AlertCircle, Check, Copy, ExternalLink, RefreshCw } from 'lucide-react';
import {
  SUPABASE_PROJECT_REF,
  SUPABASE_SQL_EDITOR_URL,
  isSchemaMissingError,
} from '../lib/supabase';
import type { SupabaseErrorInfo } from '../lib/supabase';
import seedSql from '../../supabase/seed_12_listings.sql?raw';

interface DatabaseErrorPanelProps {
  title?: string;
  tableName: string;
  error: SupabaseErrorInfo;
  onRetry?: () => void;
}

export function DatabaseErrorPanel({
  title = 'Database query failed',
  tableName,
  error,
  onRetry,
}: DatabaseErrorPanelProps) {
  const [copied, setCopied] = useState(false);
  const missingTable = isSchemaMissingError(error);

  const handleCopySql = async () => {
    try {
      await navigator.clipboard.writeText(seedSql);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2500);
    } catch {
      const textarea = document.createElement('textarea');
      textarea.value = seedSql;
      document.body.appendChild(textarea);
      textarea.select();
      document.execCommand('copy');
      document.body.removeChild(textarea);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2500);
    }
  };

  return (
    <div
      role="alert"
      className="bg-white border border-red-300 rounded-lg p-6 text-left"
    >
      <div className="flex flex-col sm:flex-row sm:items-start gap-4">
        <div className="p-2.5 bg-red-50 rounded-lg text-red-700 shrink-0 w-fit">
          <AlertCircle className="w-5 h-5" />
        </div>
        <div className="flex-1 min-w-0">
          <h2 className="text-base font-semibold text-[#0F1E36]">{title}</h2>
          <p className="mt-1 text-xs text-[#64748B]">
            Project: <span className="font-mono text-[#0F172A]">{SUPABASE_PROJECT_REF}</span>
            {' · '}
            Table: <span className="font-mono text-[#0F172A]">{tableName}</span>
            {error.code && (
              <>
                {' · '}
                Code: <span className="font-mono text-red-700 font-medium">{error.code}</span>
              </>
            )}
          </p>

          <div className="mt-3 bg-[#FEF2F2] border border-red-200 rounded-md p-3 text-sm text-red-900 font-mono break-words whitespace-pre-wrap">
            {error.message}
          </div>

          {(error.details || error.hint) && (
            <div className="mt-2.5 space-y-1 text-xs text-[#475569]">
              {error.details && (
                <p>
                  <span className="font-semibold text-[#0F172A]">Details:</span>{' '}
                  {error.details}
                </p>
              )}
              {error.hint && (
                <p>
                  <span className="font-semibold text-[#0F172A]">Hint:</span>{' '}
                  {error.hint}
                </p>
              )}
            </div>
          )}

          <div className="mt-4 flex flex-wrap items-center gap-3">
            {onRetry && (
              <button
                type="button"
                onClick={onRetry}
                className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-[#0F1E36] bg-[#F1F5F9] hover:bg-[#E2E8F0] rounded-lg transition-colors cursor-pointer"
              >
                <RefreshCw className="w-4 h-4" />
                Retry query
              </button>
            )}
            {missingTable && (
              <>
                <button
                  type="button"
                  onClick={handleCopySql}
                  className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-[#1D4ED8] hover:bg-[#1E40AF] rounded-lg transition-colors cursor-pointer"
                >
                  {copied ? (
                    <>
                      <Check className="w-4 h-4" />
                      Setup SQL Copied
                    </>
                  ) : (
                    <>
                      <Copy className="w-4 h-4" />
                      Copy Setup + 12 Sample Listings SQL
                    </>
                  )}
                </button>
                <a
                  href={SUPABASE_SQL_EDITOR_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-[#1D4ED8] bg-[#EFF6FF] hover:bg-[#DBEAFE] rounded-lg transition-colors"
                >
                  Open SQL Editor
                  <ExternalLink className="w-4 h-4" />
                </a>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
