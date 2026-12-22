'use client';

import { useState, useSyncExternalStore } from 'react';
import {
  FileText,
  Briefcase,
  ClipboardList,
  TrendingUp,
  Upload,
  Layers,
  Archive,
} from 'lucide-react';
import StatCard from '@/components/dashboard/StatCard';
import RecentActivity from '@/components/dashboard/RecentActivity';
import Modal from '@/components/ui/Modal';
import Button from '@/components/ui/Button';
import ResumeUploadForm from '@/components/resumes/ResumeUploadForm';
import JobForm from '@/components/jobs/JobForm';
import ApplicationForm from '@/components/applications/ApplicationForm';
import { useDashboard } from '@/hooks/useDashboard';
import { RESUME_CATEGORY_META, APPLICATION_STATUS_META } from '@/lib/constants';
import { FullPageSpinner } from '@/components/ui/Spinner';
import useSWR from 'swr';
import { useSession } from 'next-auth/react';
import { getTimeBasedGreeting } from '@/utils/formatters';

function subscribeToGreeting(callback: () => void) {
  const intervalId = setInterval(callback, 60_000);
  return () => clearInterval(intervalId);
}

const fetcher = (url: string) =>
  fetch(url)
    .then((r) => r.json())
    .then((r) => r.data);

export default function DashboardPage() {
  const { data: session } = useSession();
  const { stats, isLoading, mutate } = useDashboard();
  const { data: recentApps, mutate: mutateApps } = useSWR(
    '/api/applications?pageSize=6',
    fetcher
  );

  const [showResumeModal, setShowResumeModal] = useState(false);
  const [showJobModal, setShowJobModal] = useState(false);
  const [showAppModal, setShowAppModal] = useState(false);

  const firstName = session?.user?.name?.split(' ')[0] ?? 'there';
  const greeting = useSyncExternalStore(
    subscribeToGreeting,
    () => getTimeBasedGreeting(),
    () => 'Welcome'
  );

  if (isLoading) return <FullPageSpinner label="Loading dashboard..." />;

  const resumeStats = stats?.resumes;
  const jobStats = stats?.jobs;
  const appStats = stats?.applications;

  return (
    <div className="space-y-8">
      {/* Welcome banner */}
      <div className="relative overflow-hidden rounded-2xl border border-violet-500/20 bg-gradient-to-r from-violet-600/10 via-violet-500/5 to-transparent p-6">
        <div className="absolute -right-8 -top-8 h-40 w-40 rounded-full bg-violet-600/10 blur-3xl" />
        <div className="relative">
          <h1 className="text-2xl font-bold text-white">
            {greeting}, {firstName} 👋
          </h1>
          <p className="mt-1 text-slate-400">
            Here&apos;s your job search overview at a glance.
          </p>
          <div className="mt-4 flex flex-wrap gap-3">
            <Button
              id="quick-upload-resume"
              size="sm"
              onClick={() => setShowResumeModal(true)}
              leftIcon={<Upload className="h-3.5 w-3.5" />}
            >
              Upload Resume
            </Button>
            <Button
              id="quick-add-job"
              size="sm"
              variant="secondary"
              onClick={() => setShowJobModal(true)}
              leftIcon={<Briefcase className="h-3.5 w-3.5" />}
            >
              Add Job
            </Button>
            <Button
              id="quick-track-app"
              size="sm"
              variant="outline"
              onClick={() => setShowAppModal(true)}
              leftIcon={<ClipboardList className="h-3.5 w-3.5" />}
            >
              Track Application
            </Button>
          </div>
        </div>
      </div>

      {/* KPI Stats Grid */}
      <section>
        <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-500 mb-4">
          Overview
        </h2>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <StatCard
            title="Total Resumes"
            value={resumeStats?.total ?? 0}
            subtitle={`${resumeStats?.totalVersions ?? 0} total versions`}
            icon={FileText}
            iconColor="text-violet-400"
            iconBg="bg-violet-400/10"
          />
          <StatCard
            title="Resume Versions"
            value={resumeStats?.totalVersions ?? 0}
            subtitle="Across all resumes"
            icon={Layers}
            iconColor="text-blue-400"
            iconBg="bg-blue-400/10"
          />
          <StatCard
            title="Total Jobs"
            value={jobStats?.total ?? 0}
            subtitle={`${jobStats?.active ?? 0} active`}
            icon={Briefcase}
            iconColor="text-orange-400"
            iconBg="bg-orange-400/10"
          />
          <StatCard
            title="Active Jobs"
            value={jobStats?.active ?? 0}
            subtitle="Currently open"
            icon={TrendingUp}
            iconColor="text-green-400"
            iconBg="bg-green-400/10"
          />
          <StatCard
            title="Archived Jobs"
            value={jobStats?.archived ?? 0}
            subtitle="Closed / archived"
            icon={Archive}
            iconColor="text-slate-400"
            iconBg="bg-slate-400/10"
          />
          <StatCard
            title="Total Applications"
            value={appStats?.total ?? 0}
            subtitle={`${appStats?.recentCount ?? 0} in last 7 days`}
            icon={ClipboardList}
            iconColor="text-pink-400"
            iconBg="bg-pink-400/10"
            trend={
              appStats?.recentCount
                ? { value: appStats.recentCount, label: 'this week' }
                : undefined
            }
          />
        </div>
      </section>

      {/* Bottom row */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Recent activity */}
        <RecentActivity applications={recentApps?.items ?? []} />

        {/* Resume categories breakdown */}
        <div className="space-y-4">
          {/* Resume categories */}
          <div className="rounded-xl border border-slate-700/50 bg-slate-800/60 p-6">
            <h3 className="text-base font-semibold text-slate-100 mb-4">Resume Categories</h3>
            {Object.keys(RESUME_CATEGORY_META).length === 0 ? (
              <p className="text-sm text-slate-500">No resumes yet</p>
            ) : (
              <div className="space-y-3">
                {Object.entries(RESUME_CATEGORY_META).map(([key, meta]) => {
                  const count = resumeStats?.byCategory?.[key] ?? 0;
                  const total = resumeStats?.total ?? 1;
                  const pct = total > 0 ? Math.round((count / total) * 100) : 0;
                  return (
                    <div key={key}>
                      <div className="flex items-center justify-between mb-1">
                        <span className={`text-xs font-medium ${meta.color}`}>{meta.label}</span>
                        <span className="text-xs text-slate-500">{count}</span>
                      </div>
                      <div className="h-1.5 rounded-full bg-slate-700/60">
                        <div
                          className={`h-1.5 rounded-full ${meta.bg.replace('/10', '/60')} transition-all duration-500`}
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Application status breakdown */}
          <div className="rounded-xl border border-slate-700/50 bg-slate-800/60 p-6">
            <h3 className="text-base font-semibold text-slate-100 mb-4">
              Application Status
            </h3>
            <div className="grid grid-cols-2 gap-3">
              {Object.entries(APPLICATION_STATUS_META).map(([status, meta]) => (
                <div
                  key={status}
                  className={`flex items-center justify-between rounded-lg px-3 py-2.5 ${meta.bg}`}
                >
                  <span className={`text-xs font-medium ${meta.color}`}>{meta.label}</span>
                  <span className={`text-sm font-bold ${meta.color}`}>
                    {appStats?.byStatus?.[status] ?? 0}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Modals */}
      <Modal
        isOpen={showResumeModal}
        onClose={() => setShowResumeModal(false)}
        title="Upload Resume"
        description="Upload a PDF and optionally attach your LaTeX source."
        size="lg"
      >
        <ResumeUploadForm
          onSuccess={() => { setShowResumeModal(false); mutate(); }}
          onCancel={() => setShowResumeModal(false)}
        />
      </Modal>

      <Modal
        isOpen={showJobModal}
        onClose={() => setShowJobModal(false)}
        title="Add Job"
        description="Track a new job opportunity."
        size="lg"
      >
        <JobForm
          onSuccess={() => { setShowJobModal(false); mutate(); }}
          onCancel={() => setShowJobModal(false)}
        />
      </Modal>

      <Modal
        isOpen={showAppModal}
        onClose={() => setShowAppModal(false)}
        title="Track Application"
        description="Log a job application and its current status."
        size="md"
      >
        <ApplicationForm
          onSuccess={() => { setShowAppModal(false); mutate(); mutateApps(); }}
          onCancel={() => setShowAppModal(false)}
        />
      </Modal>
    </div>
  );
}
