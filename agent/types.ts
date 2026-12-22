export type AgentRunStatus =
  | 'PLANNING'
  | 'EXECUTING'
  | 'WAITING_APPROVAL'
  | 'VERIFYING'
  | 'COMPLETED'
  | 'FAILED'
  | 'CANCELLED';

export type AgentStepStatus =
  | 'PENDING'
  | 'RUNNING'
  | 'WAITING_APPROVAL'
  | 'COMPLETED'
  | 'FAILED'
  | 'SKIPPED';

export interface PlanStep {
  stepIndex: number;
  title: string;
  toolName: string;
  args: Record<string, unknown>;
  status: AgentStepStatus;
  error?: string;
}

export interface AgentExecutionContext {
  userId: string;
  conversationId: string;
  runId: string;
  signal?: AbortSignal;
}

export interface AgentState {
  runId: string;
  userId: string;
  conversationId: string;
  userMessage: string;
  status: AgentRunStatus;
  steps: PlanStep[];
  currentStepIndex: number;
  clarifyingQuestion?: string;
  finalResponse?: string;
  error?: string;
}
