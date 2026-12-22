export type MessageRole = 'USER' | 'ASSISTANT' | 'SYSTEM' | 'TOOL';

export interface Message {
  id: string;
  conversationId: string;
  role: MessageRole;
  content: string;
  toolCalls?: unknown | null;
  metadata?: Record<string, unknown> | null;
  createdAt: string;
}

export interface Conversation {
  id: string;
  userId: string;
  title: string;
  isPinned: boolean;
  isArchived: boolean;
  createdAt: string;
  updatedAt: string;
  _count?: {
    messages: number;
  };
  messages?: Message[];
}

export interface CreateConversationPayload {
  title?: string;
}

export interface UpdateConversationPayload {
  title?: string;
  isPinned?: boolean;
  isArchived?: boolean;
}

export interface CreateMessagePayload {
  role?: MessageRole;
  content: string;
  toolCalls?: unknown;
  metadata?: Record<string, unknown>;
}
