import type { PlanStep } from '@/agent/types';
import type { ToolExecutionResult } from '@/tools/registry';

export type VerificationStatus = 'VERIFIED' | 'UNVERIFIED' | 'FAILED';

export interface VerificationEvidence {
  executed: boolean;
  toolName: string;
  ok: boolean;
  recordId?: string;
  recordCount?: number;
  filePath?: string;
  exitCode?: number;
  httpStatus?: number;
  summary?: string;
  verifiedAt: string;
}

export interface StepVerificationResult {
  stepIndex: number;
  toolName: string;
  status: VerificationStatus;
  verified: boolean;
  reason: string;
  evidence?: VerificationEvidence;
}

export interface RunVerificationSummary {
  allVerified: boolean;
  verifiedCount: number;
  failedCount: number;
  unverifiedCount: number;
  results: StepVerificationResult[];
}

function hasConcreteEvidence(result: ToolExecutionResult): boolean {
  const ev = result.evidence;
  if (!ev) return false;
  return Boolean(
    ev.recordId ||
      ev.recordCount !== undefined ||
      ev.filePath ||
      ev.exitCode !== undefined ||
      ev.httpStatus !== undefined ||
      ev.summary
  );
}

/**
 * Verify a single executed step.
 * Never marks a step as VERIFIED without actual execution and concrete evidence.
 */
export function verifyStepExecution(
  step: PlanStep,
  result?: ToolExecutionResult
): StepVerificationResult {
  if (!result) {
    return {
      stepIndex: step.stepIndex,
      toolName: step.toolName,
      status: 'UNVERIFIED',
      verified: false,
      reason: 'Step has not been executed.',
    };
  }

  if (step.status !== 'COMPLETED' || !result.ok) {
    return {
      stepIndex: step.stepIndex,
      toolName: step.toolName,
      status: 'FAILED',
      verified: false,
      reason: result.error ?? `Step ended with status ${step.status}.`,
    };
  }

  if (!hasConcreteEvidence(result)) {
    return {
      stepIndex: step.stepIndex,
      toolName: step.toolName,
      status: 'UNVERIFIED',
      verified: false,
      reason:
        'Tool reported success but provided no verifiable execution evidence.',
    };
  }

  if (
    result.evidence?.exitCode !== undefined &&
    result.evidence.exitCode !== 0
  ) {
    return {
      stepIndex: step.stepIndex,
      toolName: step.toolName,
      status: 'FAILED',
      verified: false,
      reason: `Process exited with non-zero code ${result.evidence.exitCode}.`,
    };
  }

  return {
    stepIndex: step.stepIndex,
    toolName: step.toolName,
    status: 'VERIFIED',
    verified: true,
    reason: result.evidence?.summary ?? 'Execution verified with tool evidence.',
    evidence: {
      executed: true,
      toolName: step.toolName,
      ok: true,
      ...result.evidence,
      verifiedAt: new Date().toISOString(),
    },
  };
}

/**
 * Verify all steps of an agent run.
 * allVerified is true only when there is at least one step and every step is VERIFIED.
 */
export function verifyAgentRun(
  steps: PlanStep[],
  resultsByStepIndex: Record<number, ToolExecutionResult | undefined>
): RunVerificationSummary {
  const results = steps.map((step) =>
    verifyStepExecution(step, resultsByStepIndex[step.stepIndex])
  );

  const verifiedCount = results.filter((r) => r.status === 'VERIFIED').length;
  const failedCount = results.filter((r) => r.status === 'FAILED').length;
  const unverifiedCount = results.filter((r) => r.status === 'UNVERIFIED').length;

  return {
    allVerified: steps.length > 0 && verifiedCount === steps.length,
    verifiedCount,
    failedCount,
    unverifiedCount,
    results,
  };
}
