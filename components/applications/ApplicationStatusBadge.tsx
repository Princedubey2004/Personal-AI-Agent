'use client';

import { APPLICATION_STATUS_META } from '@/lib/constants';
import type { ApplicationStatus } from '@/types/application';
import { cn } from '@/utils/cn';

interface ApplicationStatusBadgeProps {
  status: ApplicationStatus;
  className?: string;
}

export default function ApplicationStatusBadge({
  status,
  className,
}: ApplicationStatusBadgeProps) {
  const meta = APPLICATION_STATUS_META[status];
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
        'bg-yellow-400': status === 'PENDING',
        'bg-blue-400': status === 'APPLIED',
        'bg-violet-400': status === 'INTERVIEW',
        'bg-green-400': status === 'OFFER',
        'bg-red-400': status === 'REJECTED',
      })} />
      {meta.label}
    </span>
  );
}
