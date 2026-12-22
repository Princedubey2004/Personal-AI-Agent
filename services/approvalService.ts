import { z } from 'zod';
import { Prisma } from '@prisma/client';
import prisma from '@/lib/prisma';
import { sanitizeAgentText } from '@/services/agentRunService';

const DEFAULT_APPROVAL_TTL_MS = 15 * 60 * 1000;

const CreateApprovalSchema = z.object({
  agentRunId: z.string().min(1),
  agentStepId: z.string().min(1),
  userId: z.string().min(1),
  actionDescription: z.string().trim().min(1).max(300),
  actionSummary: z.string().trim().max(500).optional(),
  expiresAt: z.date().optional(),
});

/**
 * Create a PENDING ApprovalRequest for a user-owned AgentStep.
 * Enforces one approval request per step and sanitizes descriptions.
 */
export async function createApprovalRequest(input: {
  agentRunId: string;
  agentStepId: string;
  userId: string;
  actionDescription: string;
  actionSummary?: string;
  expiresAt?: Date;
}) {
  const parsed = CreateApprovalSchema.safeParse(input);
  if (!parsed.success) {
    throw new Error('Invalid ApprovalRequest input');
  }

  const {
    agentRunId,
    agentStepId,
    userId,
    actionDescription,
    actionSummary,
    expiresAt,
  } = parsed.data;

  const step = await prisma.agentStep.findFirst({
    where: {
      id: agentStepId,
      agentRunId,
      agentRun: { userId },
    },
    select: { id: true },
  });

  if (!step) {
    throw new Error('AgentStep not found for user');
  }

  const existing = await prisma.approvalRequest.findUnique({
    where: { agentStepId },
    select: { id: true },
  });

  if (existing) {
    throw new Error('ApprovalRequest already exists for this step');
  }

  const sanitizedDesc = sanitizeAgentText(actionDescription) ?? actionDescription;
  const sanitizedSummary = sanitizeAgentText(actionSummary);

  try {
    return await prisma.approvalRequest.create({
      data: {
        agentRunId,
        agentStepId,
        userId,
        status: 'PENDING',
        actionDescription: sanitizedDesc,
        actionSummary: sanitizedSummary,
        expiresAt: expiresAt ?? new Date(Date.now() + DEFAULT_APPROVAL_TTL_MS),
      },
    });
  } catch (err) {
    if (
      err instanceof Prisma.PrismaClientKnownRequestError &&
      err.code === 'P2002'
    ) {
      throw new Error('ApprovalRequest already exists for this step');
    }
    throw new Error('Failed to create ApprovalRequest');
  }
}

/**
 * Fetch an ApprovalRequest by ID, strictly scoped to userId.
 */
export async function getApprovalRequestById(
  approvalId: string,
  userId: string
) {
  if (!approvalId || !userId) return null;

  return prisma.approvalRequest.findFirst({
    where: { id: approvalId, userId },
    include: {
      agentStep: true,
      agentRun: true,
    },
  });
}

/**
 * List active (non-expired) PENDING ApprovalRequests for userId.
 */
export async function getPendingApprovalsByUser(userId: string) {
  if (!userId) return [];

  return prisma.approvalRequest.findMany({
    where: {
      userId,
      status: 'PENDING',
      expiresAt: { gt: new Date() },
    },
    include: {
      agentStep: true,
      agentRun: true,
    },
    orderBy: { requestedAt: 'desc' },
  });
}

/**
 * Transition a PENDING ApprovalRequest to APPROVED or REJECTED.
 * Automatically marks expired PENDING requests as EXPIRED and rejects approval.
 */
export async function updateApprovalStatus(
  approvalId: string,
  userId: string,
  decision: 'APPROVED' | 'REJECTED'
) {
  const outcome = await prisma.$transaction(async (tx) => {
    const existing = await tx.approvalRequest.findFirst({
      where: { id: approvalId, userId },
      select: { id: true, status: true, expiresAt: true },
    });

    if (!existing) {
      return { kind: 'NOT_FOUND' as const };
    }

    if (existing.status !== 'PENDING') {
      return {
        kind: 'INVALID_STATE' as const,
        status: existing.status,
      };
    }

    const now = new Date();
    if (existing.expiresAt <= now) {
      await tx.approvalRequest.updateMany({
        where: { id: existing.id, userId, status: 'PENDING' },
        data: {
          status: 'EXPIRED',
          respondedAt: now,
        },
      });
      return { kind: 'EXPIRED' as const };
    }

    // Atomic compare-and-swap ensures concurrent decisions cannot conflict
    const result = await tx.approvalRequest.updateMany({
      where: {
        id: existing.id,
        userId,
        status: 'PENDING',
        expiresAt: { gt: now },
      },
      data: {
        status: decision,
        respondedAt: now,
      },
    });

    if (result.count === 0) {
      const latest = await tx.approvalRequest.findFirst({
        where: { id: existing.id, userId },
        select: { status: true },
      });
      return {
        kind: 'INVALID_STATE' as const,
        status: latest?.status ?? 'PENDING',
      };
    }

    const updated = await tx.approvalRequest.findUnique({
      where: { id: existing.id },
    });
    return { kind: 'UPDATED' as const, updated };
  });

  if (outcome.kind === 'NOT_FOUND') return null;
  if (outcome.kind === 'INVALID_STATE') {
    throw new Error(`ApprovalRequest cannot transition from ${outcome.status}`);
  }
  if (outcome.kind === 'EXPIRED') {
    throw new Error('ApprovalRequest has expired');
  }
  return outcome.updated;
}

/**
 * Project an ApprovalRequest with its associated AgentRun and AgentStep
 * into a safe client-facing payload without exposing internal fields.
 */
export function toSafeApprovalPayload(approval: {
  id: string;
  status: string;
  actionDescription: string;
  actionSummary: string | null;
  requestedAt: Date;
  respondedAt: Date | null;
  expiresAt: Date;
  agentRun?: {
    id: string;
    status: string;
    startedAt: Date;
  };
  agentStep?: {
    id: string;
    stepIndex: number;
    toolName: string;
    description: string;
    status: string;
  };
}) {
  return {
    id: approval.id,
    status: approval.status,
    actionDescription: approval.actionDescription,
    actionSummary: approval.actionSummary,
    requestedAt: approval.requestedAt.toISOString(),
    respondedAt: approval.respondedAt ? approval.respondedAt.toISOString() : null,
    expiresAt: approval.expiresAt.toISOString(),
    ...(approval.agentRun && {
      agentRun: {
        id: approval.agentRun.id,
        status: approval.agentRun.status,
        startedAt: approval.agentRun.startedAt.toISOString(),
      },
    }),
    ...(approval.agentStep && {
      agentStep: {
        id: approval.agentStep.id,
        stepIndex: approval.agentStep.stepIndex,
        toolName: approval.agentStep.toolName,
        description: approval.agentStep.description,
        status: approval.agentStep.status,
      },
    }),
  };
}
