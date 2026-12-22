import { NextResponse } from 'next/server';
import { auth } from '@/lib/auth';
import { getOrCreatePermanentConversation } from '@/services/conversationService';

// GET /api/assistant — Fetch or atomically create the user's single permanent conversation
export async function GET() {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const conversation = await getOrCreatePermanentConversation(session.user.id);
    return NextResponse.json({ success: true, data: conversation });
  } catch (err) {
    console.error('[GET /api/assistant]', err);
    return NextResponse.json({ success: false, error: 'Internal server error' }, { status: 500 });
  }
}
