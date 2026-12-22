'use client';

import { useState } from 'react';
import {
  Plus,
  Search,
  Pin,
  PinOff,
  Archive,
  ArchiveRestore,
  Trash2,
  Pencil,
  Check,
  X,
  MessageSquare,
} from 'lucide-react';
import Button from '@/components/ui/Button';
import Input from '@/components/ui/Input';
import Spinner from '@/components/ui/Spinner';
import { cn } from '@/utils/cn';
import type { Conversation } from '@/types/assistant';

interface ConversationSidebarProps {
  conversations: Conversation[];
  activeId: string | null;
  search: string;
  showArchived: boolean;
  isLoading: boolean;
  creating: boolean;
  onSearchChange: (value: string) => void;
  onToggleArchived: () => void;
  onSelect: (id: string) => void;
  onNewChat: () => void;
  onRename: (id: string, title: string) => Promise<void>;
  onTogglePin: (conversation: Conversation) => Promise<void>;
  onToggleArchive: (conversation: Conversation) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
}

export default function ConversationSidebar({
  conversations,
  activeId,
  search,
  showArchived,
  isLoading,
  creating,
  onSearchChange,
  onToggleArchived,
  onSelect,
  onNewChat,
  onRename,
  onTogglePin,
  onToggleArchive,
  onDelete,
}: ConversationSidebarProps) {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draftTitle, setDraftTitle] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);

  const startEditing = (conv: Conversation) => {
    setEditingId(conv.id);
    setDraftTitle(conv.title);
  };

  const cancelEditing = () => {
    setEditingId(null);
    setDraftTitle('');
  };

  const commitRename = async (id: string) => {
    const trimmed = draftTitle.trim();
    if (!trimmed) {
      cancelEditing();
      return;
    }
    setBusyId(id);
    try {
      await onRename(id, trimmed);
      setEditingId(null);
    } finally {
      setBusyId(null);
    }
  };

  const runAction = async (id: string, fn: () => Promise<void>) => {
    setBusyId(id);
    try {
      await fn();
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="flex h-full flex-col border-r border-slate-800 bg-slate-900/50">
      {/* Header + New Chat */}
      <div className="space-y-3 border-b border-slate-800 p-4">
        <Button
          id="assistant-new-chat"
          className="w-full justify-center"
          onClick={onNewChat}
          loading={creating}
          leftIcon={<Plus className="h-4 w-4" />}
        >
          New Chat
        </Button>

        <Input
          id="assistant-search-conversations"
          placeholder="Search conversations..."
          value={search}
          onChange={(e) => onSearchChange(e.target.value)}
          leftIcon={<Search className="h-4 w-4" />}
          className="py-2 text-xs"
        />

        <div className="flex items-center justify-between text-xs">
          <span className="font-medium text-slate-400">
            {showArchived ? 'Archived Chats' : 'Conversations'}
          </span>
          <button
            id="assistant-toggle-archived"
            type="button"
            onClick={onToggleArchived}
            className="text-violet-400 hover:text-violet-300 transition-colors"
          >
            {showArchived ? 'View Active' : 'View Archived'}
          </button>
        </div>
      </div>

      {/* Conversation List */}
      <div className="flex-1 overflow-y-auto p-2 space-y-1">
        {isLoading ? (
          <div className="flex items-center justify-center py-12">
            <Spinner size="sm" />
          </div>
        ) : conversations.length === 0 ? (
          <div className="px-3 py-10 text-center">
            <MessageSquare className="mx-auto h-8 w-8 text-slate-600 mb-2" />
            <p className="text-xs text-slate-400">
              {search
                ? 'No matching conversations'
                : showArchived
                ? 'No archived conversations'
                : 'No conversations yet'}
            </p>
          </div>
        ) : (
          conversations.map((conv) => {
            const isActive = conv.id === activeId;
            const isEditing = editingId === conv.id;
            const isBusy = busyId === conv.id;

            return (
              <div
                key={conv.id}
                className={cn(
                  'group relative flex items-center gap-2 rounded-xl px-3 py-2.5 text-sm transition-all',
                  isActive
                    ? 'bg-violet-600/20 text-white border border-violet-500/30'
                    : 'text-slate-300 hover:bg-slate-800/70 border border-transparent'
                )}
              >
                {isEditing ? (
                  <div className="flex flex-1 items-center gap-1.5">
                    <input
                      autoFocus
                      value={draftTitle}
                      onChange={(e) => setDraftTitle(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') commitRename(conv.id);
                        if (e.key === 'Escape') cancelEditing();
                      }}
                      className="w-full rounded-md border border-violet-500/50 bg-slate-900 px-2 py-1 text-xs text-white outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => commitRename(conv.id)}
                      disabled={isBusy}
                      className="rounded p-1 text-green-400 hover:bg-slate-800"
                      title="Save"
                    >
                      <Check className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={cancelEditing}
                      className="rounded p-1 text-slate-400 hover:bg-slate-800"
                      title="Cancel"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={() => onSelect(conv.id)}
                      className="flex flex-1 items-center gap-2 min-w-0 text-left"
                    >
                      {conv.isPinned ? (
                        <Pin className="h-3.5 w-3.5 shrink-0 text-violet-400" />
                      ) : (
                        <MessageSquare className="h-3.5 w-3.5 shrink-0 text-slate-500" />
                      )}
                      <span className="truncate text-xs font-medium">{conv.title}</span>
                    </button>

                    {/* Hover actions */}
                    <div
                      className={cn(
                        'flex items-center gap-0.5 shrink-0 transition-opacity',
                        isActive ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'
                      )}
                    >
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => startEditing(conv)}
                        className="rounded p-1 text-slate-400 hover:bg-slate-800 hover:text-slate-200"
                        title="Rename"
                      >
                        <Pencil className="h-3 w-3" />
                      </button>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => runAction(conv.id, () => onTogglePin(conv))}
                        className="rounded p-1 text-slate-400 hover:bg-slate-800 hover:text-violet-400"
                        title={conv.isPinned ? 'Unpin' : 'Pin'}
                      >
                        {conv.isPinned ? (
                          <PinOff className="h-3 w-3" />
                        ) : (
                          <Pin className="h-3 w-3" />
                        )}
                      </button>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => runAction(conv.id, () => onToggleArchive(conv))}
                        className="rounded p-1 text-slate-400 hover:bg-slate-800 hover:text-amber-400"
                        title={conv.isArchived ? 'Unarchive' : 'Archive'}
                      >
                        {conv.isArchived ? (
                          <ArchiveRestore className="h-3 w-3" />
                        ) : (
                          <Archive className="h-3 w-3" />
                        )}
                      </button>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => runAction(conv.id, () => onDelete(conv.id))}
                        className="rounded p-1 text-slate-400 hover:bg-red-500/10 hover:text-red-400"
                        title="Delete"
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    </div>
                  </>
                )}
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
