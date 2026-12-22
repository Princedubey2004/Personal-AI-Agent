import { NextResponse } from 'next/server';
import { auth } from '@/lib/auth';
import prisma from '@/lib/prisma';
import { getJobStats } from '@/services/jobService';
import { getApplicationStats } from '@/services/applicationService';

export async function GET() {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
  }

  const userId = session.user.id;

  const [resumeStats, jobStats, applicationStats] = await Promise.all([
    // Resume stats
    (async () => {
      const [total, totalVersions, byCategory] = await Promise.all([
        prisma.resume.count({ where: { userId, isDeleted: false } }),
        prisma.resumeVersion.count({
          where: { resume: { userId, isDeleted: false } },
        }),
        prisma.resume.groupBy({
          by: ['category'],
          where: { userId, isDeleted: false },
          _count: { category: true },
        }),
      ]);

      const categoryMap = byCategory.reduce(
        (acc, item) => {
          acc[item.category] = item._count.category;
          return acc;
        },
        {} as Record<string, number>
      );

      return { total, totalVersions, byCategory: categoryMap };
    })(),

    getJobStats(userId),
    getApplicationStats(userId),
  ]);

  return NextResponse.json({
    success: true,
    data: {
      resumes: resumeStats,
      jobs: jobStats,
      applications: applicationStats,
    },
  });
}
