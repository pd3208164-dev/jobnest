import { Link } from 'react-router-dom';

const ABOUT_TEAM_IMG = '/src/assets/images/about_team_1797674323704.jpg';

export function AboutPage() {
  return (
    <div className="bg-white">
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14 lg:py-20">
        <div className="max-w-3xl">
          <p className="text-sm font-medium text-[#0D9488]">About JobNest</p>
          <h1 className="mt-2 text-3xl sm:text-4xl font-bold tracking-tight text-[#0F1E36]">
            Hiring built around clarity, direct communication, and trust.
          </h1>
          <p className="mt-4 text-base text-[#475569] leading-relaxed">
            JobNest brings full-time careers, early-career internships, remote
            positions, and scoped freelance work into one structured marketplace
            where every listing is moderated before reaching candidates.
          </p>
        </div>

        <div className="mt-10 rounded-xl overflow-hidden border border-[#E2E8F0] aspect-[16/9] max-h-[500px] bg-[#F1F5F9]">
          <img
            src={ABOUT_TEAM_IMG}
            alt="Team members collaborating in a sunlit modern atrium"
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover"
          />
        </div>

        <div className="mt-14 grid grid-cols-1 md:grid-cols-3 gap-10 border-t border-[#E2E8F0] pt-10">
          <div>
            <p className="text-sm font-medium text-[#1D4ED8] tabular-nums">01.</p>
            <h2 className="mt-2 text-lg font-semibold text-[#0F1E36]">
              Moderation before publication
            </h2>
            <p className="mt-2 text-sm text-[#475569] leading-relaxed">
              New listings go through an administrative review queue so job
              seekers encounter accurate roles and legitimate hiring teams.
            </p>
          </div>
          <div>
            <p className="text-sm font-medium text-[#1D4ED8] tabular-nums">02.</p>
            <h2 className="mt-2 text-lg font-semibold text-[#0F1E36]">
              Private document handling
            </h2>
            <p className="mt-2 text-sm text-[#475569] leading-relaxed">
              Resumes are stored inside role-protected cloud storage buckets so
              only you, platform moderators, and recruiters you apply to can view
              them.
            </p>
          </div>
          <div>
            <p className="text-sm font-medium text-[#1D4ED8] tabular-nums">03.</p>
            <h2 className="mt-2 text-lg font-semibold text-[#0F1E36]">
              Every stage of your career
            </h2>
            <p className="mt-2 text-sm text-[#475569] leading-relaxed">
              Whether you are applying for a first internship, transitioning to
              remote work, or booking independent contracts, your workflow stays
              in one place.
            </p>
          </div>
        </div>

        <div className="mt-14 bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl p-8 flex flex-col sm:flex-row sm:items-center justify-between gap-6">
          <div>
            <h2 className="text-xl font-bold text-[#0F1E36]">
              Ready to get started?
            </h2>
            <p className="mt-1 text-sm text-[#475569]">
              Create a free candidate or recruiter account, or reach out to our team.
            </p>
          </div>
          <div className="flex flex-wrap gap-3 shrink-0">
            <Link
              to="/register"
              className="px-5 py-2.5 text-sm font-medium text-white bg-[#1D4ED8] hover:bg-[#1E40AF] rounded-lg transition-colors"
            >
              Create account
            </Link>
            <Link
              to="/contact"
              className="px-5 py-2.5 text-sm font-medium text-[#0F1E36] bg-white border border-[#CBD5E1] hover:bg-[#F1F5F9] rounded-lg transition-colors"
            >
              Contact us
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}
