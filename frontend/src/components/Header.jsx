import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Clock, Lock, Menu, Moon, Search, Sun, UploadCloud } from 'lucide-react';
import { useVault } from '../context/VaultContext';

export default function Header({ onOpenMobileMenu }) {
  const { theme, toggleTheme, logout, secondsUntilLock } = useVault();
  const [now, setNow] = useState(() => new Date());
  const [quickQuery, setQuickQuery] = useState('');
  const navigate = useNavigate();

  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);

  const handleQuickSearch = (e) => {
    e.preventDefault();
    const trimmed = quickQuery.trim();
    navigate(trimmed ? `/files?q=${encodeURIComponent(trimmed)}` : '/files');
  };

  const formatCountdown = (sec) => {
    if (sec === null || sec === undefined) return '';
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${m}:${String(s).padStart(2, '0')}`;
  };

  return (
    <header className="sticky top-0 z-30 flex items-center justify-between gap-3 border-b border-slate-200/80 bg-white/75 px-4 py-3 backdrop-blur-xl dark:border-white/10 dark:bg-[#070B18]/75 sm:px-6">
      <div className="flex items-center gap-3 flex-1 min-w-0">
        <button
          onClick={onOpenMobileMenu}
          className="rounded-xl border border-slate-200 p-2 text-slate-600 hover:bg-slate-100 dark:border-white/10 dark:text-slate-300 dark:hover:bg-white/10 lg:hidden"
          aria-label="Open menu"
        >
          <Menu className="h-5 w-5" />
        </button>

        {/* Quick Search */}
        <form onSubmit={handleQuickSearch} className="relative hidden sm:block w-full max-w-md">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={quickQuery}
            onChange={(e) => setQuickQuery(e.target.value)}
            placeholder="Search documents, dates, notes, formats..."
            className="w-full rounded-xl border border-slate-200/80 bg-slate-100/70 py-2 pl-10 pr-4 text-sm text-slate-800 placeholder-slate-400 outline-none transition focus:border-violet-500 focus:bg-white dark:border-white/10 dark:bg-white/[0.04] dark:text-slate-100 dark:placeholder-slate-500 dark:focus:border-violet-400 dark:focus:bg-white/[0.07]"
          />
        </form>
      </div>

      {/* Right controls */}
      <div className="flex items-center gap-2 sm:gap-3">
        {/* Live Date & Time */}
        <div className="hidden xl:flex flex-col items-end text-right mr-1">
          <span className="text-xs font-semibold text-slate-800 dark:text-slate-200">
            {now.toLocaleDateString('en-US', {
              weekday: 'short',
              month: 'short',
              day: 'numeric',
              year: 'numeric',
            })}
          </span>
          <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
            {now.toLocaleTimeString('en-US', {
              hour: '2-digit',
              minute: '2-digit',
              second: '2-digit',
            })}
          </span>
        </div>

        {/* Auto-lock countdown pill */}
        {secondsUntilLock !== null && (
          <div
            title="Auto-lock inactivity countdown"
            className="hidden md:flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-100/80 px-2.5 py-1.5 font-mono text-xs text-slate-600 dark:border-white/10 dark:bg-white/[0.04] dark:text-slate-300"
          >
            <Clock className="h-3.5 w-3.5 text-violet-500" />
            <span>{formatCountdown(secondsUntilLock)}</span>
          </div>
        )}

        <button
          onClick={() => navigate('/upload')}
          className="vault-btn-primary !px-3 !py-2 text-xs sm:text-sm"
        >
          <UploadCloud className="h-4 w-4" />
          <span className="hidden sm:inline">Upload</span>
        </button>

        <button
          onClick={toggleTheme}
          className="rounded-xl border border-slate-200 p-2 text-slate-600 transition hover:bg-slate-100 dark:border-white/10 dark:text-slate-300 dark:hover:bg-white/10"
          title={theme === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
          aria-label="Toggle theme"
        >
          {theme === 'dark' ? <Sun className="h-4 w-4 text-amber-400" /> : <Moon className="h-4 w-4" />}
        </button>

        <button
          onClick={logout}
          className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-2 text-rose-500 transition hover:bg-rose-500/20 lg:hidden"
          title="Lock Vault"
          aria-label="Lock Vault"
        >
          <Lock className="h-4 w-4" />
        </button>
      </div>
    </header>
  );
}
