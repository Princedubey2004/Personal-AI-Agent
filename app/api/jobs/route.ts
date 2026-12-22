import { NextResponse } from 'next/server';
import { auth } from '@/lib/auth';
import { getJobsByUser, createJob } from '@/services/jobService';
import { CreateJobSchema } from '@/utils/validators';
import { JobStatus } from '@prisma/client';

export async function GET(req: Request) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
  }

  const { searchParams } = new URL(req.url);
  const status = searchParams.get('status') as JobStatus | null;
  const archived = searchParams.get('archived') === 'true';
  const search = searchParams.get('search') || undefined;
  const page = parseInt(searchParams.get('page') ?? '1');
  const pageSize = parseInt(searchParams.get('pageSize') ?? '20');

  const result = await getJobsByUser(session.user.id, {
    status: status ?? undefined,
    archived,
    search,
    page,
    pageSize,
  });

  return NextResponse.json({
    success: true,
    data: {
      items: result.items,
      meta: { total: result.total, page: result.page, pageSize: result.pageSize, totalPages: Math.ceil(result.total / result.pageSize) },
    },
  });
}

export async function POST(req: Request) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
  }

  const body = await req.json();
  const parsed = CreateJobSchema.safeParse(body);

  if (!parsed.success) {
    return NextResponse.json(
      { success: false, error: 'Validation failed', details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  const { deadline, status, ...rest } = parsed.data;
  const job = await createJob(session.user.id, {
    ...rest,
    status: status as JobStatus,
    deadline: deadline || undefined,
  });

  return NextResponse.json({ success: true, data: job }, { status: 201 });
}
