// Generic API response wrapper used across all endpoints

export interface ApiSuccess<T> {
  success: true;
  data: T;
  message?: string;
}

export interface ApiError {
  success: false;
  error: string;
  details?: unknown;
}

export type ApiResponse<T> = ApiSuccess<T> | ApiError;

// Dashboard stats shape returned by /api/dashboard/stats
export interface DashboardStats {
  resumes: {
    total: number;
    byCategory: Record<string, number>;
    totalVersions: number;
  };
  jobs: {
    total: number;
    active: number;
    archived: number;
    closed: number;
    draft: number;
  };
  applications: {
    total: number;
    byStatus: Record<string, number>;
    recentCount: number; // last 7 days
  };
}

// Pagination meta
export interface PaginationMeta {
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
}

export interface PaginatedResponse<T> {
  items: T[];
  meta: PaginationMeta;
}
