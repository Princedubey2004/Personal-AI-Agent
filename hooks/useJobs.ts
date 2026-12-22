import useSWR from 'swr';
import type { Job, JobStatus } from '@/types/job';
import type { PaginatedResponse } from '@/types/api';

const fetcher = (url: string) => fetch(url).then((r) => r.json()).then((r) => r.data);

export function useJobs(params?: { status?: JobStatus; archived?: boolean; search?: string }) {
  const query = new URLSearchParams();
  if (params?.status) query.set('status', params.status);
  if (params?.archived) query.set('archived', 'true');
  if (params?.search) query.set('search', params.search);

  const key = `/api/jobs?${query.toString()}`;
  const { data, error, isLoading, mutate } = useSWR<PaginatedResponse<Job>>(key, fetcher);

  return { jobs: data?.items ?? [], total: data?.meta?.total ?? 0, error, isLoading, mutate };
}

export function useJob(id: string | null) {
  const { data, error, isLoading, mutate } = useSWR<Job>(
    id ? `/api/jobs/${id}` : null,
    fetcher
  );
  return { job: data, error, isLoading, mutate };
}
