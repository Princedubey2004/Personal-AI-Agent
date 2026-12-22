import { randomUUID } from 'crypto';
import prisma from '@/lib/prisma';
import { MAX_PLAN_STEPS } from '@/agent/planner';
import { executeAgentPlan } from '@/agent/runner';
import type { PlanStep } from '@/agent/types';
import { defaultToolRegistry, type ToolRegistry } from '@/tools/registry';
import '@/tools/careerTools';
import { sanitizeAgentText } from '@/services/agentRunService';
import { toSafeApprovalPayload } from '@/services/approvalService';

export const DEFAULT_LEASE_DURATION_MS = 60_000;

export type ResumeOutcome =
  | { kind: 'NOT_FOUND' }
  | { kind: 'EXPIRED' }
  | { kind: 'CONFLICT'; message: string }
  | {
      kind: 'REJECTED';
      approval: ReturnType<typeof toSafeApprovalPayload>;
      runStatus: 'FAILED';
    }
  | {
      kind: 'RESUMED';
      approval: ReturnType<typeof toSafeApprovalPayload>;
      runStatus: 'COMPLETED' | 'WAITING_APPROVAL' | 'FAILED';
      executedSteps: number;
      error?: string;
    };

export type CrashRecoveryOutcome =
  | { kind: 'NOT_FOUND' }
  | { kind: 'NOT_INTERRUPTED'; status: string }
  | {
      kind: 'RECOVERED';
      runStatus: 'COMPLETED' | 'WAITING_APPROVAL' | 'FAILED';
      executedSteps: number;
      error?: string;
    };

class ClaimConflictError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ClaimConflictError';
  }
}

type PersistedStepRow = Awaited<
  ReturnType<typeof prisma.agentStep.findMany>
>[number];

const activeRecoveryClaims = new Set<string>();

/**
 * Renew the lease for an active worker only if it still owns the lease.
 */
async function renewLease(
  runId: string,
  userId: string,
  leaseOwner: string,
  leaseDurationMs: number
): Promise<boolean> {
  const now = new Date();
  const res = await prisma.agentRun.updateMany({
    where: {
      id: runId,
      userId,
      status: 'EXECUTING',
      leaseOwner,
      leaseExpiresAt: { gt: now },
    },
    data: {
      leaseExpiresAt: new Date(now.getTime() + leaseDurationMs),
    },
  });
  return res.count === 1;
}

/**
 * Atomically persist a step transition only if this worker still owns an unexpired lease.
 * Returns false if ownership was lost or expired so the stale worker cannot overwrite newer state.
 */
async function persistStepWithLease(
  runId: string,
  userId: string,
  leaseOwner: string,
  stepId: string,
  data: {
    status: 'RUNNING' | 'COMPLETED' | 'FAILED' | 'WAITING_APPROVAL';
    startedAt?: Date;
    completedAt?: Date;
    resultSummary?: string | null;
    errorSummary?: string | null;
  }
): Promise<boolean> {
  return prisma.$transaction(async (tx) => {
    const now = new Date();
    const owned = await tx.agentRun.findFirst({
      where: {
        id: runId,
        userId,
        status: 'EXECUTING',
        leaseOwner,
        leaseExpiresAt: { gt: now },
      },
      select: { id: true },
    });
    if (!owned) return false;

    await tx.agentStep.updateMany({
      where: { id: stepId, agentRunId: runId },
      data,
    });
    return true;
  });
}

/**
 * Atomically finalize or pause an AgentRun only if this worker still owns an unexpired lease.
 * Clears leaseOwner and leaseExpiresAt on transition out of EXECUTING.
 */
async function finalizeRunWithLease(
  runId: string,
  userId: string,
  leaseOwner: string,
  data: {
    status: 'COMPLETED' | 'FAILED' | 'WAITING_APPROVAL';
    completedAt?: Date;
    errorSummary?: string | null;
  }
): Promise<boolean> {
  const now = new Date();
  const res = await prisma.agentRun.updateMany({
    where: {
      id: runId,
      userId,
      status: 'EXECUTING',
      leaseOwner,
      leaseExpiresAt: { gt: now },
    },
    data: {
      ...data,
      leaseOwner: null,
      leaseExpiresAt: null,
    },
  });
  return res.count === 1;
}

/**
 * Shared single execution loop with periodic lease heartbeat and strict
 * per-step & per-persist lease ownership verification.
 */
async function executeRemainingSteps(params: {
  runId: string;
  conversationId: string;
  userId: string;
  leaseOwner: string;
  leaseDurationMs: number;
  remainingDbSteps: PersistedStepRow[];
  approvedStepId?: string | null;
  registry: ToolRegistry;
}): Promise<{
  runStatus: 'COMPLETED' | 'WAITING_APPROVAL' | 'FAILED';
  executedSteps: number;
  error?: string;
}> {
  const {
    runId,
    conversationId,
    userId,
    leaseOwner,
    leaseDurationMs,
    remainingDbSteps,
    approvedStepId,
    registry,
  } = params;

  if (remainingDbSteps.length === 0) {
    await finalizeRunWithLease(runId, userId, leaseOwner, {
      status: 'FAILED',
      completedAt: new Date(),
      errorSummary: 'No remaining steps to execute',
    });
    return {
      runStatus: 'FAILED',
      executedSteps: 0,
      error: 'No remaining steps to execute',
    };
  }

  // Revalidate persisted args as untrusted data against ToolRegistry Zod schemas
  const validatedSteps: Array<{
    dbStepId: string;
    planStep: PlanStep;
    requiresApproval: boolean;
  }> = [];

  for (const dbStep of remainingDbSteps) {
    const rawArgs =
      dbStep.args &&
      typeof dbStep.args === 'object' &&
      !Array.isArray(dbStep.args)
        ? (dbStep.args as Record<string, unknown>)
        : {};
    const check = registry.validateCall(dbStep.toolName, rawArgs);

    if (!check.valid) {
      const errMsg = sanitizeAgentText(check.error) ?? 'Invalid persisted step plan';
      await prisma.$transaction(async (tx) => {
        const now = new Date();
        const owned = await tx.agentRun.findFirst({
          where: {
            id: runId,
            userId,
            status: 'EXECUTING',
            leaseOwner,
            leaseExpiresAt: { gt: now },
          },
          select: { id: true },
        });
        if (!owned) return;
        await tx.agentStep.updateMany({
          where: { id: dbStep.id, agentRunId: runId },
          data: { status: 'FAILED', errorSummary: errMsg, completedAt: now },
        });
        await tx.agentStep.updateMany({
          where: {
            agentRunId: runId,
            stepIndex: { gt: dbStep.stepIndex },
            status: 'PENDING',
          },
          data: { status: 'SKIPPED', completedAt: now },
        });
        await tx.agentRun.updateMany({
          where: {
            id: runId,
            userId,
            status: 'EXECUTING',
            leaseOwner,
            leaseExpiresAt: { gt: now },
          },
          data: {
            status: 'FAILED',
            errorSummary: errMsg,
            completedAt: now,
            leaseOwner: null,
            leaseExpiresAt: null,
          },
        });
      });
      return {
        runStatus: 'FAILED',
        executedSteps: 0,
        error: errMsg,
      };
    }

    const isSensitive =
      check.tool.riskLevel === 'EXTERNAL_SENSITIVE' ||
      check.tool.requiresApproval;

    validatedSteps.push({
      dbStepId: dbStep.id,
      requiresApproval: isSensitive,
      planStep: {
        stepIndex: dbStep.stepIndex,
        title: dbStep.description,
        toolName: check.tool.name,
        args: check.parsedInput,
        status: 'PENDING',
      },
    });
  }

  let executedCount = 0;
  let leaseLost = false;
  let heartbeatStopped = false;
  let inFlightHeartbeat: Promise<void> | null = null;
  const abortController = new AbortController();

  const heartbeatIntervalMs = Math.max(10, Math.floor(leaseDurationMs / 3));
  const heartbeat = setInterval(() => {
    if (heartbeatStopped || inFlightHeartbeat) return;
    inFlightHeartbeat = renewLease(runId, userId, leaseOwner, leaseDurationMs)
      .then((ok) => {
        if (!ok && !heartbeatStopped) {
          leaseLost = true;
          abortController.abort(new Error('Execution lease lost'));
        }
      })
      .catch(() => {
        // Transient heartbeat error; next check before step/persist will verify
      })
      .finally(() => {
        inFlightHeartbeat = null;
      });
  }, heartbeatIntervalMs);
  heartbeat.unref?.();

  try {
    for (let i = 0; i < validatedSteps.length; i++) {
      const item = validatedSteps[i];

      // 1. Renew and verify lease ownership before starting each step
      const stillOwned = !leaseLost && (await renewLease(runId, userId, leaseOwner, leaseDurationMs));
      if (!stillOwned) {
        leaseLost = true;
        return {
          runStatus: 'FAILED',
          executedSteps: executedCount,
          error: 'Execution lease lost to another worker',
        };
      }

      // 2. If a subsequent step is sensitive and not the one just approved, pause safely
      if (item.requiresApproval && item.dbStepId !== approvedStepId) {
        const paused = await prisma.$transaction(async (tx) => {
          const now = new Date();
          const runClaim = await tx.agentRun.updateMany({
            where: {
              id: runId,
              userId,
              status: 'EXECUTING',
              leaseOwner,
              leaseExpiresAt: { gt: now },
            },
            data: {
              status: 'WAITING_APPROVAL',
              leaseOwner: null,
              leaseExpiresAt: null,
            },
          });
          if (runClaim.count === 0) return false;

          await tx.agentStep.updateMany({
            where: { id: item.dbStepId, agentRunId: runId },
            data: { status: 'WAITING_APPROVAL' },
          });
          await tx.approvalRequest.create({
            data: {
              agentRunId: runId,
              agentStepId: item.dbStepId,
              userId,
              status: 'PENDING',
              actionDescription: sanitizeAgentText(item.planStep.title) ?? item.planStep.title,
              expiresAt: new Date(Date.now() + 15 * 60 * 1000),
            },
          });
          return true;
        });

        if (!paused) {
          leaseLost = true;
          return {
            runStatus: 'FAILED',
            executedSteps: executedCount,
            error: 'Execution lease lost before pausing for approval',
          };
        }

        return {
          runStatus: 'WAITING_APPROVAL',
          executedSteps: executedCount,
        };
      }

      // 3. Mark step RUNNING (only if lease still owned)
      const currentRow = remainingDbSteps[i];
      const markedRunning = await persistStepWithLease(
        runId,
        userId,
        leaseOwner,
        item.dbStepId,
        {
          status: 'RUNNING',
          ...(currentRow.startedAt ? {} : { startedAt: new Date() }),
        }
      );

      if (!markedRunning) {
        leaseLost = true;
        return {
          runStatus: 'FAILED',
          executedSteps: executedCount,
          error: 'Execution lease lost before starting step',
        };
      }

      // 4. Execute tool outside any DB transaction
      const execResult = await executeAgentPlan(
        [item.planStep],
        {
          userId,
          conversationId,
          runId,
          signal: abortController.signal,
        },
        {
          registry,
          approvedStepIndexes:
            item.dbStepId === approvedStepId
              ? [item.planStep.stepIndex]
              : [],
        }
      );

      if (leaseLost) {
        return {
          runStatus: 'FAILED',
          executedSteps: executedCount,
          error: 'Execution lease lost during step execution',
        };
      }

      // 5. Verify lease ownership before persisting step result
      if (
        execResult.status !== 'COMPLETED' ||
        !execResult.verification.allVerified
      ) {
        const errMsg =
          sanitizeAgentText(execResult.error ?? 'Step execution failed verification') ??
          'Step execution failed verification';

        const persistedFail = await prisma.$transaction(async (tx) => {
          const now = new Date();
          const owned = await tx.agentRun.findFirst({
            where: {
              id: runId,
              userId,
              status: 'EXECUTING',
              leaseOwner,
              leaseExpiresAt: { gt: now },
            },
            select: { id: true },
          });
          if (!owned) return false;
          await tx.agentStep.updateMany({
            where: { id: item.dbStepId, agentRunId: runId },
            data: { status: 'FAILED', errorSummary: errMsg, completedAt: now },
          });
          await tx.agentStep.updateMany({
            where: {
              agentRunId: runId,
              stepIndex: { gt: item.planStep.stepIndex },
              status: 'PENDING',
            },
            data: { status: 'SKIPPED', completedAt: now },
          });
          await tx.agentRun.updateMany({
            where: {
              id: runId,
              userId,
              status: 'EXECUTING',
              leaseOwner,
              leaseExpiresAt: { gt: now },
            },
            data: {
              status: 'FAILED',
              errorSummary: errMsg,
              completedAt: now,
              leaseOwner: null,
              leaseExpiresAt: null,
            },
          });
          return true;
        });

        if (!persistedFail) {
          return {
            runStatus: 'FAILED',
            executedSteps: executedCount,
            error: 'Execution lease lost before persisting step failure',
          };
        }

        return {
          runStatus: 'FAILED',
          executedSteps: executedCount,
          error: errMsg,
        };
      }

      const summary =
        sanitizeAgentText(
          execResult.toolOutputs[0]?.evidence?.summary ?? 'Step verified'
        ) ?? 'Step verified';

      const persistedDone = await persistStepWithLease(
        runId,
        userId,
        leaseOwner,
        item.dbStepId,
        {
          status: 'COMPLETED',
          resultSummary: summary,
          completedAt: new Date(),
        }
      );

      if (!persistedDone) {
        return {
          runStatus: 'FAILED',
          executedSteps: executedCount,
          error: 'Execution lease lost before persisting step completion',
        };
      }

      executedCount++;
    }

    const finalized = await finalizeRunWithLease(runId, userId, leaseOwner, {
      status: 'COMPLETED',
      completedAt: new Date(),
    });

    if (!finalized) {
      return {
        runStatus: 'FAILED',
        executedSteps: executedCount,
        error: 'Execution lease lost before finalizing run',
      };
    }

    return {
      runStatus: 'COMPLETED',
      executedSteps: executedCount,
    };
  } catch (err) {
    const safeErr =
      sanitizeAgentText(
        err instanceof Error ? err.message : 'Unexpected resume failure'
      ) ?? 'Unexpected resume failure';
    await finalizeRunWithLease(runId, userId, leaseOwner, {
      status: 'FAILED',
      completedAt: new Date(),
      errorSummary: safeErr,
    }).catch(() => undefined);
    return {
      runStatus: 'FAILED',
      executedSteps: executedCount,
      error: safeErr,
    };
  } finally {
    heartbeatStopped = true;
    clearInterval(heartbeat);
    if (inFlightHeartbeat) {
      await inFlightHeartbeat;
    }
  }
}

/**
 * Atomically record an approval decision (APPROVE or REJECT) and, if approved,
 * acquire a durable cross-process lease and resume remaining steps.
 */
export async function processApprovalDecisionAndResume(
  approvalId: string,
  userId: string,
  decision: 'APPROVE' | 'REJECT',
  options: {
    registry?: ToolRegistry;
    leaseDurationMs?: number;
    onAfterApprovalCas?: () => Promise<void>;
  } = {}
): Promise<ResumeOutcome> {
  const registry = options.registry ?? defaultToolRegistry;
  const leaseDurationMs = options.leaseDurationMs ?? DEFAULT_LEASE_DURATION_MS;
  const leaseOwner = randomUUID();
  const now = new Date();
  const leaseExpiresAt = new Date(now.getTime() + leaseDurationMs);

  let claim:
    | { kind: 'NOT_FOUND' }
    | { kind: 'EXPIRED' }
    | { kind: 'CONFLICT'; message: string }
    | {
        kind: 'REJECTED';
        updatedApproval: NonNullable<
          Awaited<ReturnType<typeof prisma.approvalRequest.findUnique>>
        >;
      }
    | {
        kind: 'CLAIMED';
        updatedApproval: NonNullable<
          Awaited<ReturnType<typeof prisma.approvalRequest.findUnique>>
        >;
        run: NonNullable<
          Awaited<ReturnType<typeof prisma.agentRun.findUnique>>
        >;
        approvedStepId: string;
        approvedStepIndex: number;
        allSteps: PersistedStepRow[];
      };

  try {
    claim = await prisma.$transaction(async (tx) => {
      const existing = await tx.approvalRequest.findFirst({
        where: { id: approvalId, userId },
        include: {
          agentRun: true,
          agentStep: true,
        },
      });

      if (!existing) {
        return { kind: 'NOT_FOUND' as const };
      }

      if (existing.status !== 'PENDING') {
        return {
          kind: 'CONFLICT' as const,
          message: 'Approval request has already been decided',
        };
      }

      if (existing.expiresAt <= now) {
        await tx.approvalRequest.updateMany({
          where: { id: existing.id, userId, status: 'PENDING' },
          data: { status: 'EXPIRED', respondedAt: now },
        });
        if (existing.agentStep.status === 'WAITING_APPROVAL') {
          await tx.agentStep.updateMany({
            where: { id: existing.agentStepId, status: 'WAITING_APPROVAL' },
            data: {
              status: 'FAILED',
              errorSummary: 'Approval request expired',
              completedAt: now,
            },
          });
        }
        if (existing.agentRun.status === 'WAITING_APPROVAL') {
          await tx.agentRun.updateMany({
            where: { id: existing.agentRunId, userId, status: 'WAITING_APPROVAL' },
            data: {
              status: 'FAILED',
              errorSummary: 'Approval request expired',
              completedAt: now,
            },
          });
        }
        return { kind: 'EXPIRED' as const };
      }

      if (
        existing.agentRun.userId !== userId ||
        existing.agentRun.id !== existing.agentStep.agentRunId ||
        existing.agentRun.status !== 'WAITING_APPROVAL' ||
        existing.agentStep.status !== 'WAITING_APPROVAL'
      ) {
        return {
          kind: 'CONFLICT' as const,
          message: 'Agent run or step is not awaiting approval',
        };
      }

      const targetStatus = decision === 'APPROVE' ? 'APPROVED' : 'REJECTED';
      const appUpdate = await tx.approvalRequest.updateMany({
        where: {
          id: existing.id,
          userId,
          status: 'PENDING',
          expiresAt: { gt: now },
        },
        data: {
          status: targetStatus,
          respondedAt: now,
        },
      });

      if (appUpdate.count === 0) {
        throw new ClaimConflictError('Approval request was concurrently modified');
      }

      if (options.onAfterApprovalCas && process.env.NODE_ENV !== 'production') {
        await options.onAfterApprovalCas();
      }

      if (decision === 'REJECT') {
        const runReject = await tx.agentRun.updateMany({
          where: { id: existing.agentRunId, userId, status: 'WAITING_APPROVAL' },
          data: {
            status: 'FAILED',
            errorSummary: 'Action rejected by user',
            completedAt: now,
            leaseOwner: null,
            leaseExpiresAt: null,
          },
        });
        if (runReject.count === 0) {
          throw new ClaimConflictError('Agent run is already executing or resolved');
        }
        await tx.agentStep.updateMany({
          where: { id: existing.agentStepId, status: 'WAITING_APPROVAL' },
          data: {
            status: 'FAILED',
            errorSummary: 'Rejected by user',
            completedAt: now,
          },
        });
        await tx.agentStep.updateMany({
          where: {
            agentRunId: existing.agentRunId,
            stepIndex: { gt: existing.agentStep.stepIndex },
            status: 'PENDING',
          },
          data: {
            status: 'SKIPPED',
            completedAt: now,
          },
        });

        const updatedApproval = await tx.approvalRequest.findUniqueOrThrow({
          where: { id: existing.id },
        });
        return { kind: 'REJECTED' as const, updatedApproval };
      }

      // Atomically claim AgentRun with durable cross-process lease
      const runLock = await tx.agentRun.updateMany({
        where: {
          id: existing.agentRunId,
          userId,
          status: 'WAITING_APPROVAL',
        },
        data: {
          status: 'EXECUTING',
          leaseOwner,
          leaseExpiresAt,
        },
      });

      if (runLock.count === 0) {
        throw new ClaimConflictError('Agent run is already executing or resolved');
      }

      const updatedApproval = await tx.approvalRequest.findUniqueOrThrow({
        where: { id: existing.id },
      });
      const allSteps = await tx.agentStep.findMany({
        where: { agentRunId: existing.agentRunId },
        orderBy: { stepIndex: 'asc' },
      });

      return {
        kind: 'CLAIMED' as const,
        updatedApproval,
        run: existing.agentRun,
        approvedStepId: existing.agentStepId,
        approvedStepIndex: existing.agentStep.stepIndex,
        allSteps,
      };
    });
  } catch (err) {
    if (err instanceof ClaimConflictError) {
      return { kind: 'CONFLICT', message: err.message };
    }
    throw err;
  }

  if (claim.kind === 'NOT_FOUND') return { kind: 'NOT_FOUND' };
  if (claim.kind === 'EXPIRED') return { kind: 'EXPIRED' };
  if (claim.kind === 'CONFLICT') {
    return { kind: 'CONFLICT', message: claim.message };
  }
  if (claim.kind === 'REJECTED') {
    return {
      kind: 'REJECTED',
      approval: toSafeApprovalPayload(claim.updatedApproval),
      runStatus: 'FAILED',
    };
  }

  const safeApproval = toSafeApprovalPayload(claim.updatedApproval);

  if (claim.allSteps.length > MAX_PLAN_STEPS) {
    await finalizeRunWithLease(claim.run.id, userId, leaseOwner, {
      status: 'FAILED',
      completedAt: new Date(),
      errorSummary: `Plan exceeds maximum limit of ${MAX_PLAN_STEPS} steps`,
    });
    return {
      kind: 'RESUMED',
      approval: safeApproval,
      runStatus: 'FAILED',
      executedSteps: 0,
      error: `Plan exceeds maximum limit of ${MAX_PLAN_STEPS} steps`,
    };
  }

  const remainingDbSteps = claim.allSteps.filter(
    (s) =>
      s.stepIndex >= claim.approvedStepIndex &&
      (s.status === 'WAITING_APPROVAL' || s.status === 'PENDING')
  );

  activeRecoveryClaims.add(claim.run.id);
  try {
    const execOutcome = await executeRemainingSteps({
      runId: claim.run.id,
      conversationId: claim.run.conversationId,
      userId,
      leaseOwner,
      leaseDurationMs,
      remainingDbSteps,
      approvedStepId: claim.approvedStepId,
      registry,
    });

    return {
      kind: 'RESUMED',
      approval: safeApproval,
      runStatus: execOutcome.runStatus,
      executedSteps: execOutcome.executedSteps,
      ...(execOutcome.error ? { error: execOutcome.error } : {}),
    };
  } finally {
    activeRecoveryClaims.delete(claim.run.id);
  }
}

/**
 * Safely recover an interrupted AgentRun left in EXECUTING after a worker crash.
 * Uses a durable cross-process lease (leaseOwner + leaseExpiresAt) claimed atomically
 * via conditional PostgreSQL update. activeRecoveryClaims is only an optional local
 * fast-path optimization, never the cross-process safety guarantee.
 */
export async function recoverInterruptedAgentRun(
  runId: string,
  userId: string,
  options: {
    registry?: ToolRegistry;
    leaseDurationMs?: number;
    skipLocalGuard?: boolean;
  } = {}
): Promise<CrashRecoveryOutcome> {
  const registry = options.registry ?? defaultToolRegistry;
  const leaseDurationMs = options.leaseDurationMs ?? DEFAULT_LEASE_DURATION_MS;
  const leaseOwner = randomUUID();
  const useLocalGuard =
    !options.skipLocalGuard || process.env.NODE_ENV === 'production';

  if (useLocalGuard && activeRecoveryClaims.has(runId)) {
    return { kind: 'NOT_INTERRUPTED', status: 'EXECUTING' };
  }
  if (useLocalGuard) {
    activeRecoveryClaims.add(runId);
  }

  try {
    const now = new Date();
    const leaseExpiresAt = new Date(now.getTime() + leaseDurationMs);

    const recovery = await prisma.$transaction(async (tx) => {
      const run = await tx.agentRun.findFirst({
        where: { id: runId, userId },
        include: { steps: { orderBy: { stepIndex: 'asc' } } },
      });

      if (!run) {
        return { kind: 'NOT_FOUND' as const };
      }

      if (run.status !== 'EXECUTING') {
        return { kind: 'NOT_INTERRUPTED' as const, status: run.status };
      }

      // Only reclaim if no active unexpired lease is held
      if (run.leaseExpiresAt && run.leaseExpiresAt > now) {
        return { kind: 'NOT_INTERRUPTED' as const, status: run.status };
      }

      // Atomically claim durable lease across processes
      const claimRes = await tx.agentRun.updateMany({
        where: {
          id: run.id,
          userId,
          status: 'EXECUTING',
          OR: [
            { leaseExpiresAt: null },
            { leaseExpiresAt: { lte: now } },
          ],
        },
        data: {
          leaseOwner,
          leaseExpiresAt,
        },
      });

      if (claimRes.count === 0) {
        return { kind: 'NOT_INTERRUPTED' as const, status: 'EXECUTING' };
      }

      const runningStep = run.steps.find((s) => s.status === 'RUNNING');

      if (runningStep) {
        const tool = registry.get(runningStep.toolName);
        const isSafeRead =
          tool !== undefined &&
          tool.riskLevel === 'READ' &&
          !tool.requiresApproval;

        if (!isSafeRead) {
          const errMsg =
            'Execution interrupted while non-read step was RUNNING; outcome is ambiguous and cannot be auto-retried.';
          await tx.agentStep.updateMany({
            where: { id: runningStep.id, status: 'RUNNING' },
            data: {
              status: 'FAILED',
              errorSummary: errMsg,
              completedAt: now,
            },
          });
          await tx.agentStep.updateMany({
            where: {
              agentRunId: run.id,
              stepIndex: { gt: runningStep.stepIndex },
              status: 'PENDING',
            },
            data: {
              status: 'SKIPPED',
              completedAt: now,
            },
          });
          await tx.agentRun.updateMany({
            where: { id: run.id, userId, status: 'EXECUTING', leaseOwner },
            data: {
              status: 'FAILED',
              errorSummary: errMsg,
              completedAt: now,
              leaseOwner: null,
              leaseExpiresAt: null,
            },
          });
          return { kind: 'FAILED_AMBIGUOUS' as const, error: errMsg };
        }

        const remaining = run.steps.filter(
          (s) =>
            s.stepIndex >= runningStep.stepIndex &&
            (s.status === 'RUNNING' || s.status === 'PENDING')
        );
        return { kind: 'RESUME' as const, run, remaining };
      }

      // No RUNNING step (crashed between COMPLETED and next PENDING step)
      const remaining = run.steps.filter((s) => s.status === 'PENDING');
      if (remaining.length === 0) {
        const allDone =
          run.steps.length > 0 && run.steps.every((s) => s.status === 'COMPLETED');
        if (allDone) {
          await tx.agentRun.updateMany({
            where: { id: run.id, userId, status: 'EXECUTING', leaseOwner },
            data: {
              status: 'COMPLETED',
              completedAt: now,
              leaseOwner: null,
              leaseExpiresAt: null,
            },
          });
          return { kind: 'ALREADY_DONE' as const };
        }
        const errMsg = 'Interrupted run has no recoverable remaining steps.';
        await tx.agentRun.updateMany({
          where: { id: run.id, userId, status: 'EXECUTING', leaseOwner },
          data: {
            status: 'FAILED',
            errorSummary: errMsg,
            completedAt: now,
            leaseOwner: null,
            leaseExpiresAt: null,
          },
        });
        return { kind: 'FAILED_AMBIGUOUS' as const, error: errMsg };
      }

      return { kind: 'RESUME' as const, run, remaining };
    });

    if (recovery.kind === 'NOT_FOUND') return { kind: 'NOT_FOUND' };
    if (recovery.kind === 'NOT_INTERRUPTED') {
      return { kind: 'NOT_INTERRUPTED', status: recovery.status };
    }
    if (recovery.kind === 'ALREADY_DONE') {
      return { kind: 'RECOVERED', runStatus: 'COMPLETED', executedSteps: 0 };
    }
    if (recovery.kind === 'FAILED_AMBIGUOUS') {
      return {
        kind: 'RECOVERED',
        runStatus: 'FAILED',
        executedSteps: 0,
        error: recovery.error,
      };
    }

    const execOutcome = await executeRemainingSteps({
      runId: recovery.run.id,
      conversationId: recovery.run.conversationId,
      userId,
      leaseOwner,
      leaseDurationMs,
      remainingDbSteps: recovery.remaining,
      approvedStepId: null,
      registry,
    });

    return {
      kind: 'RECOVERED',
      runStatus: execOutcome.runStatus,
      executedSteps: execOutcome.executedSteps,
      ...(execOutcome.error ? { error: execOutcome.error } : {}),
    };
  } finally {
    if (useLocalGuard) {
      activeRecoveryClaims.delete(runId);
    }
  }
}
