import React, { useState } from 'react';
import { Copy, Check, ExternalLink, Database } from 'lucide-react';
import { SUPABASE_SQL_EDITOR_URL, SUPABASE_PROJECT_REF } from '../lib/supabase';
import schemaSql from '../../db/schema.sql?raw';

export function SchemaSetupBanner() {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(schemaSql);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2500);
    } catch {
      const textarea = document.createElement('textarea');
      textarea.value = schemaSql;
      document.body.appendChild(textarea);
      textarea.select();
      document.execCommand('copy');
      document.body.removeChild(textarea);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2500);
    }
  };

  return (
    <div className="bg-white border border-amber-300/80 rounded-lg p-5 my-6">
      <div className="flex flex-col sm:flex-row sm:items-start gap-4">
        <div className="p-2.5 bg-amber-50 rounded-lg text-amber-700 shrink-0 w-fit">
          <Database className="w-5 h-5" />
        </div>
        <div className="flex-1 min-w-0">
          <h3 className="text-base font-semibold text-[#0F172A]">
            Finish database setup in Supabase
          </h3>
          <p className="text-sm text-[#475569] mt-1 leading-relaxed max-w-3xl">
            JobNest is connected to your Supabase project{' '}
            <span className="font-mono text-xs text-[#0F172A]">
              {SUPABASE_PROJECT_REF}
            </span>
            , but the tables have not been created yet. Copy{' '}
            <span className="font-mono text-xs text-[#0F172A]">db/schema.sql</span>{' '}
            (tables, sign-up profile trigger, security rules, storage buckets, and
            default categories) and run it once in your Supabase SQL Editor.
          </p>
          <div className="flex flex-wrap items-center gap-3 mt-4">
            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-[#1D4ED8] hover:bg-[#1E40AF] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {copied ? (
                <>
                  <Check className="w-4 h-4" />
                  SQL Copied
                </>
              ) : (
                <>
                  <Copy className="w-4 h-4" />
                  Copy db/schema.sql
                </>
              )}
            </button>
            <a
              href={SUPABASE_SQL_EDITOR_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-[#0F172A] bg-[#F1F5F9] hover:bg-[#E2E8F0] rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              Open SQL Editor
              <ExternalLink className="w-4 h-4" />
            </a>
          </div>
        </div>
      </div>
    </div>
  );
}
