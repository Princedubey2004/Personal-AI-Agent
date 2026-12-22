// Types
export type ResumeCategory =
  | 'BACKEND'
  | 'FULL_STACK'
  | 'AI'
  | 'MOBILE'
  | 'PRODUCT_MANAGEMENT'
  | 'SOFTWARE_ENGINEER';

export interface Resume {
  id: string;
  userId: string;
  title: string;
  category: ResumeCategory;
  description?: string | null;
  isDefault: boolean;
  isDeleted: boolean;
  createdAt: string;
  updatedAt: string;
  versions?: ResumeVersion[];
  _count?: { versions: number; applications: number };
}

export interface ResumeVersion {
  id: string;
  resumeId: string;
  versionNumber: number;
  label?: string | null;
  sourceFilePath?: string | null;
  pdfFilePath: string;
  fileName: string;
  fileSize?: number | null;
  mimeType?: string | null;
  isOriginal: boolean;
  isGenerated: boolean;
  // AI extension points
  score?: number | null;
  matchScore?: number | null;
  optimizedFor?: string | null;
  analysisData?: Record<string, unknown> | null;
  createdAt: string;
}

export interface ResumeUploadPayload {
  title: string;
  category: ResumeCategory;
  description?: string;
  label?: string;
}

export const RESUME_CATEGORIES: { value: ResumeCategory; label: string }[] = [
  { value: 'BACKEND', label: 'Backend' },
  { value: 'FULL_STACK', label: 'Full Stack' },
  { value: 'AI', label: 'AI / ML' },
  { value: 'MOBILE', label: 'Mobile' },
  { value: 'PRODUCT_MANAGEMENT', label: 'Product Management' },
  { value: 'SOFTWARE_ENGINEER', label: 'Software Engineer' },
];
