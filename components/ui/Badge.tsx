'use client';

import { cn } from '@/utils/cn';
import { HTMLAttributes } from 'react';

export interface BadgeProps extends HTMLAttributes<HTMLSpanElement> {
  variant?: 'default' | 'success' | 'warning' | 'danger' | 'info' | 'violet' | 'ghost';
  size?: 'sm' | 'md';
  dot?: boolean;
}

const variantStyles = {
  default: 'bg-slate-700/60 text-slate-300 border border-slate-600/50',
  success: 'bg-green-400/10 text-green-400 border border-green-400/20',
  warning: 'bg-yellow-400/10 text-yellow-400 border border-yellow-400/20',
  danger: 'bg-red-400/10 text-red-400 border border-red-400/20',
  info: 'bg-blue-400/10 text-blue-400 border border-blue-400/20',
  violet: 'bg-violet-400/10 text-violet-400 border border-violet-400/20',
  ghost: 'bg-transparent text-slate-400 border border-slate-700',
};

const sizeStyles = {
  sm: 'px-2 py-0.5 text-xs',
  md: 'px-2.5 py-1 text-xs',
};

const dotColors = {
  default: 'bg-slate-400',
  success: 'bg-green-400',
  warning: 'bg-yellow-400',
  danger: 'bg-red-400',
  info: 'bg-blue-400',
  violet: 'bg-violet-400',
  ghost: 'bg-slate-500',
};

export default function Badge({
  className,
  variant = 'default',
  size = 'md',
  dot = false,
  children,
  ...props
}: BadgeProps) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full font-medium',
        variantStyles[variant],
        sizeStyles[size],
        className
      )}
      {...props}
    >
      {dot && (
        <span
          className={cn('inline-block h-1.5 w-1.5 rounded-full', dotColors[variant])}
        />
      )}
      {children}
    </span>
  );
}
