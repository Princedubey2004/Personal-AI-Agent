import useSWR from 'swr';
import type { Resume } from '@/types/resume';

const fetcher = (url: string) => fetch(url).then((r) => r.json()).then((r) => r.data);

export function useResumes() {
  const { data, error, isLoading, mutate } = useSWR<Resume[]>('/api/resumes', fetcher);
  return { resumes: data ?? [], error, isLoading, mutate };
}

export function useResume(id: string | null) {
  const { data, error, isLoading, mutate } = useSWR<Resume>(
    id ? `/api/resumes/${id}` : null,
    fetcher
  );
  return { resume: data, error, isLoading, mutate };
}
