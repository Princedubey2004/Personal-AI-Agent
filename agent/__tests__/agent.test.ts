import test from 'node:test';
import assert from 'node:assert/strict';
import { z } from 'zod';
import { ToolRegistry } from '@/tools/registry';
import { routeUserIntent } from '@/agent/router';
import { createExecutionPlan, MAX_PLAN_STEPS } from '@/agent/planner';
import { verifyStepExecution, verifyAgentRun } from '@/agent/verifier';
import { executeAgentPlan } from '@/agent/runner';
import {
  isValidRunTransition,
  sanitizeAgentText,
} from '@/services/agentRunService';
import { isValidStepTransition } from '@/services/agentStepService';
import type { PlanStep } from '@/agent/types';

function makeTestRegistry() {
  const registry = new ToolRegistry();

  registry.register({
    name: 'list_jobs',
    category: 'career',
    description: 'List tracked jobs for the user',
    riskLevel: 'READ',
    requiresApproval: false,
    inputSchema: z.object({
      status: z.enum(['ACTIVE', 'CLOSED', 'DRAFT']).optional(),
    }),
    execute: async () => ({
      ok: true,
      data: [],
      evidence: { recordCount: 0, summary: 'Listed 0 jobs' },
    }),
  });

  registry.register({
    name: 'create_job',
    category: 'career',
    description: 'Create a tracked job record',
    riskLevel: 'WRITE_LOCAL',
    requiresApproval: false,
    inputSchema: z.object({
      companyName: z.string().min(1),
      role: z.string().min(1),
    }),
    execute: async (input) => ({
      ok: true,
      data: input,
      evidence: { recordId: 'job_123', summary: 'Created job record' },
    }),
  });

  registry.register({
    name: 'send_email',
    category: 'comms',
    description: 'Send an external email',
    riskLevel: 'EXTERNAL_SENSITIVE',
    requiresApproval: true,
    inputSchema: z.object({
      to: z.string().email(),
      subject: z.string().min(1),
    }),
    execute: async () => ({
      ok: true,
      evidence: { summary: 'Email sent' },
    }),
  });

  return registry;
}

// ─── ToolRegistry & Validation Tests ─────────────────────────────────────────

test('ToolRegistry rejects EXTERNAL_SENSITIVE tools without requiresApproval', () => {
  const registry = new ToolRegistry();
  assert.throws(() => {
    registry.register({
      name: 'unsafe_external',
      category: 'comms',
      description: 'Unsafe tool',
      riskLevel: 'EXTERNAL_SENSITIVE',
      requiresApproval: false,
      inputSchema: z.object({}),
      execute: async () => ({ ok: true }),
    });
  }, /requiresApproval/);
});

test('ToolRegistry rejects unknown tools and invalid Zod arguments', () => {
  const registry = makeTestRegistry();

  const unknown = registry.validateCall('non_existent_tool', {});
  assert.equal(unknown.valid, false);

  const badArgs = registry.validateCall('create_job', { companyName: '' });
  assert.equal(badArgs.valid, false);

  const valid = registry.validateCall('create_job', {
    companyName: 'Stripe',
    role: 'Backend Engineer',
  });
  assert.equal(valid.valid, true);
});

test('ToolRegistry blocks execution without userId or when approval is required', async () => {
  const registry = makeTestRegistry();

  const noUser = await registry.execute('list_jobs', {}, {
    userId: '',
    conversationId: 'conv_1',
    runId: 'run_1',
  });
  assert.equal(noUser.ok, false);

  const needsApproval = await registry.execute(
    'send_email',
    { to: 'a@example.com', subject: 'Hi' },
    { userId: 'user_1', conversationId: 'conv_1', runId: 'run_1' }
  );
  assert.equal(needsApproval.ok, false);
  assert.match(needsApproval.error ?? '', /approval/i);
});

// ─── Router Tests ────────────────────────────────────────────────────────────

test('routeUserIntent defaults to SIMPLE_CHAT when no tools are registered', async () => {
  const res = await routeUserIntent('List my active jobs', { tools: [] });
  assert.equal(res.intent, 'SIMPLE_CHAT');
});

test('routeUserIntent classifies valid high-confidence ACTIONABLE_TASK', async () => {
  const registry = makeTestRegistry();
  const res = await routeUserIntent('Show my active jobs', {
    tools: registry.listSummaries(),
    completeJson: async () =>
      JSON.stringify({
        intent: 'ACTIONABLE_TASK',
        confidence: 0.92,
        reason: 'User wants to list tracked jobs',
      }),
  });
  assert.equal(res.intent, 'ACTIONABLE_TASK');
  assert.equal(res.confidence, 0.92);
});

test('routeUserIntent falls back to SIMPLE_CHAT on low confidence or invalid JSON', async () => {
  const registry = makeTestRegistry();

  const lowConf = await routeUserIntent('Maybe check jobs', {
    tools: registry.listSummaries(),
    completeJson: async () =>
      JSON.stringify({
        intent: 'ACTIONABLE_TASK',
        confidence: 0.35,
        reason: 'Uncertain',
      }),
  });
  assert.equal(lowConf.intent, 'SIMPLE_CHAT');

  const badJson = await routeUserIntent('Hello', {
    tools: registry.listSummaries(),
    completeJson: async () => 'not-json',
  });
  assert.equal(badJson.intent, 'SIMPLE_CHAT');
});

// ─── Planner Tests ───────────────────────────────────────────────────────────

test('createExecutionPlan rejects unknown tools and invalid arguments', async () => {
  const registry = makeTestRegistry();

  const hallucinatedTool = await createExecutionPlan('Browse LinkedIn', registry, {
    completeJson: async () =>
      JSON.stringify({
        achievable: true,
        reason: 'Will browse LinkedIn',
        steps: [{ title: 'Browse', toolName: 'browse_web', args: {} }],
      }),
  });
  assert.equal(hallucinatedTool.achievable, false);
  assert.equal(hallucinatedTool.steps.length, 0);
  assert.match(hallucinatedTool.reason, /Unknown tool/);

  const invalidArgs = await createExecutionPlan('Add Stripe job', registry, {
    completeJson: async () =>
      JSON.stringify({
        achievable: true,
        reason: 'Create job',
        steps: [{ title: 'Create', toolName: 'create_job', args: { companyName: '' } }],
      }),
  });
  assert.equal(invalidArgs.achievable, false);
  assert.equal(invalidArgs.steps.length, 0);
  assert.match(invalidArgs.reason, /Invalid arguments/);
});

test('createExecutionPlan enforces MAX_PLAN_STEPS (5)', async () => {
  const registry = makeTestRegistry();
  const sixSteps = Array.from({ length: MAX_PLAN_STEPS + 1 }, (_, i) => ({
    title: `Step ${i + 1}`,
    toolName: 'list_jobs',
    args: {},
  }));

  const res = await createExecutionPlan('Run too many steps', registry, {
    completeJson: async () =>
      JSON.stringify({
        achievable: true,
        reason: '6 steps',
        steps: sixSteps,
      }),
  });
  assert.equal(res.achievable, false);
  assert.equal(res.steps.length, 0);
});

test('createExecutionPlan accepts valid bounded plan and flags approval steps', async () => {
  const registry = makeTestRegistry();

  const res = await createExecutionPlan('Add Stripe job and email recruiter', registry, {
    completeJson: async () =>
      JSON.stringify({
        achievable: true,
        reason: 'Create job then send email',
        steps: [
          {
            title: 'Create job',
            toolName: 'create_job',
            args: { companyName: 'Stripe', role: 'Backend Engineer' },
          },
          {
            title: 'Send email',
            toolName: 'send_email',
            args: { to: 'hr@stripe.com', subject: 'Application' },
          },
        ],
      }),
  });

  assert.equal(res.achievable, true);
  assert.equal(res.steps.length, 2);
  assert.equal(res.steps[0].status, 'PENDING');
  assert.equal(res.steps[1].status, 'WAITING_APPROVAL');
});

// ─── Verifier Tests ──────────────────────────────────────────────────────────

test('verifyStepExecution never marks unexecuted or evidence-free steps as VERIFIED', () => {
  const step: PlanStep = {
    stepIndex: 0,
    title: 'Create job',
    toolName: 'create_job',
    args: { companyName: 'Stripe', role: 'Backend' },
    status: 'COMPLETED',
  };

  const noResult = verifyStepExecution(step, undefined);
  assert.equal(noResult.status, 'UNVERIFIED');
  assert.equal(noResult.verified, false);

  const noEvidence = verifyStepExecution(step, { ok: true });
  assert.equal(noEvidence.status, 'UNVERIFIED');
  assert.equal(noEvidence.verified, false);

  const withEvidence = verifyStepExecution(step, {
    ok: true,
    evidence: { recordId: 'job_123', summary: 'Created job' },
  });
  assert.equal(withEvidence.status, 'VERIFIED');
  assert.equal(withEvidence.verified, true);
});

test('verifyAgentRun summarizes verified and failed steps accurately', () => {
  const steps: PlanStep[] = [
    { stepIndex: 0, title: 'S1', toolName: 'list_jobs', args: {}, status: 'COMPLETED' },
    { stepIndex: 1, title: 'S2', toolName: 'create_job', args: {}, status: 'FAILED' },
  ];

  const summary = verifyAgentRun(steps, {
    0: { ok: true, evidence: { recordCount: 2 } },
    1: { ok: false, error: 'DB error' },
  });

  assert.equal(summary.allVerified, false);
  assert.equal(summary.verifiedCount, 1);
  assert.equal(summary.failedCount, 1);
  assert.equal(summary.unverifiedCount, 0);
});

// ─── Runner Tests ────────────────────────────────────────────────────────────

test('executeAgentPlan rejects unknown tools, invalid arguments, and >5 steps', async () => {
  const registry = makeTestRegistry();
  const ctx = { userId: 'user_1', conversationId: 'conv_1', runId: 'run_1' };

  const unknownRes = await executeAgentPlan(
    [{ stepIndex: 0, title: 'Unknown', toolName: 'fake_tool', args: {}, status: 'PENDING' }],
    ctx,
    { registry }
  );
  assert.equal(unknownRes.status, 'FAILED');
  assert.equal(unknownRes.steps[0].status, 'FAILED');
  assert.match(unknownRes.error ?? '', /Unknown tool/);

  const badArgsRes = await executeAgentPlan(
    [{ stepIndex: 0, title: 'Bad args', toolName: 'create_job', args: { companyName: '' }, status: 'PENDING' }],
    ctx,
    { registry }
  );
  assert.equal(badArgsRes.status, 'FAILED');
  assert.match(badArgsRes.error ?? '', /Invalid arguments/);

  const sixSteps: PlanStep[] = Array.from({ length: MAX_PLAN_STEPS + 1 }, (_, i) => ({
    stepIndex: i,
    title: `Step ${i + 1}`,
    toolName: 'list_jobs',
    args: {},
    status: 'PENDING',
  }));
  const tooManyRes = await executeAgentPlan(sixSteps, ctx, { registry });
  assert.equal(tooManyRes.status, 'FAILED');
  assert.match(tooManyRes.error ?? '', /maximum allowed limit/i);
});

test('executeAgentPlan enforces approval gate for EXTERNAL_SENSITIVE tools', async () => {
  const registry = makeTestRegistry();
  const ctx = { userId: 'user_1', conversationId: 'conv_1', runId: 'run_2' };
  const steps: PlanStep[] = [
    { stepIndex: 0, title: 'List jobs', toolName: 'list_jobs', args: {}, status: 'PENDING' },
    {
      stepIndex: 1,
      title: 'Send email',
      toolName: 'send_email',
      args: { to: 'hr@example.com', subject: 'Hello' },
      status: 'PENDING',
    },
  ];

  // Without approval: step 0 executes, step 1 pauses at WAITING_APPROVAL
  const paused = await executeAgentPlan(steps, ctx, { registry });
  assert.equal(paused.status, 'WAITING_APPROVAL');
  assert.equal(paused.steps[0].status, 'COMPLETED');
  assert.equal(paused.steps[1].status, 'WAITING_APPROVAL');
  assert.equal(paused.pendingApprovalStep?.toolName, 'send_email');

  // With explicit approval on step 1: completes and verifies
  const approved = await executeAgentPlan(steps, ctx, {
    registry,
    approvedStepIndexes: [1],
  });
  assert.equal(approved.status, 'COMPLETED');
  assert.equal(approved.verification.allVerified, true);
  assert.equal(approved.toolOutputs.length, 2);
});

test('executeAgentPlan handles AbortSignal cancellation safely', async () => {
  const registry = makeTestRegistry();
  const controller = new AbortController();
  controller.abort();

  const res = await executeAgentPlan(
    [{ stepIndex: 0, title: 'List jobs', toolName: 'list_jobs', args: {}, status: 'PENDING' }],
    {
      userId: 'user_1',
      conversationId: 'conv_1',
      runId: 'run_3',
      signal: controller.signal,
    },
    { registry }
  );

  assert.equal(res.status, 'CANCELLED');
  assert.equal(res.steps[0].status, 'SKIPPED');
  assert.equal(res.verification.allVerified, false);
});

test('executeAgentPlan stops safely when a tool fails and skips remaining steps', async () => {
  const registry = makeTestRegistry();
  registry.register({
    name: 'failing_tool',
    category: 'career',
    description: 'Always fails',
    riskLevel: 'READ',
    requiresApproval: false,
    inputSchema: z.object({}).strict(),
    execute: async () => ({ ok: false, error: 'Simulated failure' }),
  });

  const res = await executeAgentPlan(
    [
      { stepIndex: 0, title: 'Fail', toolName: 'failing_tool', args: {}, status: 'PENDING' },
      { stepIndex: 1, title: 'Next', toolName: 'list_jobs', args: {}, status: 'PENDING' },
    ],
    { userId: 'user_1', conversationId: 'conv_1', runId: 'run_4' },
    { registry }
  );

  assert.equal(res.status, 'FAILED');
  assert.equal(res.steps[0].status, 'FAILED');
  assert.equal(res.steps[1].status, 'SKIPPED');
  assert.equal(res.toolOutputs.length, 0);
  assert.equal(res.verification.failedCount, 1);
  assert.equal(res.verification.unverifiedCount, 1);
});

// ─── Persistence Helper & Sanitization Tests ─────────────────────────────────

test('sanitizeAgentText strips DB URLs, tokens, API keys, and stack traces', () => {
  const dirty =
    'Failed connecting to postgresql://user:pass@localhost:5432/db with Bearer secret.jwt.token and sk-1234567890abcdef\n    at Object.run (/app/secret.ts:10:5)';
  const cleaned = sanitizeAgentText(dirty);
  assert.ok(cleaned);
  assert.equal(cleaned.includes('pass@localhost'), false);
  assert.equal(cleaned.includes('secret.jwt.token'), false);
  assert.equal(cleaned.includes('sk-1234567890abcdef'), false);
  assert.equal(cleaned.includes('at Object.run'), false);
  assert.ok(cleaned.includes('[REDACTED_DB_URL]'));
  assert.ok(cleaned.includes('[REDACTED]'));
  assert.ok(cleaned.includes('[REDACTED_KEY]'));
});

test('run and step status transition guards block invalid transitions', () => {
  assert.equal(isValidRunTransition('PLANNING', 'EXECUTING'), true);
  assert.equal(isValidRunTransition('COMPLETED', 'EXECUTING'), false);
  assert.equal(isValidRunTransition('FAILED', 'COMPLETED'), false);
  assert.equal(isValidStepTransition('PENDING', 'RUNNING'), true);
  assert.equal(isValidStepTransition('COMPLETED', 'FAILED'), false);
});
