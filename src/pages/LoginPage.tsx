import React, { useState, useEffect } from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import { Eye, EyeOff, AlertCircle } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../components/Toast';
import { SchemaSetupBanner } from '../components/SchemaSetupBanner';

export function LoginPage() {
  const {
    signIn,
    resendConfirmation,
    user,
    profile,
    schemaMissing,
    getDashboardPath,
  } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const { showToast } = useToast();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [needsConfirm, setNeedsConfirm] = useState(false);
  const [resending, setResending] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const from = (location.state as { from?: string } | null)?.from;

  useEffect(() => {
    if (user && profile) {
      navigate(from || getDashboardPath(profile.role), { replace: true });
    } else if (user && !profile && schemaMissing) {
      const metaRole =
        String(user.user_metadata?.role ?? '').toLowerCase() === 'recruiter'
          ? 'recruiter'
          : 'job_seeker';
      navigate(from || getDashboardPath(metaRole), { replace: true });
    }
  }, [user, profile, schemaMissing, from, navigate, getDashboardPath]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNeedsConfirm(false);
    if (!email.trim() || !password) {
      setError('Enter both your email and password.');
      return;
    }
    setSubmitting(true);
    const res = await signIn(email, password);
    setSubmitting(false);

    if (res.error) {
      setError(res.error);
      setNeedsConfirm(Boolean(res.needsEmailConfirmation));
      return;
    }
    showToast('Signed in successfully.', 'success');
  };

  const handleResend = async () => {
    if (!email.trim()) return;
    setResending(true);
    const res = await resendConfirmation(email);
    setResending(false);
    if (res.error) {
      showToast(res.error, 'error');
    } else {
      showToast('Confirmation email sent. Check your inbox.', 'success');
    }
  };

  return (
    <div className="min-h-[calc(100vh-160px)] flex flex-col items-center justify-center px-4 py-12">
      <div className="w-full max-w-md bg-white border border-[#E2E8F0] rounded-xl p-8">
        <h1 className="text-2xl font-bold tracking-tight text-[#0F1E36]">
          Sign in to JobNest
        </h1>
        <p className="mt-1.5 text-sm text-[#475569]">
          Access your candidate, recruiter, or administrator workspace.
        </p>

        {error && (
          <div className="mt-5 bg-red-50 border border-red-200 text-red-800 rounded-lg p-3 text-sm space-y-2">
            <div className="flex items-start gap-2.5">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
            {needsConfirm && email.trim() && (
              <button
                type="button"
                onClick={handleResend}
                disabled={resending}
                className="text-xs font-medium text-[#1D4ED8] hover:text-[#1E40AF] underline cursor-pointer disabled:opacity-60"
              >
                {resending ? 'Sending link…' : 'Resend confirmation email'}
              </button>
            )}
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-6 space-y-4">
          <div>
            <label className="block text-sm font-medium text-[#0F172A] mb-1">
              Email address
            </label>
            <input
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              className="w-full px-3 py-2.5 text-sm border border-[#CBD5E1] rounded-lg focus:outline-none focus:border-[#1D4ED8]"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-[#0F172A] mb-1">
              Password
            </label>
            <div className="relative">
              <input
                type={showPassword ? 'text' : 'password'}
                required
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter your password"
                className="w-full px-3 py-2.5 pr-10 text-sm border border-[#CBD5E1] rounded-lg focus:outline-none focus:border-[#1D4ED8]"
              />
              <button
                type="button"
                onClick={() => setShowPassword((s) => !s)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-[#64748B] hover:text-[#0F172A]"
              >
                {showPassword ? (
                  <EyeOff className="w-4 h-4" />
                ) : (
                  <Eye className="w-4 h-4" />
                )}
              </button>
            </div>
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full py-2.5 px-4 text-sm font-medium text-white bg-[#1D4ED8] hover:bg-[#1E40AF] disabled:opacity-60 rounded-lg transition-colors cursor-pointer"
          >
            {submitting ? 'Signing in…' : 'Sign in'}
          </button>
        </form>

        <p className="mt-6 text-center text-sm text-[#475569]">
          New to JobNest?{' '}
          <Link
            to="/register"
            className="font-medium text-[#1D4ED8] hover:text-[#1E40AF]"
          >
            Create an account
          </Link>
        </p>
      </div>

      {schemaMissing && (
        <div className="w-full max-w-2xl">
          <SchemaSetupBanner />
        </div>
      )}
    </div>
  );
}
