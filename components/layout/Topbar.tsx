'use client';

import { Bell } from 'lucide-react';
import { useSession } from 'next-auth/react';
import { getInitials } from '@/utils/formatters';

interface TopbarProps {
  title?: string;
}

export default function Topbar({ title }: TopbarProps) {
  const { data: session } = useSession();

  return (
    <header className="flex h-16 items-center justify-between border-b border-slate-800 bg-slate-900/60 backdrop-blur-sm px-6">
      {/* Left — page title or search */}
      <div className="flex items-center gap-4 flex-1">
        {title && (
          <h1 className="text-lg font-semibold text-slate-100">{title}</h1>
        )}
      </div>

      {/* Right — actions */}
      <div className="flex items-center gap-3">
        {/* Notifications bell (foundation — no logic yet) */}
        <button
          id="topbar-notifications"
          className="relative rounded-lg p-2 text-slate-400 hover:bg-slate-800 hover:text-slate-200 transition-colors"
        >
          <Bell className="h-5 w-5" />
          <span className="absolute right-1.5 top-1.5 h-2 w-2 rounded-full bg-violet-500" />
        </button>

        {/* User avatar */}
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-full bg-gradient-to-br from-violet-600 to-violet-800 text-sm font-semibold text-white">
            {session?.user?.name ? getInitials(session.user.name) : '?'}
          </div>
          <div className="hidden md:flex flex-col">
            <span className="text-sm font-medium text-slate-200 leading-none">
              {session?.user?.name ?? 'User'}
            </span>
            <span className="text-xs text-slate-500 leading-none mt-0.5">
              {session?.user?.email}
            </span>
          </div>
        </div>
      </div>
    </header>
  );
}
