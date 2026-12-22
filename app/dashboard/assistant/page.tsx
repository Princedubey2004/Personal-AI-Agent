'use client';

import { useRef, useState } from 'react';
import { useSession } from 'next-auth/react';
import toast from 'react-hot-toast';
import ChatWorkspace from '@/components/assistant/ChatWorkspace';
import { usePermanentConversation } from '@/hooks/useConversations';

type StreamPhase = 'planning' | 'executing' | 'tool' | 'synthesizing';

interface StreamEvent {
  type: 'status' | 'delta' | 'done' | 'error';
  phase?: StreamPhase;
  toolName?: string;
  content?: string;
  error?: string;
  messageId?: string | null;
}

const TOOL_DISPLAY_LABELS: Record<string, string> = {
  list_jobs: 'Retrieving tracked jobs',
  list_resumes: 'Loading your resumes',
  get_dashboard_stats: 'Calculating dashboard statistics',
};

function getFriendlyToolLabel(toolName?: string): string {
  if (!toolName) return 'Running assistant task';
  return TOOL_DISPLAY_LABELS[toolName] ?? 'Running assistant task';
}

export default function AssistantPage() {
  const { data: session } = useSession();
  const [sending, setSending] = useState(false);
  const [pendingUserContent, setPendingUserContent] = useState<string | null>(null);
  const [streamingContent, setStreamingContent] = useState('');
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [activeToolLabel, setActiveToolLabel] = useState<string | null>(null);
  const [chatError, setChatError] = useState<string | null>(null);
  const inFlightRef = useRef(false);

  const {
    conversation,
    messages,
    isLoading,
    mutate,
  } = usePermanentConversation();

  const handleSendMessage = async (content: string) => {
    if (inFlightRef.current) return;
    inFlightRef.current = true;
    setSending(true);
    setChatError(null);
    setPendingUserContent(content);
    setStreamingContent('');
    setStatusMessage('Understanding your request…');
    setActiveToolLabel(null);

    try {
      let targetConversationId = conversation?.id;

      if (!targetConversationId) {
        const initRes = await fetch('/api/assistant');
        const initJson = await initRes.json();
        if (!initRes.ok || !initJson.success) {
          throw new Error(initJson.error ?? 'Failed to load assistant conversation');
        }
        targetConversationId = initJson.data.id;
      }

      const res = await fetch(
        `/api/conversations/${targetConversationId}/chat`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ content }),
        }
      );

      if (!res.ok) {
        const errJson = await res.json().catch(() => null);
        throw new Error(errJson?.error ?? `Request failed (${res.status})`);
      }

      if (!res.body) {
        throw new Error('Empty response stream');
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';
      let streamError: string | null = null;

      while (true) {
        const { value, done } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const events = buffer.split('\n\n');
        buffer = events.pop() ?? '';

        for (const rawEvent of events) {
          const line = rawEvent
            .split('\n')
            .find((l) => l.startsWith('data: '));
          if (!line) continue;

          const payload = JSON.parse(line.slice(6)) as StreamEvent;
          if (payload.type === 'status') {
            if (payload.phase === 'planning') {
              setStatusMessage('Creating an execution plan…');
            } else if (payload.phase === 'executing') {
              setStatusMessage('Executing plan…');
            } else if (payload.phase === 'tool') {
              const friendly = getFriendlyToolLabel(payload.toolName);
              setStatusMessage(`${friendly}…`);
              setActiveToolLabel(friendly);
            } else if (payload.phase === 'synthesizing') {
              setStatusMessage('Preparing your results…');
              setActiveToolLabel(null);
            }
          } else if (payload.type === 'delta' && payload.content) {
            setStreamingContent((prev) => prev + payload.content);
          } else if (payload.type === 'error') {
            streamError = payload.error ?? 'Assistant failed to respond';
          }
        }
      }

      if (streamError) {
        throw new Error(streamError);
      }

      await mutate();
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Failed to get assistant response';
      setChatError(message);
      toast.error(message);
      await mutate();
    } finally {
      setPendingUserContent(null);
      setStreamingContent('');
      setStatusMessage(null);
      setActiveToolLabel(null);
      setSending(false);
      inFlightRef.current = false;
    }
  };

  return (
    <div className="flex h-[calc(100vh-8rem)] overflow-hidden rounded-2xl border border-slate-800 bg-slate-900/40 shadow-2xl">
      <ChatWorkspace
        conversation={conversation}
        messages={messages}
        isLoadingMessages={isLoading}
        sending={sending}
        pendingUserContent={pendingUserContent}
        streamingContent={streamingContent}
        statusMessage={statusMessage}
        activeToolLabel={activeToolLabel}
        error={chatError}
        userName={session?.user?.name}
        onSendMessage={handleSendMessage}
      />
    </div>
  );
}
