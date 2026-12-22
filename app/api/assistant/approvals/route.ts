import { NextResponse } from 'next/server';
import { auth } from '@/lib/auth';
import {
  getPendingApprovalsByUser,
  toSafeApprovalPayload,
} from '@/services/approvalService';

// GET /api/assistant/approvals — List pending approval requests for the authenticated user
export async function GET() {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json(
      { success: false, error: 'Unauthorized' },
      { status: 401 }
    );
  }

  try {
    const approvals = await getPendingApprovalsByUser(session.user.id);
    return NextResponse.json({
      success: true,
      data: approvals.map(toSafeApprovalPayload),
    });
  } catch (err) {
    console.error('[GET /api/assistant/approvals]', err);
    return NextResponse.json(
      { success: false, error: 'Internal server error' },
      { status: 500 }
    );
  }
}
