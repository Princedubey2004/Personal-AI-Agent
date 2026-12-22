import { z } from 'zod';
import { streamOllamaChat, type OllamaChatMessage } from '@/lib/ollama';
import type { ToolSummary } from '@/tools/registry';

export type RouterIntent = 'SIMPLE_CHAT' | 'ACTIONABLE_TASK';

export interface RouterResult {
  intent: RouterIntent;
  confidence: number;
  reason: string;
}

const RouterResponseSchema = z.object({
  intent: z.enum(['SIMPLE_CHAT', 'ACTIONABLE_TASK']),
  confidence: z.number().min(0).max(1),
  reason: z.string().min(1).max(300),
});

export type JsonCompletionFn = (
  messages: OllamaChatMessage[],
  signal?: AbortSignal
) => Promise<string>;

const defaultCompleteJson: JsonCompletionFn = async (messages, signal) => {
  const res = await streamOllamaChat(messages, {
    format: 'json',
    temperature: 0.1,
    signal,
  });
  return res.content;
};

const MIN_ACTIONABLE_CONFIDENCE = 0.6;

/**
 * Classify a user message as SIMPLE_CHAT or ACTIONABLE_TASK using local Ollama.
 * Never executes any tools. Falls back to SIMPLE_CHAT when uncertain,
 * when no tools are registered, or when structured output fails validation.
 */
export async function routeUserIntent(
  userMessage: string,
  options: {
    tools?: ToolSummary[];
    signal?: AbortSignal;
    completeJson?: JsonCompletionFn;
  } = {}
): Promise<RouterResult> {
  const trimmed = userMessage.trim();
  if (!trimmed) {
    return {
      intent: 'SIMPLE_CHAT',
      confidence: 1,
      reason: 'Empty message defaults to simple chat.',
    };
  }

  const tools = options.tools ?? [];
  if (tools.length === 0) {
    return {
      intent: 'SIMPLE_CHAT',
      confidence: 1,
      reason: 'No executable tools are registered; routing to direct chat.',
    };
  }

  const toolList = tools
    .map((t) => `- ${t.name} (${t.category}): ${t.description}`)
    .join('\n');

  const messages: OllamaChatMessage[] = [
    {
      role: 'system',
      content: `You are an intent router. Classify the user's request as either SIMPLE_CHAT or ACTIONABLE_TASK.
- SIMPLE_CHAT: general conversation, explanations, greetings, coding Q&A, or requests that do NOT require calling any registered tool.
- ACTIONABLE_TASK: requests that clearly require executing one or more of the registered tools below.
If uncertain, choose SIMPLE_CHAT.

Registered tools:
${toolList}

Respond with valid JSON ONLY matching:
{"intent":"SIMPLE_CHAT"|"ACTIONABLE_TASK","confidence":0.0-1.0,"reason":"brief reason"}`,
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
    const validated = RouterResponseSchema.safeParse(parsedJson);

    if (!validated.success) {
      return {
        intent: 'SIMPLE_CHAT',
        confidence: 0,
        reason: 'Router output failed schema validation; defaulting to SIMPLE_CHAT.',
      };
    }

    if (
      validated.data.intent === 'ACTIONABLE_TASK' &&
      validated.data.confidence < MIN_ACTIONABLE_CONFIDENCE
    ) {
      return {
        intent: 'SIMPLE_CHAT',
        confidence: validated.data.confidence,
        reason: 'Confidence below threshold; defaulting to SIMPLE_CHAT.',
      };
    }

    return validated.data;
  } catch {
    return {
      intent: 'SIMPLE_CHAT',
      confidence: 0,
      reason: 'Router failed to parse response; defaulting to SIMPLE_CHAT.',
    };
  }
}
