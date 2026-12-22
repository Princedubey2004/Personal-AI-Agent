import { NextResponse } from 'next/server';
import { auth } from '@/lib/auth';
import {
  getMessagesByConversation,
  createMessage,
} from '@/services/conversationService';
import { CreateMessageSchema } from '@/utils/validators';
import { MessageRole } from '@prisma/client';

type Params = { params: Promise<{ id: string }> };

// GET /api/conversations/[id]/messages — Fetch ordered messages for a conversation
export async function GET(_req: Request, { params }: Params) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
  }

  const { id } = await params;
  const messages = await getMessagesByConversation(id, session.user.id);
  if (!messages) {
    return NextResponse.json({ success: false, error: 'Conversation not found' }, { status: 404 });
  }

  return NextResponse.json({ success: true, data: messages });
}

// POST /api/conversations/[id]/messages — Save a message to a conversation
export async function POST(req: Request, { params }: Params) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const { id } = await params;
    const body = await req.json();
    const parsed = CreateMessageSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { success: false, error: 'Validation failed', details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const message = await createMessage(id, session.user.id, {
      role: parsed.data.role as MessageRole,
      content: parsed.data.content,
      toolCalls: parsed.data.toolCalls,
      metadata: parsed.data.metadata,
    });

    if (!message) {
      return NextResponse.json({ success: false, error: 'Conversation not found' }, { status: 404 });
    }

    return NextResponse.json({ success: true, data: message }, { status: 201 });
  } catch (err) {
    console.error('[POST /api/conversations/[id]/messages]', err);
    return NextResponse.json({ success: false, error: 'Internal server error' }, { status: 500 });
  }
}
