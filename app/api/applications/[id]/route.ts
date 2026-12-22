import { NextResponse } from 'next/server';
import { auth } from '@/lib/auth';
import {
  getApplicationById,
  updateApplication,
  deleteApplication,
} from '@/services/applicationService';
import { UpdateApplicationSchema } from '@/utils/validators';
import { ApplicationStatus } from '@prisma/client';

type Params = { params: Promise<{ id: string }> };

export async function GET(_req: Request, { params }: Params) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
  }

  const { id } = await params;
  const app = await getApplicationById(id, session.user.id);
  if (!app) {
    return NextResponse.json({ success: false, error: 'Application not found' }, { status: 404 });
  }

  return NextResponse.json({ success: true, data: app });
}

export async function PATCH(req: Request, { params }: Params) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
  }

  const { id } = await params;
  const body = await req.json();
  const parsed = UpdateApplicationSchema.safeParse(body);

  if (!parsed.success) {
    return NextResponse.json(
      { success: false, error: 'Validation failed', details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  const { status, ...rest } = parsed.data;
  const updated = await updateApplication(id, session.user.id, {
    ...rest,
    ...(status && { status: status as ApplicationStatus }),
  });

  return NextResponse.json({ success: true, data: updated });
}

export async function DELETE(_req: Request, { params }: Params) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
  }

  const { id } = await params;
  await deleteApplication(id, session.user.id);
  return NextResponse.json({ success: true, message: 'Application deleted' });
}
