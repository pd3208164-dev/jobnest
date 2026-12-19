import React, { useState } from 'react';
import { Link, NavLink, useLocation } from 'react-router-dom';
import { Menu, X } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';

const NAV_LINKS = [
  { label: 'Explore Jobs', to: '/jobs' },
  { label: 'Internships', to: '/internships' },
  { label: 'Remote', to: '/remote' },
  { label: 'Freelance', to: '/freelance' },
  { label: 'Companies', to: '/companies' },
];

export function Layout({ children }: { children: React.ReactNode }) {
  const { user, profile, getDashboardPath } = useAuth();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const location = useLocation();

  const ctaLabel = user ? 'Dashboard' : 'Sign In';
  const ctaTo = user ? getDashboardPath(profile?.role) : '/login';

  return (
    <div className="min-h-screen flex flex-col bg-[#F8FAFC] text-[#0F172A]">
      <header className="sticky top-0 z-40 bg-white/95 backdrop-blur border-b border-[#E2E8F0]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-8">
          <Link
            to="/"
            className="text-xl font-bold tracking-tight text-[#0F1E36] whitespace-nowrap shrink-0"
            style={{ fontFamily: 'var(--font-display)' }}
            onClick={() => setMobileMenuOpen(false)}
          >
            JobNest
          </Link>

          <nav
            aria-label="Primary navigation"
            className="hidden md:flex items-center gap-7 text-sm font-medium text-[#475569]"
          >
            {NAV_LINKS.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                className={({ isActive }) =>
                  `whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors duration-150 ${
                    isActive
                      ? 'text-[#0F1E36] border-[#1D4ED8]'
                      : 'border-transparent hover:text-[#0F1E36] hover:border-[#CBD5E1]'
                  }`
                }
              >
                {item.label}
              </NavLink>
            ))}
          </nav>

          <div className="flex items-center gap-3 shrink-0">
            <Link
              to={ctaTo}
              className="hidden md:inline-flex items-center justify-center px-5 py-2 text-sm font-medium text-white bg-[#1D4ED8] hover:bg-[#1E40AF] rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              {ctaLabel}
            </Link>

            <button
              type="button"
              onClick={() => setMobileMenuOpen((open) => !open)}
              className="md:hidden inline-flex items-center justify-center w-10 h-10 rounded-lg text-[#0F1E36] hover:bg-[#F1F5F9] transition-colors"
              aria-label={mobileMenuOpen ? 'Close menu' : 'Open menu'}
              aria-expanded={mobileMenuOpen}
            >
              {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>

        {mobileMenuOpen && (
          <div className="md:hidden bg-white border-t border-[#E2E8F0] px-4 py-4 space-y-1">
            {NAV_LINKS.map((item) => (
              <Link
                key={item.to}
                to={item.to}
                onClick={() => setMobileMenuOpen(false)}
                className={`block px-3 py-2.5 rounded-lg text-sm font-medium transition-colors ${
                  location.pathname === item.to
                    ? 'bg-[#EFF6FF] text-[#1D4ED8]'
                    : 'text-[#334155] hover:bg-[#F1F5F9]'
                }`}
              >
                {item.label}
              </Link>
            ))}
            <div className="pt-3 mt-2 border-t border-[#E2E8F0] flex flex-col gap-2">
              <Link
                to="/about"
                onClick={() => setMobileMenuOpen(false)}
                className="block px-3 py-2 rounded-lg text-sm text-[#475569] hover:bg-[#F1F5F9]"
              >
                About
              </Link>
              <Link
                to="/contact"
                onClick={() => setMobileMenuOpen(false)}
                className="block px-3 py-2 rounded-lg text-sm text-[#475569] hover:bg-[#F1F5F9]"
              >
                Contact
              </Link>
              <Link
                to={ctaTo}
                onClick={() => setMobileMenuOpen(false)}
                className="mt-1 inline-flex items-center justify-center px-4 py-2.5 text-sm font-medium text-white bg-[#1D4ED8] hover:bg-[#1E40AF] rounded-lg transition-colors"
              >
                {ctaLabel}
              </Link>
              {!user && (
                <Link
                  to="/register"
                  onClick={() => setMobileMenuOpen(false)}
                  className="inline-flex items-center justify-center px-4 py-2.5 text-sm font-medium text-[#0F1E36] bg-[#F1F5F9] hover:bg-[#E2E8F0] rounded-lg transition-colors"
                >
                  Create account
                </Link>
              )}
            </div>
          </div>
        )}
      </header>

      <main className="flex-1">{children}</main>

      <footer className="bg-[#0F1E36] text-[#CBD5E1] border-t border-[#1E3A5F]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14">
          <div className="grid grid-cols-1 md:grid-cols-4 gap-10">
            <div className="md:col-span-1">
              <Link
                to="/"
                className="text-xl font-bold text-white tracking-tight"
                style={{ fontFamily: 'var(--font-display)' }}
              >
                JobNest
              </Link>
              <p className="mt-3 text-sm text-[#94A3B8] leading-relaxed max-w-xs">
                Your next opportunity starts here. Connecting candidates,
                students, and freelancers with verified hiring teams.
              </p>
            </div>

            <div>
              <h3 className="text-sm font-semibold text-white mb-4">
                Opportunities
              </h3>
              <ul className="space-y-2.5 text-sm">
                <li>
                  <Link to="/jobs" className="hover:text-white transition-colors">
                    Explore Jobs
                  </Link>
                </li>
                <li>
                  <Link to="/internships" className="hover:text-white transition-colors">
                    Internships
                  </Link>
                </li>
                <li>
                  <Link to="/remote" className="hover:text-white transition-colors">
                    Remote Jobs
                  </Link>
                </li>
                <li>
                  <Link to="/freelance" className="hover:text-white transition-colors">
                    Freelance Projects
                  </Link>
                </li>
              </ul>
            </div>

            <div>
              <h3 className="text-sm font-semibold text-white mb-4">
                Platform
              </h3>
              <ul className="space-y-2.5 text-sm">
                <li>
                  <Link to="/companies" className="hover:text-white transition-colors">
                    Companies
                  </Link>
                </li>
                <li>
                  <Link to="/about" className="hover:text-white transition-colors">
                    About JobNest
                  </Link>
                </li>
                <li>
                  <Link to="/contact" className="hover:text-white transition-colors">
                    Contact Support
                  </Link>
                </li>
                <li>
                  <Link to="/register" className="hover:text-white transition-colors">
                    Post a Job
                  </Link>
                </li>
              </ul>
            </div>

            <div>
              <h3 className="text-sm font-semibold text-white mb-4">
                Account
              </h3>
              <ul className="space-y-2.5 text-sm">
                <li>
                  <Link to="/login" className="hover:text-white transition-colors">
                    Sign In
                  </Link>
                </li>
                <li>
                  <Link to="/register" className="hover:text-white transition-colors">
                    Create Account
                  </Link>
                </li>
                <li>
                  <Link to="/dashboard/seeker" className="hover:text-white transition-colors">
                    Candidate Dashboard
                  </Link>
                </li>
                <li>
                  <Link to="/dashboard/recruiter" className="hover:text-white transition-colors">
                    Recruiter Workspace
                  </Link>
                </li>
              </ul>
            </div>
          </div>

          <div className="mt-12 pt-8 border-t border-white/10 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-[#94A3B8]">
            <p>© {new Date().getFullYear()} JobNest. All rights reserved.</p>
            <p>Built for transparent hiring across full-time, internship, and freelance work.</p>
          </div>
        </div>
      </footer>
    </div>
  );
}
