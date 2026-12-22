import { z } from 'zod';
import { AgentStepStatus, Prisma } from '@prisma/client';
import prisma from '@/lib/prisma';
import { MAX_PLAN_STEPS } from '@/agent/planner';
import { sanitizeAgentText } from '@/services/agentRunService';

const CreateAgentStepSchema = z.object({
  agentRunId: z.string().min(1),
  userId: z.string().min(1),
  stepIndex: z.number().int().min(0).max(MAX_PLAN_STEPS - 1),
  toolName: z.string().trim().min(1).max(100),
  description: z.string().trim().min(1).max(300),
  args: z.record(z.string(), z.unknown()).optional(),
  status: z.enum(['PENDING', 'WAITING_APPROVAL']).optional().default('PENDING'),
});

const STEP_TRANSITIONS: Record<AgentStepStatus, AgentStepStatus[]> = {
  PENDING: ['RUNNING', 'WAITING_APPROVAL', 'FAILED', 'SKIPPED'],
  WAITING_APPROVAL: ['RUNNING', 'COMPLETED', 'FAILED', 'SKIPPED'],
  RUNNING: ['COMPLETED', 'FAILED', 'WAITING_APPROVAL', 'SKIPPED'],
  COMPLETED: [],
  FAILED: [],
  SKIPPED: [],
};

const TERMINAL_STEP_STATUSES = new Set<AgentStepStatus>([
  'COMPLETED',
  'FAILED',
  'SKIPPED',
]);

export function isValidStepTransition(
  from: AgentStepStatus,
  to: AgentStepStatus
): boolean {
  return STEP_TRANSITIONS[from]?.includes(to) ?? false;
}

/**
 * Create an AgentStep for a user-owned AgentRun.
 * Enforces valid step indexes (0..4) and rejects duplicate stepIndex per run.
 */
export async function createAgentStep(input: {
  agentRunId: string;
  userId: string;
  stepIndex: number;
  toolName: string;
  description: string;
  args?: Record<string, unknown>;
  status?: 'PENDING' | 'WAITING_APPROVAL';
}) {
  const parsed = CreateAgentStepSchema.safeParse(input);
  if (!parsed.success) {
    throw new Error('Invalid AgentStep input');
  }

  const { agentRunId, userId, stepIndex, toolName, description, args, status } =
    parsed.data;

  const run = await prisma.agentRun.findFirst({
    where: { id: agentRunId, userId },
    select: { id: true },
  });

  if (!run) {
    throw new Error('AgentRun not found for user');
  }

  const duplicate = await prisma.agentStep.findUnique({
    where: { agentRunId_stepIndex: { agentRunId, stepIndex } },
    select: { id: true },
  });

  if (duplicate) {
    throw new Error(`Duplicate stepIndex ${stepIndex} for this AgentRun`);
  }

  try {
    return await prisma.agentStep.create({
      data: {
        agentRunId,
        stepIndex,
        toolName,
        description: sanitizeAgentText(description) ?? description,
        ...(args !== undefined ? { args: args as Prisma.InputJsonValue } : {}),
        status: status as AgentStepStatus,
      },
    });
  } catch (err) {
    if (
      err instanceof Prisma.PrismaClientKnownRequestError &&
      err.code === 'P2002'
    ) {
      throw new Error(`Duplicate stepIndex ${stepIndex} for this AgentRun`);
    }
    throw new Error('Failed to create AgentStep');
  }
}

/**
 * Fetch all steps for a user-owned AgentRun in execution order.
 */
export async function getAgentStepsByRun(agentRunId: string, userId: string) {
  if (!agentRunId || !userId) return null;

  const run = await prisma.agentRun.findFirst({
    where: { id: agentRunId, userId },
    select: { id: true },
  });

  if (!run) return null;

  return prisma.agentStep.findMany({
    where: { agentRunId },
    orderBy: { stepIndex: 'asc' },
  });
}

/**
 * Update an AgentStep's status after verifying AgentRun ownership and transition rules.
 */
export async function updateAgentStepStatus(
  stepId: string,
  userId: string,
  nextStatus: AgentStepStatus,
  options: {
    resultSummary?: string | null;
    errorSummary?: string | null;
  } = {}
) {
  return prisma.$transaction(async (tx) => {
    const existing = await tx.agentStep.findFirst({
      where: { id: stepId, agentRun: { userId } },
      select: { id: true, status: true, startedAt: true },
    });

    if (!existing) {
      return null;
    }

    if (!isValidStepTransition(existing.status, nextStatus)) {
      throw new Error(
        `Invalid AgentStep status transition from ${existing.status} to ${nextStatus}`
      );
    }

    const sanitizedResult = sanitizeAgentText(options.resultSummary);
    const sanitizedError = sanitizeAgentText(options.errorSummary);
    const isTerminal = TERMINAL_STEP_STATUSES.has(nextStatus);

    return tx.agentStep.update({
      where: { id: existing.id },
      data: {
        status: nextStatus,
        ...(nextStatus === 'RUNNING' && !existing.startedAt
          ? { startedAt: new Date() }
          : {}),
        ...(isTerminal ? { completedAt: new Date() } : {}),
        ...(sanitizedResult !== null ? { resultSummary: sanitizedResult } : {}),
        ...(sanitizedError !== null ? { errorSummary: sanitizedError } : {}),
      },
    });
  });
}

export async function completeAgentStep(
  stepId: string,
  userId: string,
  resultSummary: string
) {
  return updateAgentStepStatus(stepId, userId, 'COMPLETED', {
    resultSummary: resultSummary || 'Step completed',
  });
}

export async function failAgentStep(
  stepId: string,
  userId: string,
  errorSummary: string
) {
  return updateAgentStepStatus(stepId, userId, 'FAILED', {
    errorSummary: errorSummary || 'Step failed',
  });
}
