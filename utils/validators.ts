import { z } from 'zod';

// ─── Resume ──────────────────────────────────────────────────────────────────

export const ResumeCategoryEnum = z.enum([
  'BACKEND',
  'FULL_STACK',
  'AI',
  'MOBILE',
  'PRODUCT_MANAGEMENT',
  'SOFTWARE_ENGINEER',
]);

export const CreateResumeSchema = z.object({
  title: z.string().min(1, 'Title is required').max(120),
  category: ResumeCategoryEnum,
  description: z.string().max(500).optional(),
  label: z.string().max(80).optional(),
});

export const UpdateResumeSchema = CreateResumeSchema.partial().extend({
  isDefault: z.boolean().optional(),
});

// ─── Job ─────────────────────────────────────────────────────────────────────

export const JobStatusEnum = z.enum(['ACTIVE', 'CLOSED', 'DRAFT']);

export const CreateJobSchema = z.object({
  companyName: z.string().min(1, 'Company name is required').max(120),
  role: z.string().min(1, 'Role is required').max(120),
  jobUrl: z.string().url('Invalid URL').optional().or(z.literal('')),
  description: z.string().optional(),
  source: z.string().max(80).optional(),
  status: JobStatusEnum.optional().default('ACTIVE'),
  deadline: z.string().datetime().optional().or(z.literal('')),
  location: z.string().max(120).optional(),
  salaryRange: z.string().max(80).optional(),
});

export const UpdateJobSchema = CreateJobSchema.partial().extend({
  isArchived: z.boolean().optional(),
});

// ─── Application ─────────────────────────────────────────────────────────────

export const ApplicationStatusEnum = z.enum([
  'APPLIED',
  'PENDING',
  'INTERVIEW',
  'OFFER',
  'REJECTED',
]);

export const CreateApplicationSchema = z.object({
  jobId: z.string().cuid('Invalid job ID'),
  resumeId: z.string().cuid('Invalid resume ID').optional(),
  status: ApplicationStatusEnum.optional().default('PENDING'),
  appliedAt: z.string().datetime().optional(),
  notes: z.string().max(2000).optional(),
  followUpDate: z.string().datetime().optional().or(z.literal('')),
});

export const UpdateApplicationSchema = CreateApplicationSchema.partial().extend({
  interviewDate: z.string().datetime().optional().or(z.literal('')),
  offerDetails: z.string().max(2000).optional(),
});

// ─── User ─────────────────────────────────────────────────────────────────────

export const UpdateUserSchema = z.object({
  name: z.string().min(1).max(120).optional(),
  phone: z.string().max(20).optional(),
  linkedinUrl: z.string().url().optional().or(z.literal('')),
  githubUrl: z.string().url().optional().or(z.literal('')),
  portfolioUrl: z.string().url().optional().or(z.literal('')),
});

export const RegisterSchema = z.object({
  name: z.string().min(2, 'Name must be at least 2 characters').max(120),
  email: z.string().email('Invalid email'),
  password: z.string().min(8, 'Password must be at least 8 characters'),
});

// ─── Assistant / Conversations ───────────────────────────────────────────────

export const MessageRoleEnum = z.enum(['USER', 'ASSISTANT', 'SYSTEM', 'TOOL']);

export const CreateConversationSchema = z.object({
  title: z.string().trim().min(1, 'Title cannot be empty').max(120).optional(),
});

export const UpdateConversationSchema = z.object({
  title: z.string().trim().min(1, 'Title cannot be empty').max(120).optional(),
  isPinned: z.boolean().optional(),
  isArchived: z.boolean().optional(),
});

export const CreateMessageSchema = z.object({
  role: MessageRoleEnum.optional().default('USER'),
  content: z.string().trim().min(1, 'Message content is required').max(20000),
  toolCalls: z.unknown().optional(),
  metadata: z.record(z.string(), z.unknown()).optional(),
});

export const AssistantChatSchema = z.object({
  content: z
    .string()
    .trim()
    .min(1, 'Message content is required')
    .max(8000, 'Message is too long for local context window (max 8000 characters)'),
});

export const ApprovalDecisionSchema = z
  .object({
    decision: z.enum(['APPROVE', 'REJECT']),
  })
  .strict();
