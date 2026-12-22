import { z } from 'zod';
import { AgentRunStatus } from '@prisma/client';
import prisma from '@/lib/prisma';

const MAX_SUMMARY_LENGTH = 500;

/**
 * Strip stack traces, database URLs, and common token/secret patterns
 * before storing or returning any summary or error string.
 */
export function sanitizeAgentText(input?: string | null): string | null {
  if (!input) return null;

  const cleaned = input
    .replace(/\r?\n\s*at\s+.*$/gm, '')
    .replace(/postgres(?:ql)?:\/\/[^\s'"]+/gi, '[REDACTED_DB_URL]')
    .replace(/(Bearer\s+)[A-Za-z0-9._~+/=-]+/gi, '$1[REDACTED]')
    .replace(/\b(sk-[A-Za-z0-9]{10,}|ghp_[A-Za-z0-9]{10,}|AIza[0-9A-Za-z_-]{10,})\b/g, '[REDACTED_KEY]')
    .replace(/\s+/g, ' ')
    .trim();

  if (!cleaned) return null;
  return cleaned.length > MAX_SUMMARY_LENGTH
    ? `${cleaned.slice(0, MAX_SUMMARY_LENGTH - 3)}...`
    : cleaned;
}

const CreateAgentRunSchema = z.object({
  userId: z.string().min(1),
  conversationId: z.string().min(1),
  userRequest: z.string().trim().min(1).max(8000),
});

const RUN_TRANSITIONS: Record<AgentRunStatus, AgentRunStatus[]> = {
  PLANNING: ['EXECUTING', 'WAITING_APPROVAL', 'FAILED', 'CANCELLED'],
  EXECUTING: ['WAITING_APPROVAL', 'VERIFYING', 'COMPLETED', 'FAILED', 'CANCELLED'],
  WAITING_APPROVAL: ['EXECUTING', 'FAILED', 'CANCELLED'],
  VERIFYING: ['COMPLETED', 'FAILED', 'CANCELLED'],
  COMPLETED: [],
  FAILED: [],
  CANCELLED: [],
};

const TERMINAL_RUN_STATUSES = new Set<AgentRunStatus>([
  'COMPLETED',
  'FAILED',
  'CANCELLED',
]);

export function isValidRunTransition(
  from: AgentRunStatus,
  to: AgentRunStatus
): boolean {
  return RUN_TRANSITIONS[from]?.includes(to) ?? false;
}

/**
 * Create a new AgentRun after verifying that the conversation belongs to userId.
 */
export async function createAgentRun(input: {
  userId: string;
  conversationId: string;
  userRequest: string;
}) {
  const parsed = CreateAgentRunSchema.safeParse(input);
  if (!parsed.success) {
    throw new Error('Invalid AgentRun input');
  }

  const { userId, conversationId, userRequest } = parsed.data;

  const conversation = await prisma.conversation.findFirst({
    where: { id: conversationId, userId },
    select: { id: true },
  });

  if (!conversation) {
    throw new Error('Conversation not found for user');
  }

  return prisma.agentRun.create({
    data: {
      userId,
      conversationId,
      userRequest,
      status: 'PLANNING',
    },
    include: {
      steps: { orderBy: { stepIndex: 'asc' } },
      approvalRequests: true,
    },
  });
}

/**
 * Fetch an AgentRun by ID, strictly scoped to userId.
 */
export async function getAgentRunById(runId: string, userId: string) {
  if (!runId || !userId) return null;

  return prisma.agentRun.findFirst({
    where: { id: runId, userId },
    include: {
      steps: { orderBy: { stepIndex: 'asc' } },
      approvalRequests: { orderBy: { requestedAt: 'desc' } },
    },
  });
}

/**
 * List recent AgentRuns owned by userId.
 */
export async function getAgentRunsByUser(
  userId: string,
  options: { limit?: number } = {}
) {
  if (!userId) return [];
  const limit = Math.min(Math.max(options.limit ?? 20, 1), 50);

  return prisma.agentRun.findMany({
    where: { userId },
    include: {
      steps: { orderBy: { stepIndex: 'asc' } },
    },
    orderBy: { createdAt: 'desc' },
    take: limit,
  });
}

/**
 * Transition an AgentRun's status atomically after verifying ownership and transition rules.
 */
export async function updateAgentRunStatus(
  runId: string,
  userId: string,
  nextStatus: AgentRunStatus,
  errorSummary?: string | null
) {
  return prisma.$transaction(async (tx) => {
    const existing = await tx.agentRun.findFirst({
      where: { id: runId, userId },
      select: { id: true, status: true },
    });

    if (!existing) {
      return null;
    }

    if (!isValidRunTransition(existing.status, nextStatus)) {
      throw new Error(
        `Invalid AgentRun status transition from ${existing.status} to ${nextStatus}`
      );
    }

    const sanitizedError = sanitizeAgentText(errorSummary);
    const isTerminal = TERMINAL_RUN_STATUSES.has(nextStatus);

    return tx.agentRun.update({
      where: { id: existing.id },
      data: {
        status: nextStatus,
        ...(isTerminal ? { completedAt: new Date() } : {}),
        ...(sanitizedError !== null ? { errorSummary: sanitizedError } : {}),
      },
      include: {
        steps: { orderBy: { stepIndex: 'asc' } },
        approvalRequests: true,
      },
    });
  });
}

export async function completeAgentRun(runId: string, userId: string) {
  return updateAgentRunStatus(runId, userId, 'COMPLETED');
}

export async function failAgentRun(
  runId: string,
  userId: string,
  errorSummary: string
) {
  return updateAgentRunStatus(
    runId,
    userId,
    'FAILED',
    errorSummary || 'Execution failed'
  );
}

export async function cancelAgentRun(
  runId: string,
  userId: string,
  reason?: string
) {
  return updateAgentRunStatus(
    runId,
    userId,
    'CANCELLED',
    reason ?? 'Cancelled by user'
  );
}
