import { NextResponse } from 'next/server';
import { auth } from '@/lib/auth';
import {
  getResumeById,
  updateResume,
  softDeleteResume,
} from '@/services/resumeService';
import { UpdateResumeSchema } from '@/utils/validators';
import { ResumeCategory } from '@prisma/client';

type Params = { params: Promise<{ id: string }> };

export async function GET(_req: Request, { params }: Params) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
  }

  const { id } = await params;
  const resume = await getResumeById(id, session.user.id);
  if (!resume) {
    return NextResponse.json({ success: false, error: 'Resume not found' }, { status: 404 });
  }

  return NextResponse.json({ success: true, data: resume });
}

export async function PATCH(req: Request, { params }: Params) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
  }

  const { id } = await params;
  const body = await req.json();
  const parsed = UpdateResumeSchema.safeParse(body);

  if (!parsed.success) {
    return NextResponse.json(
      { success: false, error: 'Validation failed', details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  const { category, ...rest } = parsed.data;
  const updated = await updateResume(id, session.user.id, {
    ...rest,
    ...(category && { category: category as ResumeCategory }),
  });

  return NextResponse.json({ success: true, data: updated });
}

export async function DELETE(_req: Request, { params }: Params) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
  }

  const { id } = await params;
  await softDeleteResume(id, session.user.id);
  return NextResponse.json({ success: true, message: 'Resume deleted' });
}
