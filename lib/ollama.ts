export interface OllamaChatMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

export interface OllamaStreamChunk {
  model: string;
  created_at: string;
  message?: {
    role: string;
    content: string;
  };
  done: boolean;
  done_reason?: string;
  total_duration?: number;
  prompt_eval_count?: number;
  eval_count?: number;
}

export interface OllamaStreamResult {
  content: string;
  model: string;
  promptEvalCount?: number;
  evalCount?: number;
  totalDurationMs?: number;
}

export interface OllamaChatOptions {
  model?: string;
  numCtx?: number;
  temperature?: number;
  format?: 'json';
  signal?: AbortSignal;
  timeoutMs?: number;
  onToken?: (delta: string) => void | Promise<void>;
}

const DEFAULT_OLLAMA_BASE_URL = 'http://localhost:11434';
const DEFAULT_OLLAMA_MODEL = 'qwen2.5:3b';
const DEFAULT_NUM_CTX = 2048;
const DEFAULT_KEEP_ALIVE = '30m';
const DEFAULT_TIMEOUT_MS = 120_000;

function getOllamaConfig() {
  return {
    baseUrl: (process.env.OLLAMA_BASE_URL || DEFAULT_OLLAMA_BASE_URL).replace(/\/+$/, ''),
    model: process.env.OLLAMA_MODEL || DEFAULT_OLLAMA_MODEL,
    keepAlive: process.env.OLLAMA_KEEP_ALIVE || DEFAULT_KEEP_ALIVE,
  };
}

/**
 * Check whether the local Ollama server is reachable.
 */
export async function checkOllamaHealth(timeoutMs = 3000): Promise<boolean> {
  const { baseUrl } = getOllamaConfig();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const res = await fetch(`${baseUrl}/api/tags`, {
      method: 'GET',
      signal: controller.signal,
      cache: 'no-store',
    });
    return res.ok;
  } catch {
    return false;
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Stream a chat completion from the local Ollama /api/chat endpoint.
 * Enforces a bounded context window (4096 tokens by default) and handles
 * connection errors, timeouts, and client request cancellation.
 */
export async function streamOllamaChat(
  messages: OllamaChatMessage[],
  options: OllamaChatOptions = {}
): Promise<OllamaStreamResult> {
  const { baseUrl, model: defaultModel, keepAlive } = getOllamaConfig();
  const model = options.model || defaultModel;
  const numCtx = options.numCtx ?? DEFAULT_NUM_CTX;
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(new Error('Ollama request timed out')), timeoutMs);

  const onExternalAbort = () => {
    controller.abort(options.signal?.reason ?? new Error('Request cancelled'));
  };
  if (options.signal) {
    if (options.signal.aborted) {
      clearTimeout(timer);
      throw new Error('Request cancelled');
    }
    options.signal.addEventListener('abort', onExternalAbort, { once: true });
  }

  try {
    let response: Response;
    try {
      response = await fetch(`${baseUrl}/api/chat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model,
          messages,
          stream: true,
          keep_alive: keepAlive,
          ...(options.format ? { format: options.format } : {}),
          options: {
            num_ctx: numCtx,
            num_predict: 512,
            temperature: options.temperature ?? 0.4,
          },
        }),
        signal: controller.signal,
        cache: 'no-store',
      });
    } catch (err) {
      if (controller.signal.aborted) {
        throw err instanceof Error ? err : new Error('Ollama request aborted');
      }
      throw new Error(
        `Unable to connect to local Ollama at ${baseUrl}. Ensure Ollama is running.`
      );
    }

    if (!response.ok) {
      const errorText = await response.text().catch(() => '');
      throw new Error(
        `Ollama error (${response.status}): ${errorText || response.statusText}`
      );
    }

    if (!response.body) {
      throw new Error('Ollama returned an empty response stream');
    }

    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';
    let fullContent = '';
    let finalChunk: OllamaStreamChunk | null = null;

    while (true) {
      const { value, done } = await reader.read();
      if (done) break;

      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split('\n');
      buffer = lines.pop() ?? '';

      for (const rawLine of lines) {
        const line = rawLine.trim();
        if (!line) continue;

        const chunk = JSON.parse(line) as OllamaStreamChunk;
        const delta = chunk.message?.content ?? '';
        if (delta) {
          fullContent += delta;
          if (options.onToken) {
            await options.onToken(delta);
          }
        }
        if (chunk.done) {
          finalChunk = chunk;
        }
      }
    }

    if (buffer.trim()) {
      const chunk = JSON.parse(buffer.trim()) as OllamaStreamChunk;
      const delta = chunk.message?.content ?? '';
      if (delta) {
        fullContent += delta;
        if (options.onToken) {
          await options.onToken(delta);
        }
      }
      if (chunk.done) {
        finalChunk = chunk;
      }
    }

    return {
      content: fullContent,
      model: finalChunk?.model || model,
      promptEvalCount: finalChunk?.prompt_eval_count,
      evalCount: finalChunk?.eval_count,
      totalDurationMs: finalChunk?.total_duration
        ? Math.round(finalChunk.total_duration / 1_000_000)
        : undefined,
    };
  } finally {
    clearTimeout(timer);
    options.signal?.removeEventListener('abort', onExternalAbort);
  }
}
