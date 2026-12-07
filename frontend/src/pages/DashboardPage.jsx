import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  ArrowRight,
  CalendarDays,
  Clock,
  Files,
  FileText,
  Film,
  HardDrive,
  Image as ImageIcon,
  Pin,
  ShieldCheck,
  Sparkles,
  UploadCloud,
} from 'lucide-react';
import { api } from '../api/client';
import { useVault } from '../context/VaultContext';
import { formatBytes, formatDisplayDate, getLocalDateStr } from '../utils/format';
import FileCard from '../components/FileCard';

export default function DashboardPage() {
  const { user, pushToast } = useVault();
  const navigate = useNavigate();
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(true);
  const [now, setNow] = useState(() => new Date());

  const loadStats = async () => {
    try {
      const data = await api.getStats(getLocalDateStr());
      setStats(data);
    } catch (err) {
      pushToast(err.message || 'Failed to load dashboard metrics', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadStats();
  }, []);

  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(t);
  }, []);

  const handleToggleFavorite = async (file) => {
    await api.updateFile(file.id, { is_favorite: !file.is_favorite });
    loadStats();
  };

  const handleTogglePin = async (file) => {
    await api.updateFile(file.id, { is_pinned: !file.is_pinned });
    loadStats();
  };

  const handleTrash = async (file) => {
    await api.trashFile(file.id);
    pushToast(`Moved "${file.name}" to Trash`, 'info');
    loadStats();
  };

  const storagePercent = stats
    ? Math.min(100, Math.round((stats.storage_used_bytes / Math.max(1, stats.storage_quota_bytes)) * 100))
    : 0;

  const statCards = [
    {
      label: 'Total Documents',
      value: stats?.total_documents ?? 0,
      icon: FileText,
      gradient: 'from-indigo-500/20 to-violet-500/20 text-indigo-400 border-indigo-500/30',
      to: '/files?file_group=document',
    },
    {
      label: 'Total Images',
      value: stats?.total_images ?? 0,
      icon: ImageIcon,
      gradient: 'from-cyan-500/20 to-blue-500/20 text-cyan-400 border-cyan-500/30',
      to: '/files?file_group=image',
    },
    {
      label: 'Total Videos',
      value: stats?.total_videos ?? 0,
      icon: Film,
      gradient: 'from-rose-500/20 to-pink-500/20 text-rose-400 border-rose-500/30',
      to: '/files?file_group=video',
    },
    {
      label: 'Total Vault Files',
      value: stats?.total_files ?? 0,
      icon: Files,
      gradient: 'from-violet-500/20 to-purple-500/20 text-violet-400 border-violet-500/30',
      to: '/files',
    },
  ];

  return (
    <div className="space-y-6">
      {/* Welcome Banner */}
      <motion.section
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        className="glass-card relative overflow-hidden p-6 sm:p-7"
      >
        <div className="pointer-events-none absolute -right-12 -top-12 h-48 w-48 rounded-full bg-gradient-to-br from-violet-600/25 to-blue-600/20 blur-2xl" />
        <div className="relative flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <div className="inline-flex items-center gap-2 rounded-full border border-violet-500/30 bg-violet-500/10 px-3 py-1 text-xs font-semibold text-violet-600 dark:text-violet-300">
              <ShieldCheck className="h-3.5 w-3.5" />
              Vault Unlocked & Active
            </div>
            <h1 className="mt-3 text-2xl font-extrabold tracking-tight text-slate-900 dark:text-white sm:text-3xl">
              Welcome to {user?.vault_name || 'SECRET VAULT'}
            </h1>
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
              Your private encrypted locker & date-based digital diary. Preserve documents, photos, memories, and notes securely.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="glass-panel px-4 py-2.5">
              <p className="text-[11px] uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Current Date & Time
              </p>
              <p className="mt-0.5 font-mono text-sm font-semibold text-slate-900 dark:text-white">
                {now.toLocaleDateString('en-US', {
                  month: 'short',
                  day: 'numeric',
                  year: 'numeric',
                })}{' '}
                •{' '}
                {now.toLocaleTimeString('en-US', {
                  hour: '2-digit',
                  minute: '2-digit',
                  second: '2-digit',
                })}
              </p>
            </div>
            <button onClick={() => navigate('/upload')} className="vault-btn-primary py-3">
              <UploadCloud className="h-4 w-4" />
              Add Files to Vault
            </button>
          </div>
        </div>
      </motion.section>

      {/* Stat Cards */}
      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {statCards.map((card, i) => {
          const Icon = card.icon;
          return (
            <motion.div
              key={card.label}
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: i * 0.05 }}
              onClick={() => navigate(card.to)}
              className="glass-card group cursor-pointer p-5 transition hover:border-violet-500/40"
            >
              <div className="flex items-center justify-between">
                <div className={`flex h-11 w-11 items-center justify-center rounded-xl border bg-gradient-to-br ${card.gradient}`}>
                  <Icon className="h-5 w-5" />
                </div>
                <ArrowRight className="h-4 w-4 text-slate-400 opacity-0 transition group-hover:translate-x-0.5 group-hover:opacity-100" />
              </div>
              <p className="mt-4 text-xs font-medium text-slate-500 dark:text-slate-400">
                {card.label}
              </p>
              <p className="mt-1 text-3xl font-extrabold text-slate-900 dark:text-white">
                {loading ? '—' : card.value}
              </p>
            </motion.div>
          );
        })}
      </section>

      {/* Storage Usage & Today's Diary */}
      <section className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="glass-card p-5 lg:col-span-1">
          <div className="flex items-center justify-between">
            <h2 className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
              <HardDrive className="h-4 w-4 text-violet-500" />
              Storage Usage
            </h2>
            <span className="font-mono text-xs text-slate-500 dark:text-slate-400">
              {storagePercent}% used
            </span>
          </div>

          <div className="mt-4">
            <div className="flex items-baseline justify-between">
              <span className="text-2xl font-extrabold text-slate-900 dark:text-white">
                {formatBytes(stats?.storage_used_bytes || 0)}
              </span>
              <span className="text-xs text-slate-500 dark:text-slate-400">
                of {formatBytes(stats?.storage_quota_bytes || 10 * 1024 ** 3)}
              </span>
            </div>
            <div className="mt-3 h-2.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-white/10">
              <motion.div
                initial={{ width: 0 }}
                animate={{ width: `${Math.max(storagePercent, stats?.storage_used_bytes ? 2 : 0)}%` }}
                transition={{ duration: 0.7 }}
                className="h-full rounded-full bg-gradient-to-r from-violet-600 via-indigo-500 to-cyan-400"
              />
            </div>
          </div>

          <div className="mt-5 grid grid-cols-2 gap-2.5 text-xs">
            <div className="glass-panel p-3">
              <p className="text-slate-500 dark:text-slate-400">Audio & Others</p>
              <p className="mt-1 font-bold text-slate-900 dark:text-white">
                {(stats?.total_audio ?? 0) + (stats?.total_others ?? 0)} files
              </p>
            </div>
            <div className="glass-panel p-3">
              <p className="text-slate-500 dark:text-slate-400">Private Notes</p>
              <p className="mt-1 font-bold text-slate-900 dark:text-white">
                {stats?.total_notes ?? 0} notes
              </p>
            </div>
          </div>
        </div>

        {/* Today's Digital Diary Snapshot */}
        <div className="glass-card p-5 lg:col-span-2">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
                <CalendarDays className="h-4 w-4 text-cyan-400" />
                Today&apos;s Diary — {formatDisplayDate(stats?.today_date || getLocalDateStr())}
              </h2>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                Files & memories logged for today&apos;s date
              </p>
            </div>
            <Link
              to="/calendar"
              className="inline-flex items-center gap-1 text-xs font-semibold text-violet-600 hover:underline dark:text-violet-400"
            >
              Open Calendar <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          {stats?.today_files?.length ? (
            <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
              {stats.today_files.slice(0, 4).map((file) => (
                <FileCard
                  key={file.id}
                  file={file}
                  viewMode="list"
                  onToggleFavorite={handleToggleFavorite}
                />
              ))}
            </div>
          ) : (
            <div className="mt-4 flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-300 py-8 text-center dark:border-white/10">
              <Sparkles className="h-6 w-6 text-violet-400" />
              <p className="mt-2 text-sm font-medium text-slate-700 dark:text-slate-300">
                No entries logged for today yet
              </p>
              <button
                onClick={() => navigate(`/upload?date=${getLocalDateStr()}`)}
                className="mt-3 text-xs font-semibold text-violet-500 hover:underline"
              >
                + Upload a file for today
              </button>
            </div>
          )}
        </div>
      </section>

      {/* Pinned & Favorites */}
      {stats?.pinned_files?.length > 0 && (
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="flex items-center gap-2 text-base font-bold text-slate-900 dark:text-white">
              <Pin className="h-4 w-4 text-violet-500" />
              Pinned & Favorites
            </h2>
            <Link to="/files?favorites=1" className="text-xs font-semibold text-violet-500 hover:underline">
              View all
            </Link>
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {stats.pinned_files.slice(0, 4).map((file) => (
              <FileCard
                key={file.id}
                file={file}
                onToggleFavorite={handleToggleFavorite}
                onTogglePin={handleTogglePin}
                onTrash={handleTrash}
              />
            ))}
          </div>
        </section>
      )}

      {/* Recently Added Files */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="flex items-center gap-2 text-base font-bold text-slate-900 dark:text-white">
            <Clock className="h-4 w-4 text-blue-500" />
            Recently Added Files
          </h2>
          <Link to="/files" className="text-xs font-semibold text-violet-500 hover:underline">
            Browse all files
          </Link>
        </div>
        {stats?.recent_files?.length ? (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {stats.recent_files.map((file) => (
              <FileCard
                key={file.id}
                file={file}
                onToggleFavorite={handleToggleFavorite}
                onTogglePin={handleTogglePin}
                onTrash={handleTrash}
              />
            ))}
          </div>
        ) : (
          <div className="glass-card flex flex-col items-center justify-center py-12 text-center">
            <UploadCloud className="h-10 w-10 text-violet-400" />
            <h3 className="mt-3 text-base font-bold text-slate-900 dark:text-white">
              Your Secret Vault is Ready
            </h3>
            <p className="mt-1 max-w-md text-xs text-slate-500 dark:text-slate-400">
              Upload important documents, photos, certificates, or videos. Everything is encrypted at rest and organized by date.
            </p>
            <button onClick={() => navigate('/upload')} className="vault-btn-primary mt-4">
              Upload Your First File
            </button>
          </div>
        )}
      </section>

      {/* Recently Opened Files */}
      {stats?.recently_opened?.length > 0 && (
        <section className="space-y-3">
          <h2 className="text-base font-bold text-slate-900 dark:text-white">
            Recently Opened
          </h2>
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {stats.recently_opened.map((file) => (
              <FileCard
                key={file.id}
                file={file}
                viewMode="list"
                onToggleFavorite={handleToggleFavorite}
              />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
