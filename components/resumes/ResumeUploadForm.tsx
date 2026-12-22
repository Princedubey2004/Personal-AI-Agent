'use client';

import { useState } from 'react';
import { useDropzone } from 'react-dropzone';
import { Upload, FileText, X, File } from 'lucide-react';
import Button from '@/components/ui/Button';
import Input from '@/components/ui/Input';
import Select from '@/components/ui/Select';
import { RESUME_CATEGORIES } from '@/types/resume';
import { cn } from '@/utils/cn';
import { formatFileSize } from '@/utils/formatters';
import toast from 'react-hot-toast';

interface ResumeUploadFormProps {
  onSuccess?: () => void;
  onCancel?: () => void;
}

export default function ResumeUploadForm({ onSuccess, onCancel }: ResumeUploadFormProps) {
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState('');
  const [description, setDescription] = useState('');
  const [label, setLabel] = useState('');
  const [pdfFile, setPdfFile] = useState<File | null>(null);
  const [texFile, setTexFile] = useState<File | null>(null);
  const [loading, setLoading] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});

  const { getRootProps, getInputProps, isDragActive } = useDropzone({
    accept: { 'application/pdf': ['.pdf'] },
    maxSize: 10 * 1024 * 1024,
    multiple: false,
    onDrop: (accepted, rejected) => {
      if (accepted.length > 0) {
        setPdfFile(accepted[0]);
        if (!title) setTitle(accepted[0].name.replace(/\.pdf$/, ''));
        setErrors((e) => ({ ...e, pdf: '' }));
      }
      if (rejected.length > 0) {
        setErrors((e) => ({ ...e, pdf: 'Invalid file. PDF only, max 10MB.' }));
      }
    },
  });

  const handleTexChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) setTexFile(file);
  };

  const validate = () => {
    const errs: Record<string, string> = {};
    if (!title.trim()) errs.title = 'Title is required';
    if (!category) errs.category = 'Category is required';
    if (!pdfFile) errs.pdf = 'PDF file is required';
    setErrors(errs);
    return Object.keys(errs).length === 0;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validate()) return;

    setLoading(true);
    try {
      const formData = new FormData();
      formData.append('title', title.trim());
      formData.append('category', category);
      if (description) formData.append('description', description);
      if (label) formData.append('label', label);
      formData.append('pdf', pdfFile!);
      if (texFile) formData.append('tex', texFile);

      const res = await fetch('/api/resumes', { method: 'POST', body: formData });
      const data = await res.json();

      if (!res.ok || !data.success) {
        throw new Error(data.error ?? 'Upload failed');
      }

      toast.success('Resume uploaded successfully!');
      onSuccess?.();
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Upload failed';
      toast.error(message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-5">
      {/* PDF Drop zone */}
      <div>
        <label className="text-sm font-medium text-slate-300 mb-1.5 block">
          PDF Resume <span className="text-red-400">*</span>
        </label>
        <div
          {...getRootProps()}
          className={cn(
            'relative flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed px-6 py-8 text-center transition-all duration-200',
            isDragActive
              ? 'border-violet-500 bg-violet-500/10'
              : pdfFile
              ? 'border-green-500/50 bg-green-500/5'
              : 'border-slate-700 bg-slate-800/30 hover:border-violet-500/50 hover:bg-violet-500/5',
            errors.pdf && 'border-red-500/50'
          )}
        >
          <input {...getInputProps()} />
          {pdfFile ? (
            <div className="flex flex-col items-center gap-2">
              <div className="flex h-12 w-12 items-center justify-center rounded-full bg-green-500/10">
                <FileText className="h-6 w-6 text-green-400" />
              </div>
              <div>
                <p className="text-sm font-medium text-slate-200">{pdfFile.name}</p>
                <p className="text-xs text-slate-500">{formatFileSize(pdfFile.size)}</p>
              </div>
              <button
                type="button"
                onClick={(e) => { e.stopPropagation(); setPdfFile(null); }}
                className="text-xs text-slate-500 hover:text-red-400 flex items-center gap-1 transition-colors"
              >
                <X className="h-3 w-3" /> Remove
              </button>
            </div>
          ) : (
            <div className="flex flex-col items-center gap-2">
              <div className="flex h-12 w-12 items-center justify-center rounded-full bg-slate-700/60">
                <Upload className="h-6 w-6 text-slate-400" />
              </div>
              <div>
                <p className="text-sm font-medium text-slate-300">
                  {isDragActive ? 'Drop your PDF here' : 'Drag & drop your PDF here'}
                </p>
                <p className="text-xs text-slate-500 mt-0.5">or click to browse · Max 10MB</p>
              </div>
            </div>
          )}
        </div>
        {errors.pdf && <p className="mt-1 text-xs text-red-400">{errors.pdf}</p>}
      </div>

      {/* LaTeX source (optional) */}
      <div>
        <label className="text-sm font-medium text-slate-300 mb-1.5 block">
          LaTeX Source (.tex){' '}
          <span className="text-slate-500 font-normal">— optional</span>
        </label>
        <div className="flex items-center gap-3">
          <label
            htmlFor="tex-upload"
            className={cn(
              'flex flex-1 items-center gap-2 rounded-lg border border-slate-700/60 bg-slate-800/60 px-3 py-2.5 cursor-pointer',
              'hover:border-violet-500/40 transition-colors text-sm text-slate-400'
            )}
          >
            <File className="h-4 w-4 shrink-0" />
            {texFile ? texFile.name : 'Choose .tex file'}
          </label>
          <input
            id="tex-upload"
            type="file"
            accept=".tex"
            onChange={handleTexChange}
            className="hidden"
          />
          {texFile && (
            <button
              type="button"
              onClick={() => setTexFile(null)}
              className="text-slate-500 hover:text-red-400 transition-colors"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>
      </div>

      {/* Title & Category */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Input
          label="Title"
          placeholder="e.g. Backend Engineer Resume"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          error={errors.title}
          required
        />
        <Select
          label="Category"
          placeholder="Select category..."
          value={category}
          onChange={(e) => setCategory(e.target.value)}
          options={RESUME_CATEGORIES}
          error={errors.category}
        />
      </div>

      {/* Label */}
      <Input
        label="Version Label"
        placeholder="e.g. v1 — Google Optimized"
        value={label}
        onChange={(e) => setLabel(e.target.value)}
        hint="Optional — helps identify this version later"
      />

      {/* Description */}
      <div className="flex flex-col gap-1.5">
        <label className="text-sm font-medium text-slate-300">Description</label>
        <textarea
          placeholder="Any notes about this resume..."
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          rows={3}
          className="w-full rounded-lg border border-slate-700/60 bg-slate-800/60 px-3 py-2.5 text-sm text-slate-100 placeholder:text-slate-500 focus:border-violet-500 focus:ring-2 focus:ring-violet-500/20 outline-none transition-all resize-none"
        />
      </div>

      {/* Actions */}
      <div className="flex items-center justify-end gap-3 pt-2">
        {onCancel && (
          <Button type="button" variant="ghost" onClick={onCancel}>
            Cancel
          </Button>
        )}
        <Button type="submit" loading={loading} leftIcon={<Upload className="h-4 w-4" />}>
          Upload Resume
        </Button>
      </div>
    </form>
  );
}
