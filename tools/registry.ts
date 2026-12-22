import { z } from 'zod';

export type ToolRiskLevel = 'READ' | 'WRITE_LOCAL' | 'EXTERNAL_SENSITIVE';

export interface ToolContext {
  userId: string;
  conversationId: string;
  runId: string;
  signal?: AbortSignal;
}

export interface ToolExecutionResult<TOutput = unknown> {
  ok: boolean;
  data?: TOutput;
  error?: string;
  evidence?: {
    recordId?: string;
    recordCount?: number;
    filePath?: string;
    exitCode?: number;
    httpStatus?: number;
    summary?: string;
  };
}

export interface AgentTool<
  TInput extends z.ZodTypeAny = z.ZodTypeAny,
  TOutput = unknown,
> {
  name: string;
  category: 'career' | 'files' | 'code' | 'web' | 'comms' | 'workspace';
  description: string;
  parameterHint?: string;
  riskLevel: ToolRiskLevel;
  requiresApproval: boolean;
  inputSchema: TInput;
  execute: (
    input: z.infer<TInput>,
    ctx: ToolContext
  ) => Promise<ToolExecutionResult<TOutput>>;
}

export interface ToolSummary {
  name: string;
  category: AgentTool['category'];
  description: string;
  parameterHint?: string;
  riskLevel: ToolRiskLevel;
  requiresApproval: boolean;
}

export type ToolValidationResult =
  | { valid: true; tool: AgentTool; parsedInput: Record<string, unknown> }
  | { valid: false; error: string };

/**
 * Central typed registry for autonomous agent tools.
 * Enforces unique names, Zod input validation, user-scoped context,
 * and mandatory approval flags for EXTERNAL_SENSITIVE tools.
 */
export class ToolRegistry {
  private readonly tools = new Map<string, AgentTool>();

  register<TInput extends z.ZodTypeAny, TOutput>(
    tool: AgentTool<TInput, TOutput>
  ): void {
    if (!tool.name.trim()) {
      throw new Error('Tool name cannot be empty');
    }
    if (this.tools.has(tool.name)) {
      throw new Error(`Tool "${tool.name}" is already registered`);
    }
    if (tool.riskLevel === 'EXTERNAL_SENSITIVE' && !tool.requiresApproval) {
      throw new Error(
        `Tool "${tool.name}" is EXTERNAL_SENSITIVE and must set requiresApproval = true`
      );
    }
    this.tools.set(tool.name, tool as unknown as AgentTool);
  }

  has(name: string): boolean {
    return this.tools.has(name);
  }

  get(name: string): AgentTool | undefined {
    return this.tools.get(name);
  }

  listSummaries(): ToolSummary[] {
    return Array.from(this.tools.values()).map((t) => ({
      name: t.name,
      category: t.category,
      description: t.description,
      parameterHint: t.parameterHint,
      riskLevel: t.riskLevel,
      requiresApproval: t.requiresApproval,
    }));
  }

  /**
   * Validate that a tool exists and that the provided arguments match its Zod schema.
   * Rejects unknown tools and invalid arguments without executing anything.
   */
  validateCall(toolName: string, rawArgs: unknown): ToolValidationResult {
    const tool = this.tools.get(toolName);
    if (!tool) {
      return { valid: false, error: `Unknown tool: "${toolName}"` };
    }

    const parsed = tool.inputSchema.safeParse(rawArgs ?? {});
    if (!parsed.success) {
      return {
        valid: false,
        error: `Invalid arguments for "${toolName}": ${parsed.error.issues
          .map((i) => `${i.path.join('.') || 'root'}: ${i.message}`)
          .join('; ')}`,
      };
    }

    return {
      valid: true,
      tool,
      parsedInput: parsed.data as Record<string, unknown>,
    };
  }

  /**
   * Validate tool name, user-scoped context, and arguments before invoking execute().
   */
  async execute(
    toolName: string,
    rawArgs: unknown,
    ctx: ToolContext
  ): Promise<ToolExecutionResult> {
    if (!ctx.userId || !ctx.conversationId || !ctx.runId) {
      return {
        ok: false,
        error: 'Invalid ToolContext: userId, conversationId, and runId are required',
      };
    }

    const validation = this.validateCall(toolName, rawArgs);
    if (!validation.valid) {
      return { ok: false, error: validation.error };
    }

    if (validation.tool.requiresApproval) {
      return {
        ok: false,
        error: `Tool "${toolName}" requires explicit user approval before execution`,
      };
    }

    return validation.tool.execute(validation.parsedInput, ctx);
  }
}

export const defaultToolRegistry = new ToolRegistry();
