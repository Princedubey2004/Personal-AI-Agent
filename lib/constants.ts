// ============================================================
// App-wide constants
// ============================================================

export const APP_NAME = 'AI Job Agent';
export const APP_DESCRIPTION = 'AI-powered job management platform';
export const APP_VERSION = '1.0.0';

// File upload constraints
export const UPLOAD_MAX_FILE_SIZE = 10 * 1024 * 1024; // 10 MB
export const ALLOWED_RESUME_MIME_TYPES = [
  'application/pdf',
  'application/x-tex',
  'text/x-tex',
  'application/x-latex',
  'text/plain', // .tex can be detected as text
];
export const ALLOWED_RESUME_EXTENSIONS = ['.pdf', '.tex'];

// Upload directories
export const UPLOADS_DIR = 'public/uploads/resumes';
export const UPLOADS_PUBLIC_PATH = '/uploads/resumes';

// Pagination defaults
export const DEFAULT_PAGE_SIZE = 20;

// Resume categories with display metadata
export const RESUME_CATEGORY_META: Record<
  string,
  { label: string; color: string; bg: string }
> = {
  BACKEND: { label: 'Backend', color: 'text-blue-400', bg: 'bg-blue-400/10' },
  FULL_STACK: { label: 'Full Stack', color: 'text-violet-400', bg: 'bg-violet-400/10' },
  AI: { label: 'AI / ML', color: 'text-pink-400', bg: 'bg-pink-400/10' },
  MOBILE: { label: 'Mobile', color: 'text-orange-400', bg: 'bg-orange-400/10' },
  PRODUCT_MANAGEMENT: { label: 'Product Mgmt', color: 'text-teal-400', bg: 'bg-teal-400/10' },
  SOFTWARE_ENGINEER: { label: 'Software Eng', color: 'text-green-400', bg: 'bg-green-400/10' },
};

// Application status metadata
export const APPLICATION_STATUS_META: Record<
  string,
  { label: string; color: string; bg: string }
> = {
  PENDING: { label: 'Pending', color: 'text-yellow-400', bg: 'bg-yellow-400/10' },
  APPLIED: { label: 'Applied', color: 'text-blue-400', bg: 'bg-blue-400/10' },
  INTERVIEW: { label: 'Interview', color: 'text-violet-400', bg: 'bg-violet-400/10' },
  OFFER: { label: 'Offer', color: 'text-green-400', bg: 'bg-green-400/10' },
  REJECTED: { label: 'Rejected', color: 'text-red-400', bg: 'bg-red-400/10' },
};

// Job status metadata
export const JOB_STATUS_META: Record<
  string,
  { label: string; color: string; bg: string }
> = {
  ACTIVE: { label: 'Active', color: 'text-green-400', bg: 'bg-green-400/10' },
  CLOSED: { label: 'Closed', color: 'text-red-400', bg: 'bg-red-400/10' },
  DRAFT: { label: 'Draft', color: 'text-slate-400', bg: 'bg-slate-400/10' },
};

// Navigation items for sidebar
export const SIDEBAR_LINKS = [
  { href: '/dashboard', label: 'Dashboard', icon: 'LayoutDashboard' },
  { href: '/dashboard/assistant', label: 'Assistant', icon: 'Sparkles' },
  { href: '/dashboard/resumes', label: 'Resumes', icon: 'FileText' },
  { href: '/dashboard/jobs', label: 'Jobs', icon: 'Briefcase' },
  { href: '/dashboard/applications', label: 'Applications', icon: 'ClipboardList' },
] as const;
