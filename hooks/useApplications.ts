import useSWR from 'swr';
import type { Application, ApplicationStatus } from '@/types/application';
import type { PaginatedResponse } from '@/types/api';

const fetcher = (url: string) => fetch(url).then((r) => r.json()).then((r) => r.data);

export function useApplications(params?: { status?: ApplicationStatus }) {
  const query = new URLSearchParams();
  if (params?.status) query.set('status', params.status);

  const key = `/api/applications?${query.toString()}`;
  const { data, error, isLoading, mutate } = useSWR<PaginatedResponse<Application>>(key, fetcher);

  return {
    applications: data?.items ?? [],
    total: data?.meta?.total ?? 0,
    error,
    isLoading,
    mutate,
  };
}

export function useApplication(id: string | null) {
  const { data, error, isLoading, mutate } = useSWR<Application>(
    id ? `/api/applications/${id}` : null,
    fetcher
  );
  return { application: data, error, isLoading, mutate };
}
