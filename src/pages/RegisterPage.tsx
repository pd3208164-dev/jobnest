import React, { useState, useEffect } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { AlertCircle, CheckCircle2, Eye, EyeOff } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../components/Toast';
import { SchemaSetupBanner } from '../components/SchemaSetupBanner';

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function RegisterPage() {
  const [searchParams] = useSearchParams();
  const initialRole =
    searchParams.get('role') === 'recruiter' ? 'recruiter' : 'job_seeker';

  const {
    signUp,
    resendConfirmation,
    user,
    profile,
    schemaMissing,
    getDashboardPath,
  } = useAuth();
  const navigate = useNavigate();
  const { showToast } = useToast();

  const [role, setRole] = useState<'job_seeker' | 'recruiter'>(initialRole);
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmationSent, setConfirmationSent] = useState(false);
  const [resending, setResending] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (user && profile) {
      navigate(getDashboardPath(profile.role), { replace: true });
    }
  }, [user, profile, navigate, getDashboardPath]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (fullName.trim().length < 2) {
      setError('Please enter your full name.');
      return;
    }
    if (!EMAIL_PATTERN.test(email.trim())) {
      setError('Please enter a valid email address.');
      return;
    }
    if (password.length < 8) {
      setError('Password must be at least 8 characters long.');
      return;
    }

    setSubmitting(true);
    const res = await signUp({
      email,
      password,
      fullName,
      role,
    });
    setSubmitting(false);

    if (res.error) {
      setError(res.error);
      return;
    }

    if (res.needsEmailConfirmation) {
      setConfirmationSent(true);
      showToast('Check your email to confirm your account.', 'info');
    } else {
      showToast('Account created. Welcome to JobNest!', 'success');
      navigate(role === 'recruiter' ? '/dashboard/recruiter' : '/dashboard/seeker', {
        replace: true,
      });
    }
  };

  const handleResend = async () => {
    setResending(true);
    const res = await resendConfirmation(email);
    setResending(false);
    if (res.error) {
      showToast(res.error, 'error');
    } else {
      showToast('Confirmation link resent. Check your inbox.', 'success');
    }
  };

  if (confirmationSent) {
    return (
      <div className="min-h-[calc(100vh-160px)] flex flex-col items-center justify-center px-4 py-12">
        <div className="w-full max-w-md bg-white border border-[#E2E8F0] rounded-xl p-8 text-center">
          <CheckCircle2 className="w-10 h-10 text-[#0D9488] mx-auto" />
          <h1 className="mt-4 text-2xl font-bold text-[#0F1E36]">
            Verify your email
          </h1>
          <p className="mt-2 text-sm text-[#475569] leading-relaxed">
            We sent a confirmation link to{' '}
            <strong className="text-[#0F172A]">{email.trim()}</strong>. Open the
            link in your inbox to activate your account, then sign in.
          </p>
          <div className="mt-6 flex flex-col gap-3">
            <Link
              to="/login"
              className="inline-flex items-center justify-center px-5 py-2.5 text-sm font-medium text-white bg-[#1D4ED8] hover:bg-[#1E40AF] rounded-lg"
            >
              Go to sign in
            </Link>
            <button
              type="button"
              onClick={handleResend}
              disabled={resending}
              className="text-xs font-medium text-[#1D4ED8] hover:text-[#1E40AF] cursor-pointer disabled:opacity-60"
            >
              {resending ? 'Resending link…' : 'Resend confirmation email'}
            </button>
          </div>
        </div>
        {schemaMissing && (
          <div className="w-full max-w-2xl">
            <SchemaSetupBanner />
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="min-h-[calc(100vh-160px)] flex flex-col items-center justify-center px-4 py-12">
      <div className="w-full max-w-md bg-white border border-[#E2E8F0] rounded-xl p-8">
        <h1 className="text-2xl font-bold tracking-tight text-[#0F1E36]">
          Create your account
        </h1>
        <p className="mt-1.5 text-sm text-[#475569]">
          Choose how you plan to use JobNest.
        </p>

        {/* Role Selector */}
        <div className="mt-5 grid grid-cols-2 gap-1 p-1 bg-[#F1F5F9] rounded-lg">
          <button
            type="button"
            onClick={() => setRole('job_seeker')}
            className={`py-2 px-3 text-sm font-medium rounded-md transition-colors cursor-pointer ${
              role === 'job_seeker'
                ? 'bg-white text-[#0F1E36] shadow-sm'
                : 'text-[#475569] hover:text-[#0F1E36]'
            }`}
          >
            Job Seeker
          </button>
          <button
            type="button"
            onClick={() => setRole('recruiter')}
            className={`py-2 px-3 text-sm font-medium rounded-md transition-colors cursor-pointer ${
              role === 'recruiter'
                ? 'bg-white text-[#0F1E36] shadow-sm'
                : 'text-[#475569] hover:text-[#0F1E36]'
            }`}
          >
            Recruiter
          </button>
        </div>

        <p className="mt-2.5 text-xs text-[#64748B]">
          {role === 'job_seeker'
            ? 'Apply to full-time jobs, internships, remote roles, and freelance projects.'
            : 'Publish company profiles, post openings, review resumes, and shortlist applicants.'}
        </p>

        {error && (
          <div className="mt-4 flex items-start gap-2.5 bg-red-50 border border-red-200 text-red-800 rounded-lg p-3 text-sm">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          <div>
            <label className="block text-sm font-medium text-[#0F172A] mb-1">
              Full name
            </label>
            <input
              type="text"
              required
              autoComplete="name"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="Aarav Sen"
              className="w-full px-3 py-2.5 text-sm border border-[#CBD5E1] rounded-lg focus:outline-none focus:border-[#1D4ED8]"
            />
          </div>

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
              Password (8+ characters)
            </label>
            <div className="relative">
              <input
                type={showPassword ? 'text' : 'password'}
                required
                minLength={8}
                autoComplete="new-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Create a strong password"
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
            {submitting ? 'Creating account…' : 'Create account'}
          </button>
        </form>

        <p className="mt-6 text-center text-sm text-[#475569]">
          Already have an account?{' '}
          <Link
            to="/login"
            className="font-medium text-[#1D4ED8] hover:text-[#1E40AF]"
          >
            Sign in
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
