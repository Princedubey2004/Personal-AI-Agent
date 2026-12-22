'use client';

import Card, { CardHeader, CardTitle } from '@/components/ui/Card';
import Badge from '@/components/ui/Badge';
import { formatRelative } from '@/utils/formatters';
import { APPLICATION_STATUS_META } from '@/lib/constants';
import { Activity } from 'lucide-react';
import type { Application } from '@/types/application';

interface RecentActivityProps {
  applications: Application[];
  isLoading?: boolean;
}

export default function RecentActivity({ applications, isLoading }: RecentActivityProps) {
  return (
    <Card variant="glass">
      <CardHeader>
        <CardTitle>Recent Activity</CardTitle>
        <Activity className="h-4 w-4 text-slate-500" />
      </CardHeader>

      {isLoading ? (
        <div className="space-y-3">
          {[...Array(4)].map((_, i) => (
            <div key={i} className="h-14 rounded-lg bg-slate-800/60 animate-pulse" />
          ))}
        </div>
      ) : applications.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-12 text-center">
          <Activity className="h-8 w-8 text-slate-700 mb-3" />
          <p className="text-sm text-slate-500">No recent applications</p>
          <p className="text-xs text-slate-600 mt-1">
            Start tracking your job applications
          </p>
        </div>
      ) : (
        <div className="space-y-2">
          {applications.map((app) => {
            const meta = APPLICATION_STATUS_META[app.status];
            return (
              <div
                key={app.id}
                className="flex items-center justify-between rounded-lg bg-slate-800/40 px-4 py-3 hover:bg-slate-800/60 transition-colors"
              >
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium text-slate-200 truncate">
                    {app.job?.companyName ?? 'Unknown Company'}
                  </p>
                  <p className="text-xs text-slate-500 truncate">
                    {app.job?.role ?? 'Unknown Role'} •{' '}
                    {formatRelative(app.createdAt)}
                  </p>
                </div>
                <Badge className={`${meta.bg} ${meta.color} border-0 ml-3 shrink-0`}>
                  {meta.label}
                </Badge>
              </div>
            );
          })}
        </div>
      )}
    </Card>
  );
}
