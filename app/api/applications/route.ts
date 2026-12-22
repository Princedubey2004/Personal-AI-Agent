import { NextResponse } from 'next/server';
import { auth } from '@/lib/auth';
import { getApplicationsByUser, createApplication } from '@/services/applicationService';
import { CreateApplicationSchema } from '@/utils/validators';
import { ApplicationStatus } from '@prisma/client';

export async function GET(req: Request) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
  }

  const { searchParams } = new URL(req.url);
  const status = searchParams.get('status') as ApplicationStatus | null;
  const page = parseInt(searchParams.get('page') ?? '1');
  const pageSize = parseInt(searchParams.get('pageSize') ?? '20');

  const result = await getApplicationsByUser(session.user.id, {
    status: status ?? undefined,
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
  const parsed = CreateApplicationSchema.safeParse(body);

  if (!parsed.success) {
    return NextResponse.json(
      { success: false, error: 'Validation failed', details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  const { status, ...rest } = parsed.data;
  const application = await createApplication(session.user.id, {
    ...rest,
    status: status as ApplicationStatus,
  });

  return NextResponse.json({ success: true, data: application }, { status: 201 });
}
