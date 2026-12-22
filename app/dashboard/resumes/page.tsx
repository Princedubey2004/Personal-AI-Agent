'use client';

import { useState } from 'react';
import { Plus, Upload, Search, FileText } from 'lucide-react';
import Button from '@/components/ui/Button';
import PageHeader from '@/components/layout/PageHeader';
import Modal from '@/components/ui/Modal';
import ResumeCard from '@/components/resumes/ResumeCard';
import ResumeUploadForm from '@/components/resumes/ResumeUploadForm';
import Input from '@/components/ui/Input';
import Select from '@/components/ui/Select';
import { FullPageSpinner } from '@/components/ui/Spinner';
import { useResumes } from '@/hooks/useResumes';
import { RESUME_CATEGORIES } from '@/types/resume';
import type { Resume } from '@/types/resume';

const ALL_CATEGORIES = [
  { value: '', label: 'All Categories' },
  ...RESUME_CATEGORIES,
];

export default function ResumesPage() {
  const { resumes, isLoading, mutate } = useResumes();
  const [showUpload, setShowUpload] = useState(false);
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('');

  const filtered = resumes.filter((r: Resume) => {
    const matchesSearch =
      !search ||
      r.title.toLowerCase().includes(search.toLowerCase()) ||
      r.description?.toLowerCase().includes(search.toLowerCase());
    const matchesCategory = !categoryFilter || r.category === categoryFilter;
    return matchesSearch && matchesCategory;
  });

  return (
    <div className="space-y-6">
      <PageHeader
        title="Resumes"
        description="Manage all your resumes and their versions"
        actions={
          <Button
            id="upload-resume-btn"
            onClick={() => setShowUpload(true)}
            leftIcon={<Upload className="h-4 w-4" />}
          >
            Upload Resume
          </Button>
        }
      />

      {/* Filters */}
      <div className="flex flex-col gap-3 sm:flex-row">
        <div className="flex-1">
          <Input
            placeholder="Search resumes..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            leftIcon={<Search className="h-4 w-4" />}
          />
        </div>
        <div className="w-full sm:w-52">
          <Select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            options={ALL_CATEGORIES}
            placeholder="All Categories"
          />
        </div>
      </div>

      {/* Grid */}
      {isLoading ? (
        <FullPageSpinner label="Loading resumes..." />
      ) : filtered.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-24 text-center">
          <div className="flex h-20 w-20 items-center justify-center rounded-2xl bg-slate-800/60 mb-4">
            <FileText className="h-10 w-10 text-slate-600" />
          </div>
          <h3 className="text-lg font-semibold text-slate-300">No resumes yet</h3>
          <p className="mt-1 text-sm text-slate-500 max-w-xs">
            Upload your first resume to get started. Supports PDF and LaTeX.
          </p>
          <Button
            className="mt-6"
            onClick={() => setShowUpload(true)}
            leftIcon={<Plus className="h-4 w-4" />}
          >
            Upload Your First Resume
          </Button>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {filtered.map((resume: Resume) => (
            <ResumeCard
              key={resume.id}
              resume={resume}
              onUpdate={() => mutate()}
              onDelete={() => mutate()}
            />
          ))}
        </div>
      )}

      <Modal
        isOpen={showUpload}
        onClose={() => setShowUpload(false)}
        title="Upload Resume"
        description="Add a new resume to your collection."
        size="lg"
      >
        <ResumeUploadForm
          onSuccess={() => { setShowUpload(false); mutate(); }}
          onCancel={() => setShowUpload(false)}
        />
      </Modal>
    </div>
  );
}
