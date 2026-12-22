import prisma from '@/lib/prisma';
import { JobStatus } from '@prisma/client';

export async function getJobsByUser(
  userId: string,
  options: {
    status?: JobStatus;
    archived?: boolean;
    search?: string;
    page?: number;
    pageSize?: number;
  } = {}
) {
  const { status, archived = false, search, page = 1, pageSize = 20 } = options;

  const where = {
    userId,
    isArchived: archived,
    ...(status && { status }),
    ...(search && {
      OR: [
        { companyName: { contains: search, mode: 'insensitive' as const } },
        { role: { contains: search, mode: 'insensitive' as const } },
      ],
    }),
  };

  const [items, total] = await Promise.all([
    prisma.job.findMany({
      where,
      include: { _count: { select: { applications: true } } },
      orderBy: { createdAt: 'desc' },
      skip: (page - 1) * pageSize,
      take: pageSize,
    }),
    prisma.job.count({ where }),
  ]);

  return { items, total, page, pageSize };
}

export async function getJobById(id: string, userId: string) {
  return prisma.job.findFirst({
    where: { id, userId },
    include: {
      applications: {
        include: { resume: { select: { id: true, title: true, category: true } } },
        orderBy: { createdAt: 'desc' },
      },
      _count: { select: { applications: true } },
    },
  });
}

export async function createJob(
  userId: string,
  data: {
    companyName: string;
    role: string;
    jobUrl?: string;
    description?: string;
    source?: string;
    status?: JobStatus;
    deadline?: string;
    location?: string;
    salaryRange?: string;
  }
) {
  return prisma.job.create({
    data: { userId, ...data },
  });
}

export async function updateJob(
  id: string,
  userId: string,
  data: Partial<{
    companyName: string;
    role: string;
    jobUrl: string;
    description: string;
    source: string;
    status: JobStatus;
    isArchived: boolean;
    deadline: string;
    location: string;
    salaryRange: string;
  }>
) {
  return prisma.job.update({
    where: { id, userId },
    data,
  });
}

export async function deleteJob(id: string, userId: string) {
  // Archive instead of hard delete to preserve application history
  return prisma.job.update({
    where: { id, userId },
    data: { isArchived: true, status: 'CLOSED' },
  });
}

export async function getJobStats(userId: string) {
  const [total, active, archived, closed, draft] = await Promise.all([
    prisma.job.count({ where: { userId } }),
    prisma.job.count({ where: { userId, status: 'ACTIVE', isArchived: false } }),
    prisma.job.count({ where: { userId, isArchived: true } }),
    prisma.job.count({ where: { userId, status: 'CLOSED' } }),
    prisma.job.count({ where: { userId, status: 'DRAFT' } }),
  ]);
  return { total, active, archived, closed, draft };
}
