'use client';

import { cn } from '@/utils/cn';
import Card from '@/components/ui/Card';
import { LucideIcon } from 'lucide-react';

interface StatCardProps {
  title: string;
  value: number | string;
  subtitle?: string;
  icon: LucideIcon;
  iconColor?: string;
  iconBg?: string;
  trend?: { value: number; label: string };
  className?: string;
}

export default function StatCard({
  title,
  value,
  subtitle,
  icon: Icon,
  iconColor = 'text-violet-400',
  iconBg = 'bg-violet-400/10',
  trend,
  className,
}: StatCardProps) {
  return (
    <Card
      variant="glass"
      className={cn('group relative overflow-hidden', className)}
      hover
    >
      {/* Ambient glow */}
      <div className="absolute -right-4 -top-4 h-24 w-24 rounded-full bg-violet-600/5 blur-2xl group-hover:bg-violet-600/10 transition-all duration-500" />

      <div className="flex items-start justify-between">
        <div>
          <p className="text-xs font-medium text-slate-400 uppercase tracking-wider">{title}</p>
          <p className="mt-2 text-3xl font-bold text-slate-100 tabular-nums">{value}</p>
          {subtitle && (
            <p className="mt-1 text-xs text-slate-500">{subtitle}</p>
          )}
          {trend && (
            <div className="mt-2 flex items-center gap-1">
              <span
                className={cn(
                  'text-xs font-medium',
                  trend.value >= 0 ? 'text-green-400' : 'text-red-400'
                )}
              >
                {trend.value >= 0 ? '+' : ''}{trend.value}
              </span>
              <span className="text-xs text-slate-500">{trend.label}</span>
            </div>
          )}
        </div>
        <div className={cn('rounded-xl p-3', iconBg)}>
          <Icon className={cn('h-6 w-6', iconColor)} />
        </div>
      </div>
    </Card>
  );
}
