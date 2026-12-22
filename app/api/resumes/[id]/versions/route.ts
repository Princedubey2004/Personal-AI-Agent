import { NextResponse } from 'next/server';
import { auth } from '@/lib/auth';
import { getVersionsByResume, addResumeVersion } from '@/services/resumeService';
import { validateUploadedFile, saveUploadedFile } from '@/utils/fileUpload';

type Params = { params: Promise<{ id: string }> };

export async function GET(_req: Request, { params }: Params) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
  }

  const { id } = await params;
  const versions = await getVersionsByResume(id, session.user.id);
  if (!versions) {
    return NextResponse.json({ success: false, error: 'Resume not found' }, { status: 404 });
  }

  return NextResponse.json({ success: true, data: versions });
}

export async function POST(req: Request, { params }: Params) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
  }

  const { id: resumeId } = await params;

  try {
    const formData = await req.formData();
    const label = (formData.get('label') as string) || undefined;

    const pdfFile = formData.get('pdf') as File | null;
    if (!pdfFile) {
      return NextResponse.json({ success: false, error: 'PDF file is required' }, { status: 400 });
    }

    const pdfError = validateUploadedFile(pdfFile, ['.pdf']);
    if (pdfError) return NextResponse.json({ success: false, error: pdfError }, { status: 400 });

    const savedPdf = await saveUploadedFile(pdfFile, session.user.id);

    let savedTex = null;
    const texFile = formData.get('tex') as File | null;
    if (texFile && texFile.size > 0) {
      const texError = validateUploadedFile(texFile, ['.tex']);
      if (texError) return NextResponse.json({ success: false, error: texError }, { status: 400 });
      savedTex = await saveUploadedFile(texFile, session.user.id);
    }

    const version = await addResumeVersion({
      resumeId,
      pdfFilePath: savedPdf.publicPath,
      sourceFilePath: savedTex?.publicPath,
      fileName: savedPdf.originalName,
      fileSize: savedPdf.fileSize,
      mimeType: savedPdf.mimeType,
      label,
    });

    return NextResponse.json({ success: true, data: version }, { status: 201 });
  } catch (err) {
    console.error('[POST /api/resumes/[id]/versions]', err);
    return NextResponse.json({ success: false, error: 'Internal server error' }, { status: 500 });
  }
}
