'use client';

import { RESUME_CATEGORY_META } from '@/lib/constants';
import type { ResumeCategory } from '@/types/resume';
import { cn } from '@/utils/cn';

interface ResumeCategoryBadgeProps {
  category: ResumeCategory;
  size?: 'sm' | 'md';
  className?: string;
}

export default function ResumeCategoryBadge({
  category,
  size = 'md',
  className,
}: ResumeCategoryBadgeProps) {
  const meta = RESUME_CATEGORY_META[category];
  if (!meta) return null;

  return (
    <span
      className={cn(
        'inline-flex items-center rounded-full font-medium border-0',
        meta.bg,
        meta.color,
        size === 'sm' ? 'px-2 py-0.5 text-xs' : 'px-2.5 py-1 text-xs',
        className
      )}
    >
      {meta.label}
    </span>
  );
}
