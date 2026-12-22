import useSWR from 'swr';
import type { Conversation, Message } from '@/types/assistant';

const fetcher = async (url: string) => {
  const res = await fetch(url);
  const json = await res.json();
  if (!res.ok || !json.success) {
    throw new Error(json.error ?? 'Request failed');
  }
  return json.data;
};

export function usePermanentConversation() {
  const { data, error, isLoading, mutate } = useSWR<Conversation>(
    '/api/assistant',
    fetcher
  );

  return {
    conversation: data ?? null,
    messages: data?.messages ?? [],
    error,
    isLoading,
    mutate,
  };
}

export function useConversations(options: { archived?: boolean; search?: string } = {}) {
  const params = new URLSearchParams();
  if (options.archived) params.set('archived', 'true');
  if (options.search) params.set('search', options.search);
  const query = params.toString();

  const { data, error, isLoading, mutate } = useSWR<Conversation[]>(
    `/api/conversations${query ? `?${query}` : ''}`,
    fetcher
  );

  return {
    conversations: data ?? [],
    error,
    isLoading,
    mutate,
  };
}

export function useConversationMessages(conversationId: string | null) {
  const { data, error, isLoading, mutate } = useSWR<Message[]>(
    conversationId ? `/api/conversations/${conversationId}/messages` : null,
    fetcher
  );

  return {
    messages: data ?? [],
    error,
    isLoading,
    mutate,
  };
}
