import { NextResponse } from 'next/server';
import { auth } from '@/lib/auth';
import {
  getConversationById,
  updateConversation,
  deleteConversation,
} from '@/services/conversationService';
import { UpdateConversationSchema } from '@/utils/validators';

type Params = { params: Promise<{ id: string }> };

// GET /api/conversations/[id] — Get conversation with messages
export async function GET(_req: Request, { params }: Params) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
  }

  const { id } = await params;
  const conversation = await getConversationById(id, session.user.id);
  if (!conversation) {
    return NextResponse.json({ success: false, error: 'Conversation not found' }, { status: 404 });
  }

  return NextResponse.json({ success: true, data: conversation });
}

// PATCH /api/conversations/[id] — Rename, pin/unpin, or archive/unarchive conversation
export async function PATCH(req: Request, { params }: Params) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const { id } = await params;
    const body = await req.json();
    const parsed = UpdateConversationSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { success: false, error: 'Validation failed', details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const updated = await updateConversation(id, session.user.id, parsed.data);
    if (!updated) {
      return NextResponse.json({ success: false, error: 'Conversation not found' }, { status: 404 });
    }

    return NextResponse.json({ success: true, data: updated });
  } catch (err) {
    console.error('[PATCH /api/conversations/[id]]', err);
    return NextResponse.json({ success: false, error: 'Internal server error' }, { status: 500 });
  }
}

// DELETE /api/conversations/[id] — Delete conversation
export async function DELETE(_req: Request, { params }: Params) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
  }

  const { id } = await params;
  const deleted = await deleteConversation(id, session.user.id);
  if (!deleted) {
    return NextResponse.json({ success: false, error: 'Conversation not found' }, { status: 404 });
  }

  return NextResponse.json({ success: true, message: 'Conversation deleted' });
}
