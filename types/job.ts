export type JobStatus = 'ACTIVE' | 'CLOSED' | 'DRAFT';

export interface Job {
  id: string;
  userId: string;
  companyName: string;
  role: string;
  jobUrl?: string | null;
  description?: string | null;
  source?: string | null;
  status: JobStatus;
  isArchived: boolean;
  deadline?: string | null;
  location?: string | null;
  salaryRange?: string | null;
  // AI extension points
  jdAnalysis?: Record<string, unknown> | null;
  requiredSkills: string[];
  preferredSkills: string[];
  keywords: string[];
  createdAt: string;
  updatedAt: string;
  _count?: { applications: number };
}

export interface CreateJobPayload {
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

export const JOB_SOURCES = [
  'LinkedIn',
  'Naukri',
  'Indeed',
  'Company Site',
  'Referral',
  'AngelList',
  'Wellfound',
  'Other',
] as const;

export const JOB_STATUSES: { value: JobStatus; label: string; color: string }[] = [
  { value: 'ACTIVE', label: 'Active', color: 'green' },
  { value: 'CLOSED', label: 'Closed', color: 'red' },
  { value: 'DRAFT', label: 'Draft', color: 'gray' },
];
