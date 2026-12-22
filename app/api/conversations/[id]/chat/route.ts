import { randomUUID } from 'crypto';
import { NextResponse } from 'next/server';
import { auth } from '@/lib/auth';
import { AssistantChatSchema } from '@/utils/validators';
import { streamOllamaChat } from '@/lib/ollama';
import {
  buildAgentSynthesisMessages,
  prepareAssistantChat,
  saveAssistantReply,
} from '@/services/assistantService';
import { routeUserIntent } from '@/agent/router';
import { createExecutionPlan } from '@/agent/planner';
import { executeAgentPlan } from '@/agent/runner';
import { defaultToolRegistry } from '@/tools/registry';
import '@/tools/careerTools';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

type Params = { params: Promise<{ id: string }> };

function encodeSseEvent(payload: Record<string, unknown>): Uint8Array {
  return new TextEncoder().encode(`data: ${JSON.stringify(payload)}\n\n`);
}

function toSafeClientError(err: unknown): string {
  if (err instanceof Error && err.message.startsWith('Unable to connect to local Ollama')) {
    return 'Local AI model is currently unavailable. Please ensure Ollama is running.';
  }
  if (err instanceof Error && err.message.includes('timed out')) {
    return 'The assistant took too long to respond. Please try again.';
  }
  return 'Assistant generation failed. Please try again.';
}

// POST /api/conversations/[id]/chat — Route intent, run tools if actionable, and stream response
export async function POST(req: Request, { params }: Params) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ success: false, error: 'Invalid JSON body' }, { status: 400 });
  }

  const parsed = AssistantChatSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { success: false, error: 'Validation failed', details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  const { id: conversationId } = await params;
  const userId = session.user.id;
  const userContent = parsed.data.content;

  const prepared = await prepareAssistantChat(
    conversationId,
    userId,
    userContent
  );

  if (!prepared) {
    return NextResponse.json(
      { success: false, error: 'Conversation not found' },
      { status: 404 }
    );
  }

  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      let closed = false;
      const safeEnqueue = (chunk: Uint8Array) => {
        if (!closed && !req.signal.aborted) {
          controller.enqueue(chunk);
        }
      };

      try {
        const route = await routeUserIntent(userContent, {
          tools: defaultToolRegistry.listSummaries(),
          signal: req.signal,
        });

        let messagesForOllama = prepared.ollamaMessages;
        const replyMetadata: Record<string, unknown> = {
          intent: route.intent,
        };

        if (route.intent === 'ACTIONABLE_TASK' && !req.signal.aborted) {
          const runId = randomUUID();
          replyMetadata.agentRunId = runId;

          safeEnqueue(
            encodeSseEvent({ type: 'status', phase: 'planning', runId })
          );

          const plan = await createExecutionPlan(
            userContent,
            defaultToolRegistry,
            { signal: req.signal }
          );

          if (!plan.achievable || plan.steps.length === 0) {
            replyMetadata.agentStatus = 'UNACHIEVABLE';
            messagesForOllama = buildAgentSynthesisMessages(userContent, {
              kind: 'UNACHIEVABLE_PLAN',
              plan,
            });
          } else {
            safeEnqueue(
              encodeSseEvent({
                type: 'status',
                phase: 'executing',
                runId,
                stepCount: plan.steps.length,
              })
            );

            const execution = await executeAgentPlan(
              plan.steps,
              {
                userId,
                conversationId,
                runId,
                signal: req.signal,
              },
              {
                registry: defaultToolRegistry,
                onStepStart: (step) => {
                  safeEnqueue(
                    encodeSseEvent({
                      type: 'status',
                      phase: 'tool',
                      toolName: step.toolName,
                    })
                  );
                },
              }
            );

            safeEnqueue(
              encodeSseEvent({ type: 'status', phase: 'synthesizing' })
            );

            replyMetadata.agentStatus = execution.status;
            replyMetadata.toolsUsed = execution.toolOutputs.map(
              (o) => o.toolName
            );
            replyMetadata.allVerified = execution.verification.allVerified;

            messagesForOllama = buildAgentSynthesisMessages(userContent, {
              kind: 'EXECUTION_RESULT',
              execution,
            });
          }
        }

        if (req.signal.aborted) {
          closed = true;
          controller.close();
          return;
        }

        const result = await streamOllamaChat(messagesForOllama, {
          signal: req.signal,
          onToken: (delta) => {
            safeEnqueue(encodeSseEvent({ type: 'delta', content: delta }));
          },
        });

        if (req.signal.aborted) {
          closed = true;
          controller.close();
          return;
        }

        const savedMessage = await saveAssistantReply(
          conversationId,
          userId,
          result.content,
          {
            ...replyMetadata,
            model: result.model,
            promptEvalCount: result.promptEvalCount,
            evalCount: result.evalCount,
            totalDurationMs: result.totalDurationMs,
          }
        );

        safeEnqueue(
          encodeSseEvent({
            type: 'done',
            messageId: savedMessage?.id ?? null,
          })
        );
      } catch (err) {
        if (!req.signal.aborted) {
          console.error('[POST /api/conversations/[id]/chat]', err);
          safeEnqueue(
            encodeSseEvent({
              type: 'error',
              error: toSafeClientError(err),
            })
          );
        }
      } finally {
        if (!closed) {
          closed = true;
          controller.close();
        }
      }
    },
  });

  return new Response(stream, {
    headers: {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
      'X-Accel-Buffering': 'no',
    },
  });
}
