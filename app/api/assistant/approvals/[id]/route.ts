import { NextResponse } from 'next/server';
import { auth } from '@/lib/auth';
import {
  getApprovalRequestById,
  toSafeApprovalPayload,
  updateApprovalStatus,
} from '@/services/approvalService';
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
  const decision = parsed.data.decision === 'APPROVE' ? 'APPROVED' : 'REJECTED';

  try {
    const updated = await updateApprovalStatus(id, session.user.id, decision);
    if (!updated) {
      return NextResponse.json(
        { success: false, error: 'Approval request not found' },
        { status: 404 }
      );
    }

    return NextResponse.json({
      success: true,
      data: toSafeApprovalPayload(updated),
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : '';
    if (msg.includes('expired')) {
      return NextResponse.json(
        { success: false, error: 'Approval request has expired' },
        { status: 410 }
      );
    }
    if (msg.includes('cannot transition')) {
      return NextResponse.json(
        { success: false, error: 'Approval request has already been decided' },
        { status: 409 }
      );
    }

    console.error('[POST /api/assistant/approvals/[id]]', err);
    return NextResponse.json(
      { success: false, error: 'Internal server error' },
      { status: 500 }
    );
  }
}
