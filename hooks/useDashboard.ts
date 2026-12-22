import useSWR from 'swr';
import type { DashboardStats } from '@/types/api';

const fetcher = (url: string) => fetch(url).then((r) => r.json()).then((r) => r.data);

export function useDashboard() {
  const { data, error, isLoading, mutate } = useSWR<DashboardStats>(
    '/api/dashboard/stats',
    fetcher,
    { refreshInterval: 30000 }
  );

  return { stats: data, error, isLoading, mutate };
}
