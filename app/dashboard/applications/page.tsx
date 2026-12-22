'use client';

import { useState } from 'react';
import { Plus, ClipboardList, Trash2, FileText } from 'lucide-react';
import Button from '@/components/ui/Button';
import PageHeader from '@/components/layout/PageHeader';
import Modal from '@/components/ui/Modal';
import ApplicationForm from '@/components/applications/ApplicationForm';
import ApplicationStatusBadge from '@/components/applications/ApplicationStatusBadge';
import Card from '@/components/ui/Card';
import { FullPageSpinner } from '@/components/ui/Spinner';
import { useApplications } from '@/hooks/useApplications';
import { APPLICATION_STATUSES } from '@/types/application';
import { formatRelative } from '@/utils/formatters';
import type { Application, ApplicationStatus } from '@/types/application';
import toast from 'react-hot-toast';

const STATUS_FILTER_OPTIONS = [
  { value: '', label: 'All Status' },
  ...APPLICATION_STATUSES.map((s) => ({ value: s.value, label: s.label })),
];

const NEXT_STATUS_MAP: Record<ApplicationStatus, ApplicationStatus | null> = {
  PENDING: 'APPLIED',
  APPLIED: 'INTERVIEW',
  INTERVIEW: 'OFFER',
  OFFER: null,
  REJECTED: null,
};

export default function ApplicationsPage() {
  const [statusFilter, setStatusFilter] = useState<ApplicationStatus | ''>('');
  const [showAdd, setShowAdd] = useState(false);

  const { applications, total, isLoading, mutate } = useApplications({
    status: statusFilter || undefined,
  });

  const handleStatusUpdate = async (app: Application, status: ApplicationStatus) => {
    try {
      const res = await fetch(`/api/applications/${app.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status }),
      });
      if (!res.ok) throw new Error();
      toast.success(`Status updated to ${status}`);
      mutate();
    } catch {
      toast.error('Failed to update status');
    }
  };

  const handleDelete = async (app: Application) => {
    if (!confirm('Delete this application?')) return;
    try {
      const res = await fetch(`/api/applications/${app.id}`, { method: 'DELETE' });
      if (!res.ok) throw new Error();
      toast.success('Application deleted');
      mutate();
    } catch {
      toast.error('Failed to delete');
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Applications"
        description={`${total} application${total !== 1 ? 's' : ''} tracked`}
        actions={
          <Button
            id="add-application-btn"
            onClick={() => setShowAdd(true)}
            leftIcon={<Plus className="h-4 w-4" />}
          >
            Track Application
          </Button>
        }
      />

      {/* Status filter tabs */}
      <div className="flex items-center gap-2 flex-wrap">
        {STATUS_FILTER_OPTIONS.map((opt) => (
          <button
            key={opt.value}
            onClick={() => setStatusFilter(opt.value as ApplicationStatus | '')}
            className={`rounded-full px-3.5 py-1.5 text-xs font-medium transition-all duration-200 ${
              statusFilter === opt.value
                ? 'bg-violet-600 text-white'
                : 'bg-slate-800 text-slate-400 hover:bg-slate-700 hover:text-slate-200'
            }`}
          >
            {opt.label}
          </button>
        ))}
      </div>

      {isLoading ? (
        <FullPageSpinner label="Loading applications..." />
      ) : applications.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-24 text-center">
          <div className="flex h-20 w-20 items-center justify-center rounded-2xl bg-slate-800/60 mb-4">
            <ClipboardList className="h-10 w-10 text-slate-600" />
          </div>
          <h3 className="text-lg font-semibold text-slate-300">No applications found</h3>
          <p className="mt-1 text-sm text-slate-500">
            {statusFilter ? 'Try a different status filter' : 'Start tracking your job applications'}
          </p>
          {!statusFilter && (
            <Button
              className="mt-6"
              onClick={() => setShowAdd(true)}
              leftIcon={<Plus className="h-4 w-4" />}
            >
              Track Your First Application
            </Button>
          )}
        </div>
      ) : (
        <div className="space-y-3">
          {applications.map((app: Application) => {
            const nextStatus = NEXT_STATUS_MAP[app.status];

            return (
              <Card key={app.id} variant="glass" className="group">
                <div className="flex items-start justify-between gap-4">
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-3 flex-wrap">
                      <h3 className="font-semibold text-slate-100">
                        {app.job?.companyName ?? 'Unknown Company'}
                      </h3>
                      <ApplicationStatusBadge status={app.status} />
                    </div>
                    <p className="mt-0.5 text-sm text-slate-400">
                      {app.job?.role ?? 'Unknown Role'}
                    </p>
                    {app.resume && (
                      <div className="mt-1.5 flex items-center gap-1.5 text-xs text-slate-500">
                        <FileText className="h-3.5 w-3.5" />
                        {app.resume.title}
                      </div>
                    )}
                    {app.notes && (
                      <p className="mt-2 text-xs text-slate-500 line-clamp-2 italic">
                        &ldquo;{app.notes}&rdquo;
                      </p>
                    )}
                    <p className="mt-2 text-xs text-slate-600">
                      Applied {formatRelative(app.appliedAt)}
                    </p>
                  </div>

                  {/* Actions */}
                  <div className="flex shrink-0 flex-col gap-2 items-end opacity-0 group-hover:opacity-100 transition-opacity">
                    {nextStatus && (
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => handleStatusUpdate(app, nextStatus)}
                        className="text-xs"
                      >
                        Mark {nextStatus}
                      </Button>
                    )}
                    {app.status !== 'REJECTED' && (
                      <Button
                        size="sm"
                        variant="danger"
                        onClick={() => handleStatusUpdate(app, 'REJECTED')}
                        className="text-xs"
                      >
                        Rejected
                      </Button>
                    )}
                    <button
                      onClick={() => handleDelete(app)}
                      className="rounded-lg p-1.5 text-slate-500 hover:bg-red-500/10 hover:text-red-400 transition-colors"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      <Modal
        isOpen={showAdd}
        onClose={() => setShowAdd(false)}
        title="Track Application"
        description="Log a new job application."
        size="md"
      >
        <ApplicationForm
          onSuccess={() => { setShowAdd(false); mutate(); }}
          onCancel={() => setShowAdd(false)}
        />
      </Modal>
    </div>
  );
}
