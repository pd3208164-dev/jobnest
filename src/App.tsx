import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider } from './contexts/AuthContext';
import { ToastProvider } from './components/Toast';
import { Layout } from './components/Layout';
import { ProtectedRoute } from './components/ProtectedRoute';
import { HomePage } from './pages/HomePage';
import { JobsPage } from './pages/JobsPage';
import { JobDetailsPage } from './pages/JobDetailsPage';
import { CompaniesPage } from './pages/CompaniesPage';
import { AboutPage } from './pages/AboutPage';
import { ContactPage } from './pages/ContactPage';
import { LoginPage } from './pages/LoginPage';
import { RegisterPage } from './pages/RegisterPage';
import { SeekerDashboard } from './pages/SeekerDashboard';
import { RecruiterDashboard } from './pages/RecruiterDashboard';
import { AdminDashboard } from './pages/AdminDashboard';

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <ToastProvider>
          <Routes>
            {/* Public Pages */}
            <Route
              path="/"
              element={
                <Layout>
                  <HomePage />
                </Layout>
              }
            />
            <Route
              path="/jobs"
              element={
                <Layout>
                  <JobsPage />
                </Layout>
              }
            />
            <Route
              path="/internships"
              element={
                <Layout>
                  <JobsPage
                    presetType="internship"
                    title="Internships"
                    subtitle="Structured internships and early-career learning opportunities across verified hiring teams."
                  />
                </Layout>
              }
            />
            <Route
              path="/remote"
              element={
                <Layout>
                  <JobsPage
                    presetWorkMode="remote"
                    title="Remote jobs"
                    subtitle="Distributed full-time, part-time, and contract positions open to remote candidates."
                  />
                </Layout>
              }
            />
            <Route
              path="/freelance"
              element={
                <Layout>
                  <JobsPage
                    presetType="freelance"
                    title="Freelance projects"
                    subtitle="Scoped contracts, project-based engagements, and hourly consulting briefs."
                  />
                </Layout>
              }
            />
            <Route
              path="/jobs/:id"
              element={
                <Layout>
                  <JobDetailsPage />
                </Layout>
              }
            />
            <Route
              path="/companies"
              element={
                <Layout>
                  <CompaniesPage />
                </Layout>
              }
            />
            <Route
              path="/about"
              element={
                <Layout>
                  <AboutPage />
                </Layout>
              }
            />
            <Route
              path="/contact"
              element={
                <Layout>
                  <ContactPage />
                </Layout>
              }
            />
            <Route
              path="/login"
              element={
                <Layout>
                  <LoginPage />
                </Layout>
              }
            />
            <Route
              path="/register"
              element={
                <Layout>
                  <RegisterPage />
                </Layout>
              }
            />

            {/* Role-Based Dashboards */}
            <Route
              path="/dashboard/seeker"
              element={
                <ProtectedRoute allowedRoles={['job_seeker', 'admin']}>
                  <SeekerDashboard />
                </ProtectedRoute>
              }
            />
            <Route
              path="/dashboard/recruiter"
              element={
                <ProtectedRoute allowedRoles={['recruiter', 'admin']}>
                  <RecruiterDashboard />
                </ProtectedRoute>
              }
            />
            <Route
              path="/dashboard/admin"
              element={
                <ProtectedRoute allowedRoles={['admin']}>
                  <AdminDashboard />
                </ProtectedRoute>
              }
            />

            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </ToastProvider>
      </AuthProvider>
    </BrowserRouter>
  );
}
