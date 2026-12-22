import { MAX_PLAN_STEPS } from '@/agent/planner';
import {
  verifyAgentRun,
  verifyStepExecution,
  type RunVerificationSummary,
} from '@/agent/verifier';
import type {
  AgentExecutionContext,
  AgentRunStatus,
  PlanStep,
} from '@/agent/types';
import {
  defaultToolRegistry,
  type ToolContext,
  type ToolExecutionResult,
  type ToolRegistry,
} from '@/tools/registry';

export interface AgentToolOutput {
  stepIndex: number;
  toolName: string;
  data?: unknown;
  evidence?: ToolExecutionResult['evidence'];
}

export interface AgentExecutionResult {
  runId: string;
  status: AgentRunStatus;
  steps: PlanStep[];
  toolOutputs: AgentToolOutput[];
  verification: RunVerificationSummary;
  pendingApprovalStep?: PlanStep;
  error?: string;
}

export interface ExecutePlanOptions {
  registry?: ToolRegistry;
  approvedStepIndexes?: number[];
  approvedToolNames?: string[];
  onStepStart?: (step: PlanStep) => void;
}

/**
 * Execute a validated plan using registered tools in a bounded loop (max 5 steps).
 * - Enforces userId injection from AgentExecutionContext (never from LLM args).
 * - Validates every tool name and Zod input before execution.
 * - Blocks EXTERNAL_SENSITIVE / requiresApproval tools unless explicitly approved.
 * - Stops safely on failure, cancellation (AbortSignal), or pending approval.
 * - Never marks an unexecuted or unverified step as COMPLETED.
 */
export async function executeAgentPlan(
  planSteps: PlanStep[],
  ctx: AgentExecutionContext,
  options: ExecutePlanOptions = {}
): Promise<AgentExecutionResult> {
  const registry = options.registry ?? defaultToolRegistry;
  const approvedIndexes = new Set(options.approvedStepIndexes ?? []);
  const approvedTools = new Set(options.approvedToolNames ?? []);

  // Clone steps so caller's array is never mutated
  const steps: PlanStep[] = planSteps.map((s) => ({
    ...s,
    status: 'PENDING',
    error: undefined,
  }));
  const resultsByStepIndex: Record<number, ToolExecutionResult | undefined> = {};
  const toolOutputs: AgentToolOutput[] = [];

  if (!ctx.userId || !ctx.conversationId || !ctx.runId) {
    return {
      runId: ctx.runId || '',
      status: 'FAILED',
      steps,
      toolOutputs,
      verification: verifyAgentRun(steps, resultsByStepIndex),
      error:
        'Invalid AgentExecutionContext: userId, conversationId, and runId are required.',
    };
  }

  if (steps.length === 0) {
    return {
      runId: ctx.runId,
      status: 'FAILED',
      steps,
      toolOutputs,
      verification: verifyAgentRun(steps, resultsByStepIndex),
      error: 'Cannot execute an empty plan.',
    };
  }

  if (steps.length > MAX_PLAN_STEPS) {
    return {
      runId: ctx.runId,
      status: 'FAILED',
      steps,
      toolOutputs,
      verification: verifyAgentRun(steps, resultsByStepIndex),
      error: `Plan exceeds maximum allowed limit of ${MAX_PLAN_STEPS} steps.`,
    };
  }

  const toolCtx: ToolContext = {
    userId: ctx.userId,
    conversationId: ctx.conversationId,
    runId: ctx.runId,
    signal: ctx.signal,
  };

  for (let i = 0; i < steps.length; i++) {
    const step = steps[i];

    // 1. Check AbortSignal cancellation before starting step
    if (ctx.signal?.aborted) {
      for (let j = i; j < steps.length; j++) {
        steps[j].status = 'SKIPPED';
      }
      return {
        runId: ctx.runId,
        status: 'CANCELLED',
        steps,
        toolOutputs,
        verification: verifyAgentRun(steps, resultsByStepIndex),
        error: 'Execution cancelled by AbortSignal.',
      };
    }

    // 2. Validate tool existence and Zod arguments
    const validation = registry.validateCall(step.toolName, step.args);
    if (!validation.valid) {
      step.status = 'FAILED';
      step.error = validation.error;
      resultsByStepIndex[step.stepIndex] = {
        ok: false,
        error: validation.error,
      };
      for (let j = i + 1; j < steps.length; j++) {
        steps[j].status = 'SKIPPED';
      }
      return {
        runId: ctx.runId,
        status: 'FAILED',
        steps,
        toolOutputs,
        verification: verifyAgentRun(steps, resultsByStepIndex),
        error: validation.error,
      };
    }

    const tool = validation.tool;
    const isSensitive =
      tool.riskLevel === 'EXTERNAL_SENSITIVE' || tool.requiresApproval;
    const isApproved =
      approvedIndexes.has(step.stepIndex) || approvedTools.has(tool.name);

    // 3. Enforce approval gate for sensitive tools
    if (isSensitive && !isApproved) {
      step.status = 'WAITING_APPROVAL';
      for (let j = i + 1; j < steps.length; j++) {
        steps[j].status = 'SKIPPED';
      }
      return {
        runId: ctx.runId,
        status: 'WAITING_APPROVAL',
        steps,
        toolOutputs,
        verification: verifyAgentRun(steps, resultsByStepIndex),
        pendingApprovalStep: step,
      };
    }

    // 4. Execute tool with session-scoped ToolContext
    step.status = 'RUNNING';
    options.onStepStart?.(step);
    let result: ToolExecutionResult;
    try {
      result = isSensitive
        ? await tool.execute(validation.parsedInput, toolCtx)
        : await registry.execute(tool.name, validation.parsedInput, toolCtx);
    } catch (err) {
      result = {
        ok: false,
        error:
          err instanceof Error
            ? err.message
            : `Unexpected error executing "${tool.name}"`,
      };
    }

    resultsByStepIndex[step.stepIndex] = result;

    // Check cancellation after execution
    if (ctx.signal?.aborted) {
      step.status = 'FAILED';
      step.error = 'Execution cancelled by AbortSignal.';
      for (let j = i + 1; j < steps.length; j++) {
        steps[j].status = 'SKIPPED';
      }
      return {
        runId: ctx.runId,
        status: 'CANCELLED',
        steps,
        toolOutputs,
        verification: verifyAgentRun(steps, resultsByStepIndex),
        error: 'Execution cancelled by AbortSignal.',
      };
    }

    // 5. Verify actual execution evidence before marking COMPLETED
    const candidateCompleted: PlanStep = {
      ...step,
      status: result.ok ? 'COMPLETED' : 'FAILED',
    };
    const verification = verifyStepExecution(candidateCompleted, result);

    if (!result.ok || !verification.verified) {
      step.status = 'FAILED';
      step.error = verification.reason;
      for (let j = i + 1; j < steps.length; j++) {
        steps[j].status = 'SKIPPED';
      }
      return {
        runId: ctx.runId,
        status: 'FAILED',
        steps,
        toolOutputs,
        verification: verifyAgentRun(steps, resultsByStepIndex),
        error: verification.reason,
      };
    }

    step.status = 'COMPLETED';
    step.args = validation.parsedInput;
    toolOutputs.push({
      stepIndex: step.stepIndex,
      toolName: tool.name,
      data: result.data,
      evidence: result.evidence,
    });
  }

  const finalVerification = verifyAgentRun(steps, resultsByStepIndex);
  return {
    runId: ctx.runId,
    status: finalVerification.allVerified ? 'COMPLETED' : 'FAILED',
    steps,
    toolOutputs,
    verification: finalVerification,
  };
}
