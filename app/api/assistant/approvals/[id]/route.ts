import { NextResponse } from 'next/server';
import { auth } from '@/lib/auth';
import {
  getApprovalRequestById,
  toSafeApprovalPayload,
} from '@/services/approvalService';
import { processApprovalDecisionAndResume } from '@/services/agentResumeService';
import { ApprovalDecisionSchema } from '@/utils/validators';

type Params = { params: Promise<{ id: string }> };

// GET /api/assistant/approvals/[id] — Fetch one approval request owned by the user
export async function GET(_req: Request, { params }: Params) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json(
      { success: false, error: 'Unauthorized' },
      { status: 401 }
    );
  }

  try {
    const { id } = await params;
    const approval = await getApprovalRequestById(id, session.user.id);
    if (!approval) {
      return NextResponse.json(
        { success: false, error: 'Approval request not found' },
        { status: 404 }
      );
    }

    return NextResponse.json({
      success: true,
      data: toSafeApprovalPayload(approval),
    });
  } catch (err) {
    console.error('[GET /api/assistant/approvals/[id]]', err);
    return NextResponse.json(
      { success: false, error: 'Internal server error' },
      { status: 500 }
    );
  }
}

// POST /api/assistant/approvals/[id] — Decide (APPROVE or REJECT) a pending approval request
export async function POST(req: Request, { params }: Params) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json(
      { success: false, error: 'Unauthorized' },
      { status: 401 }
    );
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json(
      { success: false, error: 'Invalid JSON body' },
      { status: 400 }
    );
  }

  const parsed = ApprovalDecisionSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        success: false,
        error: 'Validation failed',
        details: parsed.error.flatten(),
      },
      { status: 400 }
    );
  }

  const { id } = await params;

  try {
    const outcome = await processApprovalDecisionAndResume(
      id,
      session.user.id,
      parsed.data.decision
    );

    if (outcome.kind === 'NOT_FOUND') {
      return NextResponse.json(
        { success: false, error: 'Approval request not found' },
        { status: 404 }
      );
    }

    if (outcome.kind === 'EXPIRED') {
      return NextResponse.json(
        { success: false, error: 'Approval request has expired' },
        { status: 410 }
      );
    }

    if (outcome.kind === 'CONFLICT') {
      return NextResponse.json(
        { success: false, error: outcome.message },
        { status: 409 }
      );
    }

    if (outcome.kind === 'REJECTED') {
      return NextResponse.json({
        success: true,
        data: outcome.approval,
        runStatus: outcome.runStatus,
      });
    }

    return NextResponse.json({
      success: true,
      data: outcome.approval,
      runStatus: outcome.runStatus,
      executedSteps: outcome.executedSteps,
      ...(outcome.error ? { error: outcome.error } : {}),
    });
  } catch (err) {
    console.error('[POST /api/assistant/approvals/[id]]', err);
    return NextResponse.json(
      { success: false, error: 'Internal server error' },
      { status: 500 }
    );
  }
}
