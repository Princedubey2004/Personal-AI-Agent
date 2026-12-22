'use client';

import type { ReactNode } from 'react';
import { User, Sparkles, Terminal, Info } from 'lucide-react';
import { format } from 'date-fns';
import { cn } from '@/utils/cn';
import type { Message } from '@/types/assistant';

interface MessageBubbleProps {
  message: Message;
  userName?: string | null;
}

function renderInlineMarkdown(text: string): ReactNode[] {
  const parts = text.split(/(\*\*[^*]+\*\*|`[^`]+`)/g);
  return parts.map((part, idx) => {
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return (
        <strong key={idx} className="font-semibold text-white">
          {part.slice(2, -2)}
        </strong>
      );
    }
    if (part.startsWith('`') && part.endsWith('`') && part.length > 2) {
      return (
        <code
          key={idx}
          className="rounded bg-slate-800 px-1.5 py-0.5 font-mono text-xs text-violet-300"
        >
          {part.slice(1, -1)}
        </code>
      );
    }
    return part;
  });
}

function renderAssistantMarkdown(content: string): ReactNode {
  const segments = content.split(/(```[\s\S]*?```)/g);

  return segments.map((segment, segIdx) => {
    if (segment.startsWith('```') && segment.endsWith('```')) {
      const inner = segment.slice(3, -3).replace(/^[a-zA-Z0-9_-]+\n/, '');
      return (
        <pre
          key={segIdx}
          className="my-2 overflow-x-auto rounded-xl border border-slate-800 bg-slate-950/90 p-3 font-mono text-xs text-slate-200"
        >
          <code>{inner.trim()}</code>
        </pre>
      );
    }

    const lines = segment.split('\n');
    return (
      <div key={segIdx} className="space-y-1.5">
        {lines.map((line, lineIdx) => {
          const trimmed = line.trim();
          if (!trimmed) {
            return <div key={lineIdx} className="h-1" />;
          }
          if (trimmed.startsWith('### ')) {
            return (
              <h4 key={lineIdx} className="text-sm font-semibold text-white pt-1">
                {renderInlineMarkdown(trimmed.slice(4))}
              </h4>
            );
          }
          if (trimmed.startsWith('## ')) {
            return (
              <h3 key={lineIdx} className="text-base font-semibold text-white pt-1">
                {renderInlineMarkdown(trimmed.slice(3))}
              </h3>
            );
          }
          if (/^[-*]\s+/.test(trimmed)) {
            return (
              <div key={lineIdx} className="flex items-start gap-2 pl-1">
                <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-violet-400" />
                <span className="flex-1">
                  {renderInlineMarkdown(trimmed.replace(/^[-*]\s+/, ''))}
                </span>
              </div>
            );
          }
          const numMatch = trimmed.match(/^(\d+\.)\s+(.*)$/);
          if (numMatch) {
            return (
              <div key={lineIdx} className="flex items-start gap-2 pl-1">
                <span className="shrink-0 font-semibold text-violet-300">
                  {numMatch[1]}
                </span>
                <span className="flex-1">{renderInlineMarkdown(numMatch[2])}</span>
              </div>
            );
          }
          return <p key={lineIdx}>{renderInlineMarkdown(line)}</p>;
        })}
      </div>
    );
  });
}

export default function MessageBubble({ message, userName }: MessageBubbleProps) {
  const isUser = message.role === 'USER';
  const isSystem = message.role === 'SYSTEM';
  const isTool = message.role === 'TOOL';
  const timestamp = format(new Date(message.createdAt), 'h:mm a');

  return (
    <div
      className={cn(
        'flex w-full gap-3',
        isUser ? 'justify-end' : 'justify-start'
      )}
    >
      {!isUser && (
        <div
          className={cn(
            'flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border mt-0.5',
            isTool
              ? 'border-amber-500/30 bg-amber-500/10 text-amber-400'
              : isSystem
              ? 'border-slate-700 bg-slate-800 text-slate-400'
              : 'border-violet-500/30 bg-violet-600/20 text-violet-300'
          )}
        >
          {isTool ? (
            <Terminal className="h-4 w-4" />
          ) : isSystem ? (
            <Info className="h-4 w-4" />
          ) : (
            <Sparkles className="h-4 w-4" />
          )}
        </div>
      )}

      <div
        className={cn(
          'flex max-w-[85%] flex-col gap-1 sm:max-w-[75%]',
          isUser ? 'items-end' : 'items-start'
        )}
      >
        <div className="flex items-center gap-2 px-1 text-[11px] text-slate-500">
          <span className="font-medium text-slate-400">
            {isUser
              ? userName || 'You'
              : isTool
              ? 'Tool Output'
              : isSystem
              ? 'System'
              : 'AI Job Agent'}
          </span>
          <span>•</span>
          <time dateTime={message.createdAt}>{timestamp}</time>
        </div>

        <div
          className={cn(
            'rounded-2xl px-4 py-3 text-sm leading-relaxed break-words',
            isUser
              ? 'whitespace-pre-wrap bg-violet-600 text-white shadow-lg shadow-violet-950/40 rounded-tr-sm'
              : isTool
              ? 'whitespace-pre-wrap border border-amber-500/20 bg-slate-900/90 font-mono text-xs text-amber-200 rounded-tl-sm'
              : 'border border-slate-800 bg-slate-900/80 text-slate-100 rounded-tl-sm'
          )}
        >
          {!isUser && !isTool && !isSystem
            ? renderAssistantMarkdown(message.content)
            : message.content}
        </div>
      </div>

      {isUser && (
        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-slate-700 bg-slate-800 text-slate-300 mt-0.5">
          <User className="h-4 w-4" />
        </div>
      )}
    </div>
  );
}
