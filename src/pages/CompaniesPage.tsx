import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Search, Building2, ExternalLink } from 'lucide-react';
import {
  supabase,
  getSafeExternalUrl,
  isSchemaMissingError,
  formatSupabaseError,
} from '../lib/supabase';
import type { SupabaseErrorInfo } from '../lib/supabase';
import type { Company } from '../types/database';
import { useAuth } from '../contexts/AuthContext';
import { SampleDataBanner } from '../components/SampleDataBanner';
import { FALLBACK_COMPANIES, FALLBACK_JOBS } from '../data/fallbackListings';

interface CompanyWithCount extends Company {
  open_jobs_count: number;
}

export function CompaniesPage() {
  const { setSchemaMissing } = useAuth();
  const [companies, setCompanies] = useState<CompanyWithCount[]>([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [fallbackReason, setFallbackReason] = useState<'empty' | 'error' | null>(null);
  const [dbError, setDbError] = useState<SupabaseErrorInfo | null>(null);

  const loadCompanies = useCallback(async () => {
    setLoading(true);
    setDbError(null);
    setFallbackReason(null);
    const [compRes, jobsRes] = await Promise.all([
      supabase
        .from('companies')
        .select('*')
        .eq('is_active', true)
        .order('is_verified', { ascending: false })
        .order('name'),
      supabase.from('jobs').select('company_id').eq('status', 'approved'),
    ]);

    const buildFallback = () => {
      const countMap: Record<string, number> = {};
      for (const j of FALLBACK_JOBS) {
        countMap[j.company_id] = (countMap[j.company_id] || 0) + 1;
      }
      return FALLBACK_COMPANIES.map((c) => ({
        ...c,
        open_jobs_count: countMap[c.id] || 0,
      }));
    };

    if (compRes.error) {
      const errInfo = formatSupabaseError(compRes.error);
      console.error('[JobNest] Supabase CompaniesPage query failed:', compRes.error);
      setDbError(errInfo);
      setSchemaMissing(isSchemaMissingError(compRes.error));
      setFallbackReason('error');
      setCompanies(buildFallback());
    } else {
      setSchemaMissing(false);
      const liveCompanies = (compRes.data as Company[]) || [];
      if (liveCompanies.length === 0) {
        console.warn('[JobNest] Supabase returned 0 companies; displaying sample company directory.');
        setFallbackReason('empty');
        setCompanies(buildFallback());
      } else {
        const countMap: Record<string, number> = {};
        if (!jobsRes.error && jobsRes.data) {
          for (const j of jobsRes.data) {
            countMap[j.company_id] = (countMap[j.company_id] || 0) + 1;
          }
        }
        setCompanies(
          liveCompanies.map((c) => ({
            ...c,
            open_jobs_count: countMap[c.id] || 0,
          }))
        );
      }
    }
    setLoading(false);
  }, [setSchemaMissing]);

  useEffect(() => {
    loadCompanies();
  }, [loadCompanies]);

  const filtered = companies.filter((c) => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return (
      c.name.toLowerCase().includes(q) ||
      (c.industry || '').toLowerCase().includes(q) ||
      (c.headquarters || '').toLowerCase().includes(q)
    );
  });

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight text-[#0F1E36]">
            Hiring companies
          </h1>
          <p className="mt-2 text-sm sm:text-base text-[#475569]">
            Explore teams actively recruiting across engineering, design, product, and operations.
          </p>
        </div>
        <div className="w-full md:w-72 flex items-center gap-2.5 px-3 py-2 bg-white border border-[#CBD5E1] rounded-lg">
          <Search className="w-4 h-4 text-[#64748B] shrink-0" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter companies or industries"
            className="w-full text-sm bg-transparent focus:outline-none"
          />
        </div>
      </div>

      {fallbackReason && (
        <SampleDataBanner
          reason={fallbackReason}
          error={dbError}
          onRetry={loadCompanies}
        />
      )}

      <div className="mt-8">
        {loading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {Array.from({ length: 6 }).map((_, i) => (
              <div key={i} className="bg-white border border-[#E2E8F0] rounded-lg p-6 h-52 animate-pulse" />
            ))}
          </div>
        ) : filtered.length === 0 ? (
          <div className="bg-white border border-[#E2E8F0] rounded-lg p-12 text-center">
            <Building2 className="w-8 h-8 text-[#94A3B8] mx-auto" />
            <h2 className="mt-4 text-lg font-semibold text-[#0F1E36]">
              No companies match your search
            </h2>
            <p className="mt-2 text-sm text-[#475569] max-w-md mx-auto">
              Try a different company name, city, or industry keyword.
            </p>
          </div>
        ) : (
          <div className="space-y-6">
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {filtered.map((company) => {
              const website = getSafeExternalUrl(company.website);
              return (
                <article
                  key={company.id}
                  className="bg-white border border-[#E2E8F0] hover:border-[#CBD5E1] rounded-lg p-6 flex flex-col justify-between transition-colors"
                >
                  <div>
                    <div className="flex items-start gap-3.5">
                      <div className="w-12 h-12 rounded-lg bg-[#F1F5F9] border border-[#E2E8F0] flex items-center justify-center shrink-0 overflow-hidden">
                        {company.logo_url ? (
                          <img
                            src={company.logo_url}
                            alt={company.name}
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <Building2 className="w-6 h-6 text-[#475569]" />
                        )}
                      </div>
                      <div className="min-w-0">
                        <h2 className="text-base font-semibold text-[#0F1E36] truncate">
                          {company.name}
                        </h2>
                        <p className="text-xs text-[#64748B] mt-0.5 truncate">
                          {[company.industry, company.headquarters].filter(Boolean).join(' · ') || 'Company profile'}
                        </p>
                        {company.is_verified && (
                          <p className="text-xs font-medium text-[#0D9488] mt-1">
                            Verified employer
                          </p>
                        )}
                      </div>
                    </div>

                    {company.description && (
                      <p className="mt-4 text-sm text-[#475569] line-clamp-3 leading-relaxed">
                        {company.description}
                      </p>
                    )}
                  </div>

                  <div className="mt-5 pt-4 border-t border-[#F1F5F9] flex items-center justify-between gap-3 text-sm">
                    <Link
                      to={`/jobs?q=${encodeURIComponent(company.name)}`}
                      className="font-medium text-[#1D4ED8] hover:text-[#1E40AF] tabular-nums"
                    >
                      {company.open_jobs_count}{' '}
                      {company.open_jobs_count === 1 ? 'open role' : 'open roles'}
                    </Link>
                    {website && (
                      <a
                        href={website}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-xs text-[#64748B] hover:text-[#0F1E36]"
                      >
                        Website
                        <ExternalLink className="w-3.5 h-3.5" />
                      </a>
                    )}
                  </div>
                </article>
              );
            })}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
