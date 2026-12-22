import { NextResponse } from 'next/server';
import { auth } from '@/lib/auth';
import {
  getConversationsByUser,
  getOrCreatePermanentConversation,
} from '@/services/conversationService';

// GET /api/conversations — List conversations for the authenticated user
export async function GET(req: Request) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
  }

  const { searchParams } = new URL(req.url);
  const archived = searchParams.get('archived') === 'true';
  const search = searchParams.get('search')?.trim() || undefined;

  const conversations = await getConversationsByUser(session.user.id, {
    archived,
    search,
  });

  return NextResponse.json({ success: true, data: conversations });
}

// POST /api/conversations — Return the user's single permanent conversation
export async function POST() {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const conversation = await getOrCreatePermanentConversation(session.user.id);
    return NextResponse.json({ success: true, data: conversation }, { status: 200 });
  } catch (err) {
    console.error('[POST /api/conversations]', err);
    return NextResponse.json({ success: false, error: 'Internal server error' }, { status: 500 });
  }
}
