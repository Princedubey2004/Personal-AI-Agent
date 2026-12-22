'use client';

import { useState } from 'react';
import Input from '@/components/ui/Input';
import Select from '@/components/ui/Select';
import Button from '@/components/ui/Button';
import { JOB_SOURCES } from '@/types/job';
import { Briefcase } from 'lucide-react';
import toast from 'react-hot-toast';

const STATUS_OPTIONS = [
  { value: 'ACTIVE', label: 'Active' },
  { value: 'DRAFT', label: 'Draft' },
  { value: 'CLOSED', label: 'Closed' },
];

const SOURCE_OPTIONS = JOB_SOURCES.map((s) => ({ value: s, label: s }));

interface JobFormProps {
  onSuccess?: () => void;
  onCancel?: () => void;
  initialData?: {
    companyName?: string;
    role?: string;
    jobUrl?: string;
    source?: string;
    status?: string;
    location?: string;
    salaryRange?: string;
    description?: string;
  };
  jobId?: string;
}

export default function JobForm({ onSuccess, onCancel, initialData, jobId }: JobFormProps) {
  const [form, setForm] = useState({
    companyName: initialData?.companyName ?? '',
    role: initialData?.role ?? '',
    jobUrl: initialData?.jobUrl ?? '',
    source: initialData?.source ?? '',
    status: initialData?.status ?? 'ACTIVE',
    location: initialData?.location ?? '',
    salaryRange: initialData?.salaryRange ?? '',
    description: initialData?.description ?? '',
  });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(false);

  const set = (key: string, value: string) =>
    setForm((f) => ({ ...f, [key]: value }));

  const validate = () => {
    const errs: Record<string, string> = {};
    if (!form.companyName.trim()) errs.companyName = 'Company name is required';
    if (!form.role.trim()) errs.role = 'Role is required';
    if (form.jobUrl && !/^https?:\/\//.test(form.jobUrl)) errs.jobUrl = 'Must be a valid URL';
    setErrors(errs);
    return Object.keys(errs).length === 0;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validate()) return;

    setLoading(true);
    try {
      const url = jobId ? `/api/jobs/${jobId}` : '/api/jobs';
      const method = jobId ? 'PATCH' : 'POST';

      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...form,
          jobUrl: form.jobUrl || undefined,
          source: form.source || undefined,
          location: form.location || undefined,
          salaryRange: form.salaryRange || undefined,
          description: form.description || undefined,
        }),
      });

      const data = await res.json();
      if (!res.ok || !data.success) throw new Error(data.error ?? 'Failed');

      toast.success(jobId ? 'Job updated!' : 'Job added!');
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
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Input
          label="Company Name"
          placeholder="e.g. Google"
          value={form.companyName}
          onChange={(e) => set('companyName', e.target.value)}
          error={errors.companyName}
          required
        />
        <Input
          label="Role"
          placeholder="e.g. Senior Backend Engineer"
          value={form.role}
          onChange={(e) => set('role', e.target.value)}
          error={errors.role}
          required
        />
      </div>

      <Input
        label="Job URL"
        placeholder="https://..."
        value={form.jobUrl}
        onChange={(e) => set('jobUrl', e.target.value)}
        error={errors.jobUrl}
        hint="Link to the job posting"
      />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <Select
          label="Source"
          placeholder="Where did you find it?"
          value={form.source}
          onChange={(e) => set('source', e.target.value)}
          options={SOURCE_OPTIONS}
        />
        <Select
          label="Status"
          value={form.status}
          onChange={(e) => set('status', e.target.value)}
          options={STATUS_OPTIONS}
        />
        <Input
          label="Location"
          placeholder="Remote / Mumbai / Bengaluru"
          value={form.location}
          onChange={(e) => set('location', e.target.value)}
        />
      </div>

      <Input
        label="Salary Range"
        placeholder="e.g. ₹18–24 LPA"
        value={form.salaryRange}
        onChange={(e) => set('salaryRange', e.target.value)}
      />

      <div className="flex flex-col gap-1.5">
        <label className="text-sm font-medium text-slate-300">Job Description</label>
        <textarea
          placeholder="Paste the full job description here..."
          value={form.description}
          onChange={(e) => set('description', e.target.value)}
          rows={6}
          className="w-full rounded-lg border border-slate-700/60 bg-slate-800/60 px-3 py-2.5 text-sm text-slate-100 placeholder:text-slate-500 focus:border-violet-500 focus:ring-2 focus:ring-violet-500/20 outline-none transition-all resize-none"
        />
      </div>

      <div className="flex items-center justify-end gap-3 pt-2">
        {onCancel && (
          <Button type="button" variant="ghost" onClick={onCancel}>Cancel</Button>
        )}
        <Button type="submit" loading={loading} leftIcon={<Briefcase className="h-4 w-4" />}>
          {jobId ? 'Update Job' : 'Add Job'}
        </Button>
      </div>
    </form>
  );
}
