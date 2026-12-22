import path from 'path';
import fs from 'fs/promises';
import { randomUUID } from 'crypto';
import {
  UPLOAD_MAX_FILE_SIZE,
  ALLOWED_RESUME_EXTENSIONS,
  UPLOADS_DIR,
  UPLOADS_PUBLIC_PATH,
} from '@/lib/constants';

export interface SavedFile {
  fileName: string;
  originalName: string;
  filePath: string;    // absolute path on disk
  publicPath: string;  // URL path served by Next.js
  fileSize: number;
  mimeType: string;
  extension: string;
}

/**
 * Validate that a file meets upload requirements.
 * Returns an error string or null if valid.
 */
export function validateUploadedFile(
  file: File,
  allowedExtensions: string[] = ALLOWED_RESUME_EXTENSIONS
): string | null {
  if (file.size > UPLOAD_MAX_FILE_SIZE) {
    return `File exceeds the maximum size of ${UPLOAD_MAX_FILE_SIZE / (1024 * 1024)} MB`;
  }
  const ext = path.extname(file.name).toLowerCase();
  if (!allowedExtensions.includes(ext)) {
    return `Invalid file type. Allowed: ${allowedExtensions.join(', ')}`;
  }
  return null;
}

/**
 * Save an uploaded File object to disk.
 * Returns metadata about the saved file.
 */
export async function saveUploadedFile(
  file: File,
  subDir: string = ''
): Promise<SavedFile> {
  const ext = path.extname(file.name).toLowerCase();
  const uniqueId = randomUUID();
  const safeFileName = `${uniqueId}${ext}`;

  const uploadDir = path.join(process.cwd(), UPLOADS_DIR, subDir);
  await fs.mkdir(uploadDir, { recursive: true });

  const filePath = path.join(uploadDir, safeFileName);
  const arrayBuffer = await file.arrayBuffer();
  await fs.writeFile(filePath, Buffer.from(arrayBuffer));

  const publicPath = `${UPLOADS_PUBLIC_PATH}/${subDir ? subDir + '/' : ''}${safeFileName}`;

  return {
    fileName: safeFileName,
    originalName: file.name,
    filePath,
    publicPath,
    fileSize: file.size,
    mimeType: file.type || detectMimeType(ext),
    extension: ext,
  };
}

/**
 * Delete a file from disk (best-effort, does not throw).
 */
export async function deleteFile(absolutePath: string): Promise<void> {
  try {
    await fs.unlink(absolutePath);
  } catch {
    // File may not exist, ignore
  }
}

function detectMimeType(ext: string): string {
  const map: Record<string, string> = {
    '.pdf': 'application/pdf',
    '.tex': 'application/x-tex',
  };
  return map[ext] ?? 'application/octet-stream';
}
