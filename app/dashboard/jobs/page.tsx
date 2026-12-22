'use client';

import { useState } from 'react';
import {
  Plus, Search, Briefcase, ExternalLink, MapPin, DollarSign, Trash2,
} from 'lucide-react';
import Button from '@/components/ui/Button';
import PageHeader from '@/components/layout/PageHeader';
import Modal from '@/components/ui/Modal';
import JobForm from '@/components/jobs/JobForm';
import JobStatusBadge from '@/components/jobs/JobStatusBadge';
import Input from '@/components/ui/Input';
import Select from '@/components/ui/Select';
import { FullPageSpinner } from '@/components/ui/Spinner';
import Card from '@/components/ui/Card';
import { useJobs } from '@/hooks/useJobs';
import { formatRelative, truncate } from '@/utils/formatters';
import type { Job, JobStatus } from '@/types/job';
import toast from 'react-hot-toast';

const STATUS_FILTER_OPTIONS = [
  { value: '', label: 'All Status' },
  { value: 'ACTIVE', label: 'Active' },
  { value: 'CLOSED', label: 'Closed' },
  { value: 'DRAFT', label: 'Draft' },
];

export default function JobsPage() {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<JobStatus | ''>('');
  const [showAddJob, setShowAddJob] = useState(false);
  const [editJob, setEditJob] = useState<Job | null>(null);

  const { jobs, total, isLoading, mutate } = useJobs({
    search: search || undefined,
    status: statusFilter || undefined,
  });

  const handleDelete = async (job: Job) => {
    if (!confirm(`Archive "${job.role}" at ${job.companyName}?`)) return;
    try {
      const res = await fetch(`/api/jobs/${job.id}`, { method: 'DELETE' });
      if (!res.ok) throw new Error();
      toast.success('Job archived');
      mutate();
    } catch {
      toast.error('Failed to archive job');
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Jobs"
        description={`${total} job${total !== 1 ? 's' : ''} tracked`}
        actions={
          <Button
            id="add-job-btn"
            onClick={() => setShowAddJob(true)}
            leftIcon={<Plus className="h-4 w-4" />}
          >
            Add Job
          </Button>
        }
      />

      {/* Filters */}
      <div className="flex flex-col gap-3 sm:flex-row">
        <div className="flex-1">
          <Input
            placeholder="Search by company or role..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            leftIcon={<Search className="h-4 w-4" />}
          />
        </div>
        <div className="w-full sm:w-44">
          <Select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as JobStatus | '')}
            options={STATUS_FILTER_OPTIONS}
          />
        </div>
      </div>

      {isLoading ? (
        <FullPageSpinner label="Loading jobs..." />
      ) : jobs.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-24 text-center">
          <div className="flex h-20 w-20 items-center justify-center rounded-2xl bg-slate-800/60 mb-4">
            <Briefcase className="h-10 w-10 text-slate-600" />
          </div>
          <h3 className="text-lg font-semibold text-slate-300">No jobs found</h3>
          <p className="mt-1 text-sm text-slate-500 max-w-xs">
            {search || statusFilter
              ? 'Try clearing your filters'
              : 'Start tracking job opportunities you find'}
          </p>
          {!search && !statusFilter && (
            <Button
              className="mt-6"
              onClick={() => setShowAddJob(true)}
              leftIcon={<Plus className="h-4 w-4" />}
            >
              Add Your First Job
            </Button>
          )}
        </div>
      ) : (
        <div className="space-y-3">
          {jobs.map((job: Job) => (
            <Card
              key={job.id}
              variant="glass"
              className="group"
              hover
            >
              <div className="flex items-start justify-between gap-4">
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-3 flex-wrap">
                    <h3 className="font-semibold text-slate-100">{job.role}</h3>
                    <JobStatusBadge status={job.status} />
                  </div>
                  <div className="mt-1 flex items-center gap-3 flex-wrap text-sm text-slate-400">
                    <span className="font-medium text-slate-300">{job.companyName}</span>
                    {job.location && (
                      <span className="flex items-center gap-1">
                        <MapPin className="h-3.5 w-3.5" /> {job.location}
                      </span>
                    )}
                    {job.salaryRange && (
                      <span className="flex items-center gap-1">
                        <DollarSign className="h-3.5 w-3.5" /> {job.salaryRange}
                      </span>
                    )}
                    {job.source && (
                      <span className="text-slate-500 text-xs">via {job.source}</span>
                    )}
                  </div>
                  {job.description && (
                    <p className="mt-2 text-xs text-slate-500 line-clamp-2">
                      {truncate(job.description, 200)}
                    </p>
                  )}
                  <div className="mt-2 flex items-center gap-3 text-xs text-slate-600">
                    <span>Added {formatRelative(job.createdAt)}</span>
                    {job._count && job._count.applications > 0 && (
                      <span>
                        {job._count.applications} application(s)
                      </span>
                    )}
                  </div>
                </div>

                {/* Actions */}
                <div className="flex shrink-0 items-center gap-2 opacity-0 group-hover:opacity-100 transition-opacity">
                  {job.jobUrl && (
                    <a
                      href={job.jobUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="rounded-lg p-2 text-slate-400 hover:bg-slate-700 hover:text-slate-200 transition-colors"
                      title="View job posting"
                    >
                      <ExternalLink className="h-4 w-4" />
                    </a>
                  )}
                  <button
                    onClick={() => setEditJob(job)}
                    className="rounded-lg px-3 py-1.5 text-xs text-slate-400 hover:bg-slate-700 hover:text-slate-200 transition-colors"
                  >
                    Edit
                  </button>
                  <button
                    onClick={() => handleDelete(job)}
                    className="rounded-lg p-2 text-slate-500 hover:bg-red-500/10 hover:text-red-400 transition-colors"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            </Card>
          ))}
        </div>
      )}

      {/* Add Job Modal */}
      <Modal
        isOpen={showAddJob}
        onClose={() => setShowAddJob(false)}
        title="Add Job"
        description="Track a new job opportunity."
        size="lg"
      >
        <JobForm
          onSuccess={() => { setShowAddJob(false); mutate(); }}
          onCancel={() => setShowAddJob(false)}
        />
      </Modal>

      {/* Edit Job Modal */}
      <Modal
        isOpen={!!editJob}
        onClose={() => setEditJob(null)}
        title="Edit Job"
        size="lg"
      >
        {editJob && (
          <JobForm
            jobId={editJob.id}
            initialData={{
              companyName: editJob.companyName,
              role: editJob.role,
              jobUrl: editJob.jobUrl ?? '',
              source: editJob.source ?? '',
              status: editJob.status,
              location: editJob.location ?? '',
              salaryRange: editJob.salaryRange ?? '',
              description: editJob.description ?? '',
            }}
            onSuccess={() => { setEditJob(null); mutate(); }}
            onCancel={() => setEditJob(null)}
          />
        )}
      </Modal>
    </div>
  );
}
