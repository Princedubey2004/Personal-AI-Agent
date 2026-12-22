'use client';

import { JOB_STATUS_META } from '@/lib/constants';
import type { JobStatus } from '@/types/job';
import { cn } from '@/utils/cn';

interface JobStatusBadgeProps {
  status: JobStatus;
  className?: string;
}

export default function JobStatusBadge({ status, className }: JobStatusBadgeProps) {
  const meta = JOB_STATUS_META[status];
  if (!meta) return null;

  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium',
        meta.bg,
        meta.color,
        className
      )}
    >
      <span className={cn('h-1.5 w-1.5 rounded-full', {
        'bg-green-400': status === 'ACTIVE',
        'bg-red-400': status === 'CLOSED',
        'bg-slate-400': status === 'DRAFT',
      })} />
      {meta.label}
    </span>
  );
}
