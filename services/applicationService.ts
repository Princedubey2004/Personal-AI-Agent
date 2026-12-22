import prisma from '@/lib/prisma';
import { ApplicationStatus } from '@prisma/client';
import { subDays } from 'date-fns';

export async function getApplicationsByUser(
  userId: string,
  options: {
    status?: ApplicationStatus;
    page?: number;
    pageSize?: number;
  } = {}
) {
  const { status, page = 1, pageSize = 20 } = options;

  const where = {
    userId,
    ...(status && { status }),
  };

  const [items, total] = await Promise.all([
    prisma.application.findMany({
      where,
      include: {
        job: { select: { id: true, companyName: true, role: true, status: true } },
        resume: { select: { id: true, title: true, category: true } },
      },
      orderBy: { createdAt: 'desc' },
      skip: (page - 1) * pageSize,
      take: pageSize,
    }),
    prisma.application.count({ where }),
  ]);

  return { items, total, page, pageSize };
}

export async function getApplicationById(id: string, userId: string) {
  return prisma.application.findFirst({
    where: { id, userId },
    include: {
      job: true,
      resume: { include: { versions: { orderBy: { versionNumber: 'desc' }, take: 1 } } },
    },
  });
}

export async function createApplication(
  userId: string,
  data: {
    jobId: string;
    resumeId?: string;
    status?: ApplicationStatus;
    appliedAt?: string;
    notes?: string;
    followUpDate?: string;
  }
) {
  return prisma.application.create({
    data: {
      userId,
      ...data,
      appliedAt: data.appliedAt ? new Date(data.appliedAt) : new Date(),
      followUpDate: data.followUpDate ? new Date(data.followUpDate) : undefined,
    },
    include: {
      job: { select: { companyName: true, role: true } },
      resume: { select: { title: true } },
    },
  });
}

export async function updateApplication(
  id: string,
  userId: string,
  data: Partial<{
    status: ApplicationStatus;
    notes: string;
    followUpDate: string;
    interviewDate: string;
    offerDetails: string;
  }>
) {
  const { followUpDate, interviewDate, ...rest } = data;
  return prisma.application.update({
    where: { id, userId },
    data: {
      ...rest,
      ...(followUpDate !== undefined && {
        followUpDate: followUpDate ? new Date(followUpDate) : null,
      }),
      ...(interviewDate !== undefined && {
        interviewDate: interviewDate ? new Date(interviewDate) : null,
      }),
    },
  });
}

export async function deleteApplication(id: string, userId: string) {
  return prisma.application.delete({ where: { id, userId } });
}

export async function getApplicationStats(userId: string) {
  const sevenDaysAgo = subDays(new Date(), 7);

  const [total, byStatus, recentCount] = await Promise.all([
    prisma.application.count({ where: { userId } }),
    prisma.application.groupBy({
      by: ['status'],
      where: { userId },
      _count: { status: true },
    }),
    prisma.application.count({
      where: { userId, createdAt: { gte: sevenDaysAgo } },
    }),
  ]);

  const statusMap = byStatus.reduce(
    (acc, item) => {
      acc[item.status] = item._count.status;
      return acc;
    },
    {} as Record<string, number>
  );

  return { total, byStatus: statusMap, recentCount };
}

export async function getRecentApplications(userId: string, limit = 5) {
  return prisma.application.findMany({
    where: { userId },
    include: {
      job: { select: { companyName: true, role: true } },
      resume: { select: { title: true } },
    },
    orderBy: { createdAt: 'desc' },
    take: limit,
  });
}
