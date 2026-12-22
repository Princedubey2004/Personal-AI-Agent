'use client';

import { useState, useEffect } from 'react';
import Select from '@/components/ui/Select';
import Input from '@/components/ui/Input';
import Button from '@/components/ui/Button';
import { ClipboardList } from 'lucide-react';
import { APPLICATION_STATUSES } from '@/types/application';
import toast from 'react-hot-toast';

const STATUS_OPTIONS = APPLICATION_STATUSES.map((s) => ({
  value: s.value,
  label: s.label,
}));

interface ApplicationFormProps {
  onSuccess?: () => void;
  onCancel?: () => void;
  prefilledJobId?: string;
}

interface JobOption {
  id: string;
  companyName: string;
  role: string;
}

interface ResumeOption {
  id: string;
  title: string;
  category: string;
}

export default function ApplicationForm({
  onSuccess,
  onCancel,
  prefilledJobId,
}: ApplicationFormProps) {
  const [jobId, setJobId] = useState(prefilledJobId ?? '');
  const [resumeId, setResumeId] = useState('');
  const [status, setStatus] = useState('PENDING');
  const [notes, setNotes] = useState('');
  const [appliedAt, setAppliedAt] = useState(
    new Date().toISOString().split('T')[0]
  );
  const [jobs, setJobs] = useState<JobOption[]>([]);
  const [resumes, setResumes] = useState<ResumeOption[]>([]);
  const [loading, setLoading] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});

  useEffect(() => {
    Promise.all([
      fetch('/api/jobs').then((r) => r.json()),
      fetch('/api/resumes').then((r) => r.json()),
    ]).then(([jobsData, resumesData]) => {
      setJobs(jobsData.data?.items ?? []);
      setResumes(resumesData.data ?? []);
    });
  }, []);

  const jobOptions = jobs.map((j) => ({
    value: j.id,
    label: `${j.companyName} — ${j.role}`,
  }));

  const resumeOptions = resumes.map((r) => ({
    value: r.id,
    label: r.title,
  }));

  const validate = () => {
    const errs: Record<string, string> = {};
    if (!jobId) errs.jobId = 'Job is required';
    setErrors(errs);
    return Object.keys(errs).length === 0;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validate()) return;

    setLoading(true);
    try {
      const res = await fetch('/api/applications', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          jobId,
          resumeId: resumeId || undefined,
          status,
          notes: notes || undefined,
          appliedAt: new Date(appliedAt).toISOString(),
        }),
      });

      const data = await res.json();
      if (!res.ok || !data.success) throw new Error(data.error ?? 'Failed');

      toast.success('Application tracked!');
      onSuccess?.();
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Something went wrong';
      toast.error(message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-5">
      <Select
        label="Job"
        placeholder="Select a job..."
        value={jobId}
        onChange={(e) => setJobId(e.target.value)}
        options={jobOptions}
        error={errors.jobId}
      />

      <Select
        label="Resume Used"
        placeholder="Select a resume (optional)..."
        value={resumeId}
        onChange={(e) => setResumeId(e.target.value)}
        options={resumeOptions}
        hint="Which resume did you apply with?"
      />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Select
          label="Status"
          value={status}
          onChange={(e) => setStatus(e.target.value)}
          options={STATUS_OPTIONS}
        />
        <Input
          label="Applied Date"
          type="date"
          value={appliedAt}
          onChange={(e) => setAppliedAt(e.target.value)}
        />
      </div>

      <div className="flex flex-col gap-1.5">
        <label className="text-sm font-medium text-slate-300">Notes</label>
        <textarea
          placeholder="Any notes about this application..."
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          rows={3}
          className="w-full rounded-lg border border-slate-700/60 bg-slate-800/60 px-3 py-2.5 text-sm text-slate-100 placeholder:text-slate-500 focus:border-violet-500 focus:ring-2 focus:ring-violet-500/20 outline-none transition-all resize-none"
        />
      </div>

      <div className="flex items-center justify-end gap-3 pt-2">
        {onCancel && (
          <Button type="button" variant="ghost" onClick={onCancel}>Cancel</Button>
        )}
        <Button
          type="submit"
          loading={loading}
          leftIcon={<ClipboardList className="h-4 w-4" />}
        >
          Track Application
        </Button>
      </div>
    </form>
  );
}
