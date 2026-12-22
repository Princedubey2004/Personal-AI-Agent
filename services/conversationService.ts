import prisma from '@/lib/prisma';
import { MessageRole, Prisma } from '@prisma/client';

/**
 * Get the single permanent conversation for a user, or create one atomically.
 * Uses a transaction-scoped PostgreSQL advisory lock keyed by userId so
 * concurrent requests can never create duplicate conversations.
 * Reuses the oldest existing conversation if one already exists, preserving all messages.
 */
export async function getOrCreatePermanentConversation(userId: string) {
  return prisma.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${userId}))`;

    const existingActive = await tx.conversation.findFirst({
      where: { userId, isArchived: false },
      orderBy: { createdAt: 'asc' },
      include: {
        messages: {
          orderBy: { createdAt: 'asc' },
        },
        _count: { select: { messages: true } },
      },
    });

    if (existingActive) {
      return existingActive;
    }

    const existingAny = await tx.conversation.findFirst({
      where: { userId },
      orderBy: { createdAt: 'asc' },
      include: {
        messages: {
          orderBy: { createdAt: 'asc' },
        },
        _count: { select: { messages: true } },
      },
    });

    if (existingAny) {
      return existingAny;
    }

    return tx.conversation.create({
      data: {
        userId,
        title: 'Personal Assistant',
      },
      include: {
        messages: {
          orderBy: { createdAt: 'asc' },
        },
        _count: { select: { messages: true } },
      },
    });
  });
}

/**
 * List conversations owned by a user, ordered by pinned status then most recent update.
 */
export async function getConversationsByUser(
  userId: string,
  options: {
    archived?: boolean;
    search?: string;
  } = {}
) {
  const { archived = false, search } = options;

  return prisma.conversation.findMany({
    where: {
      userId,
      isArchived: archived,
      ...(search && {
        title: { contains: search, mode: 'insensitive' },
      }),
    },
    include: {
      _count: { select: { messages: true } },
    },
    orderBy: [{ isPinned: 'desc' }, { updatedAt: 'desc' }],
  });
}

/**
 * Fetch a single conversation owned by the user, including ordered messages.
 */
export async function getConversationById(id: string, userId: string) {
  return prisma.conversation.findFirst({
    where: { id, userId },
    include: {
      messages: {
        orderBy: { createdAt: 'asc' },
      },
      _count: { select: { messages: true } },
    },
  });
}

/**
 * Create a new conversation for the user.
 */
export async function createConversation(userId: string, title?: string) {
  return prisma.conversation.create({
    data: {
      userId,
      title: title?.trim() || 'New Chat',
    },
    include: {
      _count: { select: { messages: true } },
    },
  });
}

/**
 * Update title, pin, or archive state on a conversation owned by the user.
 * Returns null if the conversation does not exist or belongs to another user.
 */
export async function updateConversation(
  id: string,
  userId: string,
  data: Partial<{
    title: string;
    isPinned: boolean;
    isArchived: boolean;
  }>
) {
  const existing = await prisma.conversation.findFirst({
    where: { id, userId },
    select: { id: true },
  });

  if (!existing) return null;

  return prisma.conversation.update({
    where: { id },
    data,
    include: {
      _count: { select: { messages: true } },
    },
  });
}

/**
 * Permanently delete a conversation (and cascade-delete its messages) if owned by the user.
 * Returns true if deleted, false if not found or not owned.
 */
export async function deleteConversation(id: string, userId: string): Promise<boolean> {
  const result = await prisma.conversation.deleteMany({
    where: { id, userId },
  });
  return result.count > 0;
}

/**
 * Fetch all messages for a conversation owned by the user.
 * Returns null if the conversation does not exist or belongs to another user.
 */
export async function getMessagesByConversation(conversationId: string, userId: string) {
  const conversation = await prisma.conversation.findFirst({
    where: { id: conversationId, userId },
    select: { id: true },
  });

  if (!conversation) return null;

  return prisma.message.findMany({
    where: { conversationId },
    orderBy: { createdAt: 'asc' },
  });
}

/**
 * Save a message in a conversation owned by the user and touch conversation.updatedAt.
 * If the conversation still has the default "New Chat" title and this is a USER message,
 * automatically derives a concise title from the message content.
 */
export async function createMessage(
  conversationId: string,
  userId: string,
  data: {
    role: MessageRole;
    content: string;
    toolCalls?: unknown;
    metadata?: Record<string, unknown>;
  }
) {
  const conversation = await prisma.conversation.findFirst({
    where: { id: conversationId, userId },
    select: { id: true, title: true },
  });

  if (!conversation) return null;

  const shouldAutoTitle =
    conversation.title === 'New Chat' && data.role === 'USER';
  const autoTitle = shouldAutoTitle
    ? data.content.trim().slice(0, 60) + (data.content.trim().length > 60 ? '...' : '')
    : undefined;

  const [message] = await prisma.$transaction([
    prisma.message.create({
      data: {
        conversationId,
        role: data.role,
        content: data.content,
        toolCalls:
          data.toolCalls !== undefined
            ? (data.toolCalls as Prisma.InputJsonValue)
            : undefined,
        metadata:
          data.metadata !== undefined
            ? (data.metadata as Prisma.InputJsonValue)
            : undefined,
      },
    }),
    prisma.conversation.update({
      where: { id: conversationId },
      data: {
        ...(autoTitle ? { title: autoTitle } : { updatedAt: new Date() }),
      },
    }),
  ]);

  return message;
}
