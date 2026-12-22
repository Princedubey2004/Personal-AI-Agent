'use client';

import { useState } from 'react';
import {
  FileText, Clock, Star, MoreVertical, ExternalLink, Trash2, StarOff,
} from 'lucide-react';
import Card from '@/components/ui/Card';
import ResumeCategoryBadge from './ResumeCategoryBadge';
import { formatDate, formatFileSize, pluralize } from '@/utils/formatters';
import type { Resume } from '@/types/resume';
import toast from 'react-hot-toast';

interface ResumeCardProps {
  resume: Resume;
  onDelete?: () => void;
  onUpdate?: () => void;
}

export default function ResumeCard({ resume, onDelete, onUpdate }: ResumeCardProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [loading, setLoading] = useState(false);

  const latestVersion = resume.versions?.[0];
  const versionCount = resume._count?.versions ?? resume.versions?.length ?? 0;

  const handleDelete = async () => {
    if (!confirm('Archive this resume? It will no longer appear in your list.')) return;
    setLoading(true);
    try {
      const res = await fetch(`/api/resumes/${resume.id}`, { method: 'DELETE' });
      if (!res.ok) throw new Error('Delete failed');
      toast.success('Resume removed');
      onDelete?.();
      onUpdate?.();
    } catch {
      toast.error('Failed to remove resume');
    } finally {
      setLoading(false);
      setMenuOpen(false);
    }
  };

  const handleSetDefault = async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/resumes/${resume.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ isDefault: !resume.isDefault }),
      });
      if (!res.ok) throw new Error();
      toast.success(resume.isDefault ? 'Removed default' : 'Set as default');
      onUpdate?.();
    } catch {
      toast.error('Failed to update resume');
    } finally {
      setLoading(false);
      setMenuOpen(false);
    }
  };

  return (
    <Card variant="glass" className="group relative" hover>
      {/* Default star */}
      {resume.isDefault && (
        <div className="absolute right-10 top-4">
          <Star className="h-4 w-4 fill-yellow-400 text-yellow-400" />
        </div>
      )}

      {/* Menu */}
      <div className="absolute right-3 top-3">
        <button
          onClick={() => setMenuOpen(!menuOpen)}
          className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-700 hover:text-slate-300 transition-colors opacity-0 group-hover:opacity-100"
        >
          <MoreVertical className="h-4 w-4" />
        </button>
        {menuOpen && (
          <div className="absolute right-0 top-8 z-10 w-44 rounded-xl border border-slate-700 bg-slate-900 shadow-xl py-1">
            <button
              onClick={handleSetDefault}
              disabled={loading}
              className="flex w-full items-center gap-2 px-4 py-2 text-sm text-slate-300 hover:bg-slate-800 transition-colors disabled:opacity-50"
            >
              {resume.isDefault ? (
                <><StarOff className="h-4 w-4" /> Remove Default</>
              ) : (
                <><Star className="h-4 w-4" /> Set as Default</>
              )}
            </button>
            {latestVersion?.pdfFilePath && (
              <a
                href={latestVersion.pdfFilePath}
                target="_blank"
                rel="noopener noreferrer"
                className="flex w-full items-center gap-2 px-4 py-2 text-sm text-slate-300 hover:bg-slate-800 transition-colors"
              >
                <ExternalLink className="h-4 w-4" /> View PDF
              </a>
            )}
            <button
              onClick={handleDelete}
              disabled={loading}
              className="flex w-full items-center gap-2 px-4 py-2 text-sm text-red-400 hover:bg-red-500/10 transition-colors disabled:opacity-50"
            >
              <Trash2 className="h-4 w-4" /> Remove
            </button>
          </div>
        )}
      </div>

      {/* Content */}
      <div className="flex items-start gap-4">
        <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-violet-500/10">
          <FileText className="h-6 w-6 text-violet-400" />
        </div>
        <div className="flex-1 min-w-0">
          <h3 className="font-semibold text-slate-100 truncate pr-8">{resume.title}</h3>
          <div className="mt-1.5 flex items-center gap-2 flex-wrap">
            <ResumeCategoryBadge category={resume.category} size="sm" />
          </div>
          {resume.description && (
            <p className="mt-2 text-xs text-slate-500 line-clamp-2">{resume.description}</p>
          )}
        </div>
      </div>

      {/* Footer */}
      <div className="mt-4 flex items-center justify-between border-t border-slate-700/40 pt-3">
        <div className="flex items-center gap-3 text-xs text-slate-500">
          <span className="flex items-center gap-1">
            <Clock className="h-3 w-3" />
            {formatDate(resume.updatedAt)}
          </span>
          <span>{pluralize(versionCount, 'version')}</span>
          {latestVersion?.fileSize && (
            <span>{formatFileSize(latestVersion.fileSize)}</span>
          )}
        </div>
      </div>
    </Card>
  );
}
