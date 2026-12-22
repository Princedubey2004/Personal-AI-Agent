import { z } from 'zod';
import { streamOllamaChat, type OllamaChatMessage } from '@/lib/ollama';
import type { PlanStep } from '@/agent/types';
import type { ToolRegistry } from '@/tools/registry';
import type { JsonCompletionFn } from '@/agent/router';

export const MAX_PLAN_STEPS = 5;

export interface PlanResult {
  achievable: boolean;
  reason: string;
  clarifyingQuestion?: string;
  steps: PlanStep[];
}

const ProposedStepSchema = z.object({
  title: z.string().trim().min(1).max(120),
  toolName: z.string().trim().min(1),
  args: z.record(z.string(), z.unknown()).default({}),
});

const PlannerResponseSchema = z.object({
  achievable: z.boolean(),
  reason: z.string().trim().min(1).max(400),
  clarifyingQuestion: z.string().trim().max(300).optional(),
  steps: z.array(ProposedStepSchema).max(MAX_PLAN_STEPS).default([]),
});

const defaultCompleteJson: JsonCompletionFn = async (messages, signal) => {
  const res = await streamOllamaChat(messages, {
    format: 'json',
    temperature: 0.1,
    signal,
  });
  return res.content;
};

/**
 * Convert an actionable user request into a bounded execution plan (max 5 steps)
 * using ONLY tools registered in the provided ToolRegistry.
 * Validates every proposed tool name and argument against the tool's Zod schema.
 */
export async function createExecutionPlan(
  userRequest: string,
  registry: ToolRegistry,
  options: {
    signal?: AbortSignal;
    completeJson?: JsonCompletionFn;
  } = {}
): Promise<PlanResult> {
  const trimmed = userRequest.trim();
  if (!trimmed) {
    return {
      achievable: false,
      reason: 'Request is empty.',
      steps: [],
    };
  }

  const summaries = registry.listSummaries();
  if (summaries.length === 0) {
    return {
      achievable: false,
      reason: 'No tools are currently registered to execute this request.',
      steps: [],
    };
  }

  const toolDescriptions = summaries
    .map(
      (t) =>
        `- ${t.name} [${t.riskLevel}${t.requiresApproval ? ', requires approval' : ''}]: ${t.description}${
          t.parameterHint ? ` | args: ${t.parameterHint}` : ''
        }`
    )
    .join('\n');

  const messages: OllamaChatMessage[] = [
    {
      role: 'system',
      content: `You are a task planner. Break the user's request into at most ${MAX_PLAN_STEPS} concrete steps using ONLY the registered tools listed below.
Rules:
1. NEVER invent or reference a tool that is not in the registered tools list.
2. Use ONLY the exact argument keys shown in each tool's "args" schema. Pass {} when no filter is requested.
3. If the request requires capabilities not covered by the registered tools, set "achievable": false, "steps": [], and explain what is missing in "reason".
4. If critical information is missing, set "achievable": false, "steps": [], and ask one short "clarifyingQuestion".
5. Maximum ${MAX_PLAN_STEPS} steps.

Registered tools:
${toolDescriptions}

Respond with valid JSON ONLY matching:
{
  "achievable": true|false,
  "reason": "brief explanation",
  "clarifyingQuestion": "optional question if info is missing",
  "steps": [{"title":"short step title","toolName":"exact_tool_name","args":{}}]
}`,
    },
    {
      role: 'user',
      content: trimmed,
    },
  ];

  try {
    const completeJson = options.completeJson ?? defaultCompleteJson;
    const raw = await completeJson(messages, options.signal);
    const parsedJson = JSON.parse(raw);
    const validated = PlannerResponseSchema.safeParse(parsedJson);

    if (!validated.success) {
      return {
        achievable: false,
        reason: 'Planner output failed schema validation or exceeded step limits.',
        steps: [],
      };
    }

    if (!validated.data.achievable || validated.data.steps.length === 0) {
      return {
        achievable: false,
        reason: validated.data.reason,
        clarifyingQuestion: validated.data.clarifyingQuestion,
        steps: [],
      };
    }

    // Validate every proposed tool and its arguments against the registry
    const validatedSteps: PlanStep[] = [];
    for (let i = 0; i < validated.data.steps.length; i++) {
      const proposed = validated.data.steps[i];
      const check = registry.validateCall(proposed.toolName, proposed.args);

      if (!check.valid) {
        return {
          achievable: false,
          reason: `Plan rejected: ${check.error}`,
          steps: [],
        };
      }

      validatedSteps.push({
        stepIndex: i,
        title: proposed.title,
        toolName: check.tool.name,
        args: check.parsedInput,
        status: check.tool.requiresApproval ? 'WAITING_APPROVAL' : 'PENDING',
      });
    }

    return {
      achievable: true,
      reason: validated.data.reason,
      steps: validatedSteps,
    };
  } catch {
    return {
      achievable: false,
      reason: 'Failed to generate a valid execution plan.',
      steps: [],
    };
  }
}
