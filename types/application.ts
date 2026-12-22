import type { Job } from './job';
import type { Resume } from './resume';

export type ApplicationStatus =
  | 'APPLIED'
  | 'PENDING'
  | 'INTERVIEW'
  | 'OFFER'
  | 'REJECTED';

export interface Application {
  id: string;
  userId: string;
  jobId: string;
  job?: Job;
  resumeId?: string | null;
  resume?: Resume | null;
  status: ApplicationStatus;
  appliedAt: string;
  followUpDate?: string | null;
  notes?: string | null;
  interviewDate?: string | null;
  offerDetails?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface CreateApplicationPayload {
  jobId: string;
  resumeId?: string;
  status?: ApplicationStatus;
  appliedAt?: string;
  notes?: string;
  followUpDate?: string;
}

export const APPLICATION_STATUSES: {
  value: ApplicationStatus;
  label: string;
  color: string;
  bgColor: string;
}[] = [
  { value: 'PENDING', label: 'Pending', color: 'text-yellow-400', bgColor: 'bg-yellow-400/10' },
  { value: 'APPLIED', label: 'Applied', color: 'text-blue-400', bgColor: 'bg-blue-400/10' },
  { value: 'INTERVIEW', label: 'Interview', color: 'text-violet-400', bgColor: 'bg-violet-400/10' },
  { value: 'OFFER', label: 'Offer', color: 'text-green-400', bgColor: 'bg-green-400/10' },
  { value: 'REJECTED', label: 'Rejected', color: 'text-red-400', bgColor: 'bg-red-400/10' },
];
