import { createClient } from '@supabase/supabase-js';

export const SUPABASE_PROJECT_REF = 'dmxbpcufpyuofompvyjj';

export const SUPABASE_URL =
  import.meta.env.VITE_SUPABASE_URL ||
  `https://${SUPABASE_PROJECT_REF}.supabase.co`;

export const SUPABASE_PUBLISHABLE_KEY =
  import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY ||
  'sb_publishable_m4AeLVA7E_926dZFK1K1zw_A9INcqO9';

export const SUPABASE_SQL_EDITOR_URL = `https://supabase.com/dashboard/project/${SUPABASE_PROJECT_REF}/sql/new`;

export const supabase = createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: true,
  },
});

export interface SupabaseErrorInfo {
  code?: string;
  message: string;
  details?: string;
  hint?: string;
}

export function formatSupabaseError(error: unknown): SupabaseErrorInfo {
  if (!error || typeof error !== 'object') {
    return { message: String(error || 'Unknown database error.') };
  }
  const err = error as {
    code?: string;
    message?: string;
    details?: string;
    hint?: string;
  };
  return {
    code: err.code || undefined,
    message: err.message || 'Database query failed without a message.',
    details: err.details || undefined,
    hint: err.hint || undefined,
  };
}

export function isSchemaMissingError(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;
  const err = error as { code?: string; message?: string };
  if (err.code === 'PGRST205' || err.code === '42P01') return true;
  if (typeof err.message === 'string') {
    const msg = err.message.toLowerCase();
    return (
      msg.includes('could not find the table') ||
      msg.includes('relation "public.') ||
      msg.includes('schema cache')
    );
  }
  return false;
}

export function getSafeExternalUrl(raw?: string | null): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const candidate = /^https?:\/\//i.test(trimmed)
    ? trimmed
    : `https://${trimmed}`;
  try {
    const parsed = new URL(candidate);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

export function slugify(input: string): string {
  return input
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');
}

export function formatSalary(
  min?: number | null,
  max?: number | null,
  currency = 'USD',
  period = 'year'
): string {
  if (min == null && max == null) return 'Compensation undisclosed';
  const fmt = (n: number) => {
    try {
      return new Intl.NumberFormat(currency === 'INR' ? 'en-IN' : 'en-US', {
        style: 'currency',
        currency: currency || 'USD',
        maximumFractionDigits: 0,
      }).format(n);
    } catch {
      return `${currency} ${n.toLocaleString()}`;
    }
  };
  const suffix =
    period === 'year'
      ? '/yr'
      : period === 'month'
        ? '/mo'
        : period === 'hour'
          ? '/hr'
          : ' project';
  if (min != null && max != null && min !== max) {
    return `${fmt(min)} – ${fmt(max)}${suffix}`;
  }
  return `${fmt(min ?? max ?? 0)}${suffix}`;
}

export function formatRelativeDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  const diffMs = Date.now() - date.getTime();
  const mins = Math.floor(diffMs / 60000);
  if (mins < 1) return 'Just now';
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  if (days < 30) return `${days}d ago`;
  return date.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}
