import { NextResponse } from 'next/server';
import { auth } from '@/lib/auth';
import { getResumesByUser, createResume } from '@/services/resumeService';
import { validateUploadedFile, saveUploadedFile } from '@/utils/fileUpload';
import { CreateResumeSchema } from '@/utils/validators';
import { ResumeCategory } from '@prisma/client';

// GET /api/resumes — List all resumes for the current user
export async function GET() {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
  }

  const resumes = await getResumesByUser(session.user.id);
  return NextResponse.json({ success: true, data: resumes });
}

// POST /api/resumes — Upload a new resume (multipart/form-data)
export async function POST(req: Request) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const formData = await req.formData();

    // Parse metadata fields
    const raw = {
      title: formData.get('title') as string,
      category: formData.get('category') as string,
      description: (formData.get('description') as string) || undefined,
      label: (formData.get('label') as string) || undefined,
    };

    const parsed = CreateResumeSchema.safeParse(raw);
    if (!parsed.success) {
      return NextResponse.json(
        { success: false, error: 'Validation failed', details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    // Handle PDF file (required)
    const pdfFile = formData.get('pdf') as File | null;
    if (!pdfFile) {
      return NextResponse.json({ success: false, error: 'PDF file is required' }, { status: 400 });
    }

    const pdfError = validateUploadedFile(pdfFile, ['.pdf']);
    if (pdfError) {
      return NextResponse.json({ success: false, error: pdfError }, { status: 400 });
    }

    const savedPdf = await saveUploadedFile(pdfFile, session.user.id);

    // Handle optional LaTeX source file
    let savedTex: Awaited<ReturnType<typeof saveUploadedFile>> | null = null;
    const texFile = formData.get('tex') as File | null;
    if (texFile && texFile.size > 0) {
      const texError = validateUploadedFile(texFile, ['.tex']);
      if (texError) {
        return NextResponse.json({ success: false, error: texError }, { status: 400 });
      }
      savedTex = await saveUploadedFile(texFile, session.user.id);
    }

    const resume = await createResume({
      userId: session.user.id,
      title: parsed.data.title,
      category: parsed.data.category as ResumeCategory,
      description: parsed.data.description,
      label: parsed.data.label,
      pdfFilePath: savedPdf.publicPath,
      sourceFilePath: savedTex?.publicPath,
      fileName: savedPdf.originalName,
      fileSize: savedPdf.fileSize,
      mimeType: savedPdf.mimeType,
    });

    return NextResponse.json({ success: true, data: resume }, { status: 201 });
  } catch (err) {
    console.error('[POST /api/resumes]', err);
    return NextResponse.json({ success: false, error: 'Internal server error' }, { status: 500 });
  }
}
