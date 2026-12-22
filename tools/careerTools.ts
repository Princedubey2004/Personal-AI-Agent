import { z } from 'zod';
import { JobStatus } from '@prisma/client';
import prisma from '@/lib/prisma';
import { getJobsByUser, getJobStats } from '@/services/jobService';
import { getResumesByUser } from '@/services/resumeService';
import { getApplicationStats } from '@/services/applicationService';
import {
  defaultToolRegistry,
  type AgentTool,
  type ToolRegistry,
} from '@/tools/registry';

const ListJobsInputSchema = z
  .object({
    status: z.enum(['ACTIVE', 'CLOSED', 'DRAFT']).optional(),
    search: z.string().trim().min(1).max(100).optional(),
    limit: z.number().int().min(1).max(50).optional().default(10),
  })
  .strict();

export const listJobsTool: AgentTool<typeof ListJobsInputSchema> = {
  name: 'list_jobs',
  category: 'career',
  description:
    'List tracked jobs belonging to the user, with optional status or search filter.',
  parameterHint:
    '{} OR { status?: "ACTIVE" | "CLOSED" | "DRAFT", search?: string, limit?: number }',
  riskLevel: 'READ',
  requiresApproval: false,
  inputSchema: ListJobsInputSchema,
  execute: async (input, ctx) => {
    const result = await getJobsByUser(ctx.userId, {
      status: input.status as JobStatus | undefined,
      search: input.search,
      page: 1,
      pageSize: input.limit,
    });

    const jobs = result.items.map((job) => ({
      id: job.id,
      companyName: job.companyName,
      role: job.role,
      status: job.status,
      location: job.location,
      salaryRange: job.salaryRange,
      source: job.source,
      applicationsCount: job._count.applications,
      createdAt: job.createdAt.toISOString(),
    }));

    return {
      ok: true,
      data: {
        total: result.total,
        returned: jobs.length,
        jobs,
      },
      evidence: {
        recordCount: jobs.length,
        summary: `Retrieved ${jobs.length} of ${result.total} tracked jobs.`,
      },
    };
  },
};

const ListResumesInputSchema = z
  .object({
    category: z
      .enum([
        'BACKEND',
        'FULL_STACK',
        'AI',
        'MOBILE',
        'PRODUCT_MANAGEMENT',
        'SOFTWARE_ENGINEER',
      ])
      .optional(),
  })
  .strict();

export const listResumesTool: AgentTool<typeof ListResumesInputSchema> = {
  name: 'list_resumes',
  category: 'career',
  description:
    'List the user’s uploaded resumes with metadata (title, category, filename, upload date, version count).',
  parameterHint:
    '{} OR { category?: "BACKEND" | "FULL_STACK" | "AI" | "MOBILE" | "PRODUCT_MANAGEMENT" | "SOFTWARE_ENGINEER" }',
  riskLevel: 'READ',
  requiresApproval: false,
  inputSchema: ListResumesInputSchema,
  execute: async (input, ctx) => {
    const allResumes = await getResumesByUser(ctx.userId);
    const filtered = input.category
      ? allResumes.filter((r) => r.category === input.category)
      : allResumes;

    const resumes = filtered.map((resume) => {
      const latestVersion = resume.versions[0];
      return {
        id: resume.id,
        title: resume.title,
        category: resume.category,
        isDefault: resume.isDefault,
        versionCount: resume._count.versions,
        applicationsCount: resume._count.applications,
        latestFileName: latestVersion?.fileName ?? null,
        latestVersionNumber: latestVersion?.versionNumber ?? null,
        latestScore: latestVersion?.score ?? null,
        uploadedAt: (latestVersion?.createdAt ?? resume.createdAt).toISOString(),
        updatedAt: resume.updatedAt.toISOString(),
      };
    });

    return {
      ok: true,
      data: {
        total: resumes.length,
        resumes,
      },
      evidence: {
        recordCount: resumes.length,
        summary: `Retrieved ${resumes.length} resumes.`,
      },
    };
  },
};

const GetDashboardStatsInputSchema = z.object({}).strict();

export const getDashboardStatsTool: AgentTool<
  typeof GetDashboardStatsInputSchema
> = {
  name: 'get_dashboard_stats',
  category: 'career',
  description:
    'Get summary counts for the user’s resumes, tracked jobs, and job applications.',
  parameterHint: '{} (no arguments allowed)',
  riskLevel: 'READ',
  requiresApproval: false,
  inputSchema: GetDashboardStatsInputSchema,
  execute: async (_input, ctx) => {
    const userId = ctx.userId;

    const [resumeTotal, totalVersions, byCategory, jobs, applications] =
      await Promise.all([
        prisma.resume.count({ where: { userId, isDeleted: false } }),
        prisma.resumeVersion.count({
          where: { resume: { userId, isDeleted: false } },
        }),
        prisma.resume.groupBy({
          by: ['category'],
          where: { userId, isDeleted: false },
          _count: { category: true },
        }),
        getJobStats(userId),
        getApplicationStats(userId),
      ]);

    const categoryMap = byCategory.reduce(
      (acc, item) => {
        acc[item.category] = item._count.category;
        return acc;
      },
      {} as Record<string, number>
    );

    const resumes = {
      total: resumeTotal,
      totalVersions,
      byCategory: categoryMap,
    };

    return {
      ok: true,
      data: {
        resumes,
        jobs,
        applications,
      },
      evidence: {
        recordCount: resumes.total + jobs.total + applications.total,
        summary: `Stats: ${resumes.total} resumes, ${jobs.total} jobs, ${applications.total} applications.`,
      },
    };
  },
};

const CAREER_TOOLS: AgentTool[] = [
  listJobsTool as unknown as AgentTool,
  listResumesTool as unknown as AgentTool,
  getDashboardStatsTool as unknown as AgentTool,
];

/**
 * Register all read-only career tools into the given ToolRegistry (idempotent).
 */
export function registerCareerTools(
  registry: ToolRegistry = defaultToolRegistry
): void {
  for (const tool of CAREER_TOOLS) {
    if (!registry.has(tool.name)) {
      registry.register(tool);
    }
  }
}

registerCareerTools(defaultToolRegistry);
