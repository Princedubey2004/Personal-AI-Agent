import { NextResponse } from 'next/server';
import { auth } from '@/lib/auth';
import { getJobById, updateJob, deleteJob } from '@/services/jobService';
import { UpdateJobSchema } from '@/utils/validators';
import { JobStatus } from '@prisma/client';

type Params = { params: Promise<{ id: string }> };

export async function GET(_req: Request, { params }: Params) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
  }

  const { id } = await params;
  const job = await getJobById(id, session.user.id);
  if (!job) {
    return NextResponse.json({ success: false, error: 'Job not found' }, { status: 404 });
  }

  return NextResponse.json({ success: true, data: job });
}

export async function PATCH(req: Request, { params }: Params) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
  }

  const { id } = await params;
  const body = await req.json();
  const parsed = UpdateJobSchema.safeParse(body);

  if (!parsed.success) {
    return NextResponse.json(
      { success: false, error: 'Validation failed', details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  const { status, deadline, ...rest } = parsed.data;
  const updated = await updateJob(id, session.user.id, {
    ...rest,
    ...(status && { status: status as JobStatus }),
    ...(deadline !== undefined && { deadline: deadline || undefined }),
  });

  return NextResponse.json({ success: true, data: updated });
}

export async function DELETE(_req: Request, { params }: Params) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
  }

  const { id } = await params;
  await deleteJob(id, session.user.id);
  return NextResponse.json({ success: true, message: 'Job archived' });
}
