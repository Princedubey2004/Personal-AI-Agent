'use client';

import { cn } from '@/utils/cn';
import { HTMLAttributes, forwardRef } from 'react';

export interface CardProps extends HTMLAttributes<HTMLDivElement> {
  variant?: 'default' | 'glass' | 'bordered' | 'elevated';
  padding?: 'none' | 'sm' | 'md' | 'lg';
  hover?: boolean;
}

const variantStyles = {
  default: 'bg-slate-800/60 border border-slate-700/50',
  glass:
    'bg-slate-900/40 backdrop-blur-md border border-slate-700/30 shadow-xl shadow-black/20',
  bordered: 'bg-slate-800/40 border border-slate-600/60',
  elevated:
    'bg-slate-800/80 border border-slate-700/40 shadow-2xl shadow-black/30',
};

const paddingStyles = {
  none: '',
  sm: 'p-4',
  md: 'p-6',
  lg: 'p-8',
};

const Card = forwardRef<HTMLDivElement, CardProps>(
  (
    {
      className,
      variant = 'default',
      padding = 'md',
      hover = false,
      children,
      ...props
    },
    ref
  ) => {
    return (
      <div
        ref={ref}
        className={cn(
          'rounded-xl',
          variantStyles[variant],
          paddingStyles[padding],
          hover &&
            'transition-all duration-200 hover:border-violet-500/30 hover:shadow-violet-900/10 cursor-pointer',
          className
        )}
        {...props}
      >
        {children}
      </div>
    );
  }
);

Card.displayName = 'Card';

export const CardHeader = ({
  children,
  className,
  ...props
}: HTMLAttributes<HTMLDivElement>) => (
  <div
    className={cn('flex items-center justify-between mb-4', className)}
    {...props}
  >
    {children}
  </div>
);

export const CardTitle = ({
  children,
  className,
  ...props
}: HTMLAttributes<HTMLHeadingElement>) => (
  <h3
    className={cn('text-base font-semibold text-slate-100', className)}
    {...props}
  >
    {children}
  </h3>
);

export default Card;
