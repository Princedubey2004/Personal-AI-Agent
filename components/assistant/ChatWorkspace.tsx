'use client';

import { useEffect, useRef, useState } from 'react';
import {
  Send,
  Sparkles,
  Briefcase,
  FileText,
  Code2,
  Globe,
  AlertCircle,
  Loader2,
} from 'lucide-react';
import Button from '@/components/ui/Button';
import Spinner from '@/components/ui/Spinner';
import MessageBubble from './MessageBubble';
import type { Conversation, Message } from '@/types/assistant';

interface ChatWorkspaceProps {
  conversation: Conversation | null;
  messages: Message[];
  isLoadingMessages: boolean;
  sending: boolean;
  pendingUserContent?: string | null;
  streamingContent?: string;
  statusMessage?: string | null;
  activeToolLabel?: string | null;
  error?: string | null;
  userName?: string | null;
  onSendMessage: (content: string) => Promise<void>;
}

const STARTER_PROMPTS = [
  {
    icon: FileText,
    label: 'Analyze my resume',
    prompt: 'Analyze my Backend Engineer resume and suggest ATS improvements.',
  },
  {
    icon: Briefcase,
    label: 'Plan job applications',
    prompt: 'Help me prioritize my active job applications for this week.',
  },
  {
    icon: Code2,
    label: 'Draft technical solution',
    prompt: 'Help me structure a clean TypeScript service for task scheduling.',
  },
  {
    icon: Globe,
    label: 'Research target companies',
    prompt: 'What should I research before interviewing at Stripe or Google?',
  },
];

export default function ChatWorkspace({
  conversation,
  messages,
  isLoadingMessages,
  sending,
  pendingUserContent,
  streamingContent,
  statusMessage,
  activeToolLabel,
  error,
  userName,
  onSendMessage,
}: ChatWorkspaceProps) {
  const [input, setInput] = useState('');
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({
      behavior: sending && streamingContent ? 'auto' : 'smooth',
    });
  }, [messages.length, conversation?.id, pendingUserContent, streamingContent, sending]);

  const handleSubmit = async (e?: React.FormEvent) => {
    e?.preventDefault();
    const trimmed = input.trim();
    if (!trimmed || sending) return;
    setInput('');
    await onSendMessage(trimmed);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSubmit();
    }
  };

  return (
    <div className="flex h-full flex-1 flex-col min-w-0 bg-slate-950/40">
      {/* Chat Header */}
      <div className="flex h-14 shrink-0 items-center justify-between border-b border-slate-800 px-4 sm:px-6">
        <div className="flex items-center gap-2 min-w-0">
          <Sparkles className="h-4 w-4 shrink-0 text-violet-400" />
          <h2 className="truncate text-sm font-semibold text-slate-100">
            {conversation?.title ?? 'Personal Assistant'}
          </h2>
        </div>

        <span className="hidden sm:inline-flex items-center rounded-full border border-slate-700/80 bg-slate-900 px-2.5 py-0.5 text-[11px] font-medium text-slate-400">
          Permanent Assistant Thread
        </span>
      </div>

      {/* Messages Area */}
      <div className="flex-1 overflow-y-auto px-4 py-6 sm:px-6">
        {isLoadingMessages ? (
          <div className="flex h-full items-center justify-center">
            <Spinner size="md" />
          </div>
        ) : messages.length === 0 && !pendingUserContent ? (
          <div className="mx-auto flex h-full max-w-2xl flex-col items-center justify-center text-center">
            <div className="mb-5 flex h-14 w-14 items-center justify-center rounded-2xl border border-violet-500/30 bg-violet-600/20 shadow-lg shadow-violet-950/40">
              <Sparkles className="h-7 w-7 text-violet-300" />
            </div>
            <h3 className="text-xl font-bold text-white">
              Welcome to AI Job Agent
            </h3>
            <p className="mt-2 max-w-md text-sm text-slate-400">
              Your personal assistant workspace. Start a conversation below—your
              chat history is automatically saved to your account.
            </p>

            <div className="mt-8 grid w-full grid-cols-1 gap-3 sm:grid-cols-2">
              {STARTER_PROMPTS.map((item) => (
                <button
                  key={item.label}
                  type="button"
                  onClick={() => setInput(item.prompt)}
                  className="flex items-start gap-3 rounded-xl border border-slate-800 bg-slate-900/60 p-3.5 text-left transition-all hover:border-violet-500/40 hover:bg-slate-800/70"
                >
                  <item.icon className="mt-0.5 h-4 w-4 shrink-0 text-violet-400" />
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-slate-200">
                      {item.label}
                    </p>
                    <p className="mt-0.5 line-clamp-2 text-xs text-slate-500">
                      {item.prompt}
                    </p>
                  </div>
                </button>
              ))}
            </div>
          </div>
        ) : (
          <div className="mx-auto max-w-3xl space-y-6">
            {messages.map((msg) => (
              <MessageBubble
                key={msg.id}
                message={msg}
                userName={userName}
              />
            ))}
            {pendingUserContent && (
              <MessageBubble
                message={{
                  id: 'pending-user',
                  conversationId: conversation?.id ?? '',
                  role: 'USER',
                  content: pendingUserContent,
                  createdAt: new Date().toISOString(),
                }}
                userName={userName}
              />
            )}
            {sending && (
              <div role="status" aria-live="polite">
                {streamingContent ? (
                  <MessageBubble
                    message={{
                      id: 'streaming-assistant',
                      conversationId: conversation?.id ?? '',
                      role: 'ASSISTANT',
                      content: `${streamingContent}▌`,
                      createdAt: new Date().toISOString(),
                    }}
                    userName={userName}
                  />
                ) : (
                  <div className="flex w-full items-start gap-3 justify-start">
                    <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-violet-500/30 bg-violet-600/20 text-violet-300 mt-0.5">
                      <Sparkles className="h-4 w-4 animate-pulse" />
                    </div>
                    <div className="flex flex-col gap-2 rounded-2xl rounded-tl-sm border border-slate-800 bg-slate-900/80 px-4 py-3 text-sm text-slate-200">
                      <div className="flex items-center gap-2">
                        <Loader2 className="h-3.5 w-3.5 animate-spin text-violet-400" />
                        <span>{statusMessage || 'Understanding your request…'}</span>
                      </div>
                      {activeToolLabel && (
                        <div className="inline-flex w-fit items-center gap-1.5 rounded-full border border-violet-500/30 bg-violet-500/10 px-2.5 py-0.5 text-xs text-violet-300">
                          <span className="h-1.5 w-1.5 rounded-full bg-violet-400 animate-pulse" />
                          <span>{activeToolLabel}</span>
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </div>
            )}
            {error && (
              <div
                role="alert"
                className="flex items-start gap-2.5 rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-xs text-red-300"
              >
                <AlertCircle className="h-4 w-4 shrink-0 text-red-400 mt-0.5" />
                <div>
                  <p className="font-medium text-red-200">Task could not be completed</p>
                  <p className="mt-0.5 text-red-300/90">{error}</p>
                </div>
              </div>
            )}
            <div ref={bottomRef} />
          </div>
        )}
      </div>

      {/* Composer */}
      <div className="shrink-0 border-t border-slate-800 bg-slate-900/60 p-4 sm:px-6">
        <form onSubmit={handleSubmit} className="mx-auto max-w-3xl">
          <div className="flex items-end gap-2 rounded-2xl border border-slate-700/80 bg-slate-900 p-2 focus-within:border-violet-500/60 focus-within:ring-2 focus-within:ring-violet-500/20 transition-all">
            <textarea
              id="assistant-message-input"
              rows={1}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder="Message AI Job Agent... (Enter to send, Shift+Enter for new line)"
              className="max-h-40 min-h-[40px] flex-1 resize-none bg-transparent px-3 py-2 text-sm text-slate-100 placeholder:text-slate-500 outline-none"
            />
            <Button
              id="assistant-send-btn"
              type="submit"
              size="sm"
              loading={sending}
              disabled={!input.trim() || sending}
              leftIcon={<Send className="h-3.5 w-3.5" />}
              className="shrink-0 rounded-xl"
            >
              Send
            </Button>
          </div>
          <p className="mt-2 text-center text-[11px] text-slate-500">
            Powered by local Qwen 2.5 3B via Ollama. Conversations are private and persisted per user.
          </p>
        </form>
      </div>
    </div>
  );
}
