import prisma from '@/lib/prisma';
import { ResumeCategory } from '@prisma/client';

export async function getResumesByUser(userId: string) {
  return prisma.resume.findMany({
    where: { userId, isDeleted: false },
    include: {
      _count: { select: { versions: true, applications: true } },
      versions: {
        orderBy: { versionNumber: 'desc' },
        take: 1,
      },
    },
    orderBy: { updatedAt: 'desc' },
  });
}

export async function getResumeById(id: string, userId: string) {
  return prisma.resume.findFirst({
    where: { id, userId, isDeleted: false },
    include: {
      versions: { orderBy: { versionNumber: 'desc' } },
      _count: { select: { versions: true, applications: true } },
    },
  });
}

export async function createResume(data: {
  userId: string;
  title: string;
  category: ResumeCategory;
  description?: string;
  pdfFilePath: string;
  sourceFilePath?: string;
  fileName: string;
  fileSize?: number;
  mimeType?: string;
  label?: string;
}) {
  const { pdfFilePath, sourceFilePath, fileName, fileSize, mimeType, label, ...resumeData } = data;

  return prisma.resume.create({
    data: {
      ...resumeData,
      versions: {
        create: {
          versionNumber: 1,
          label: label ?? 'v1 — Original',
          pdfFilePath,
          sourceFilePath,
          fileName,
          fileSize,
          mimeType,
          isOriginal: true,
        },
      },
    },
    include: {
      versions: true,
    },
  });
}

export async function updateResume(
  id: string,
  userId: string,
  data: Partial<{
    title: string;
    category: ResumeCategory;
    description: string;
    isDefault: boolean;
  }>
) {
  // If setting as default, unset others first
  if (data.isDefault) {
    await prisma.resume.updateMany({
      where: { userId, isDeleted: false },
      data: { isDefault: false },
    });
  }

  return prisma.resume.update({
    where: { id },
    data,
    include: { versions: { orderBy: { versionNumber: 'desc' } } },
  });
}

export async function softDeleteResume(id: string, userId: string) {
  return prisma.resume.update({
    where: { id, userId },
    data: { isDeleted: true },
  });
}

// ─── Versions ─────────────────────────────────────────────────────────────────

export async function getVersionsByResume(resumeId: string, userId: string) {
  // Ensure resume belongs to user
  const resume = await prisma.resume.findFirst({
    where: { id: resumeId, userId, isDeleted: false },
  });
  if (!resume) return null;

  return prisma.resumeVersion.findMany({
    where: { resumeId },
    orderBy: { versionNumber: 'desc' },
  });
}

export async function addResumeVersion(data: {
  resumeId: string;
  pdfFilePath: string;
  sourceFilePath?: string;
  fileName: string;
  fileSize?: number;
  mimeType?: string;
  label?: string;
}) {
  // Get current max version number
  const latest = await prisma.resumeVersion.findFirst({
    where: { resumeId: data.resumeId },
    orderBy: { versionNumber: 'desc' },
  });

  const nextVersion = (latest?.versionNumber ?? 0) + 1;

  return prisma.resumeVersion.create({
    data: {
      ...data,
      versionNumber: nextVersion,
      label: data.label ?? `v${nextVersion}`,
      isOriginal: false,
    },
  });
}
