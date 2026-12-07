import React from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  Archive,
  Calendar,
  Download,
  File,
  FileAudio,
  FileImage,
  FileSpreadsheet,
  FileText,
  FileVideo,
  Pin,
  Star,
  Trash2,
} from 'lucide-react';
import { FILE_GROUP_META, formatBytes, formatShortDate } from '../utils/format';
import { downloadProtectedFile } from '../api/client';

export function getFileIcon(file) {
  const ext = (file?.extension || '').toLowerCase();
  if (file?.file_group === 'image') return FileImage;
  if (file?.file_group === 'video') return FileVideo;
  if (file?.file_group === 'audio') return FileAudio;
  if (file?.file_group === 'archive') return Archive;
  if (['xls', 'xlsx', 'csv'].includes(ext)) return FileSpreadsheet;
  if (file?.file_group === 'document') return FileText;
  return File;
}

export default function FileCard({
  file,
  viewMode = 'grid',
  onToggleFavorite,
  onTogglePin,
  onTrash,
}) {
  const navigate = useNavigate();
  const Icon = getFileIcon(file);
  const meta = FILE_GROUP_META[file.file_group] || FILE_GROUP_META.other;

  const handleOpen = () => navigate(`/files/${file.id}`);

  const handleDownload = async (e) => {
    e.stopPropagation();
    await downloadProtectedFile(file.id, file.name);
  };

  if (viewMode === 'list') {
    return (
      <motion.div
        layout
        initial={{ opacity: 0, y: 6 }}
        animate={{ opacity: 1, y: 0 }}
        onClick={handleOpen}
        className="glass-panel group flex cursor-pointer items-center justify-between gap-4 px-4 py-3 transition hover:border-violet-500/40 hover:bg-white dark:hover:bg-white/[0.07]"
      >
        <div className="flex min-w-0 flex-1 items-center gap-3.5">
          <div className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br ${meta.iconBg}`}>
            <Icon className="h-5 w-5" />
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2">
              <p className="truncate text-sm font-semibold text-slate-900 dark:text-white">
                {file.name}
              </p>
              {file.is_pinned && <Pin className="h-3.5 w-3.5 shrink-0 text-violet-400" />}
              {file.is_favorite && <Star className="h-3.5 w-3.5 shrink-0 fill-amber-400 text-amber-400" />}
            </div>
            <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
              <span className="rounded-md bg-slate-200/70 px-1.5 py-0.5 font-mono text-[10px] uppercase dark:bg-white/10">
                {file.extension}
              </span>
              <span>{file.category_name}</span>
              <span>•</span>
              <span className="inline-flex items-center gap-1">
                <Calendar className="h-3 w-3" /> {formatShortDate(file.entry_date)}
              </span>
              <span>•</span>
              <span>{formatBytes(file.size)}</span>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1.5" onClick={(e) => e.stopPropagation()}>
          {onToggleFavorite && (
            <button
              onClick={() => onToggleFavorite(file)}
              className="rounded-lg p-2 text-slate-400 hover:bg-slate-200/60 hover:text-amber-400 dark:hover:bg-white/10"
              title="Toggle Favorite"
            >
              <Star className={`h-4 w-4 ${file.is_favorite ? 'fill-amber-400 text-amber-400' : ''}`} />
            </button>
          )}
          {onTogglePin && (
            <button
              onClick={() => onTogglePin(file)}
              className="rounded-lg p-2 text-slate-400 hover:bg-slate-200/60 hover:text-violet-400 dark:hover:bg-white/10"
              title="Pin File"
            >
              <Pin className={`h-4 w-4 ${file.is_pinned ? 'text-violet-400' : ''}`} />
            </button>
          )}
          <button
            onClick={handleDownload}
            className="rounded-lg p-2 text-slate-400 hover:bg-slate-200/60 hover:text-blue-400 dark:hover:bg-white/10"
            title="Download"
          >
            <Download className="h-4 w-4" />
          </button>
          {onTrash && (
            <button
              onClick={() => onTrash(file)}
              className="rounded-lg p-2 text-slate-400 hover:bg-rose-500/15 hover:text-rose-400"
              title="Move to Trash"
            >
              <Trash2 className="h-4 w-4" />
            </button>
          )}
        </div>
      </motion.div>
    );
  }

  return (
    <motion.div
      layout
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      whileHover={{ y: -2 }}
      onClick={handleOpen}
      className="glass-card group flex cursor-pointer flex-col justify-between p-4 transition hover:border-violet-500/40"
    >
      <div>
        <div className="flex items-start justify-between gap-2">
          <div className={`flex h-11 w-11 items-center justify-center rounded-xl bg-gradient-to-br ${meta.iconBg}`}>
            <Icon className="h-5 w-5" />
          </div>
          <div className="flex items-center gap-1" onClick={(e) => e.stopPropagation()}>
            {onTogglePin && (
              <button
                onClick={() => onTogglePin(file)}
                className={`rounded-lg p-1.5 transition ${
                  file.is_pinned
                    ? 'bg-violet-500/15 text-violet-400'
                    : 'text-slate-400 opacity-0 group-hover:opacity-100 hover:bg-white/10'
                }`}
                title="Pin"
              >
                <Pin className="h-3.5 w-3.5" />
              </button>
            )}
            {onToggleFavorite && (
              <button
                onClick={() => onToggleFavorite(file)}
                className={`rounded-lg p-1.5 transition ${
                  file.is_favorite
                    ? 'text-amber-400'
                    : 'text-slate-400 opacity-0 group-hover:opacity-100 hover:bg-white/10'
                }`}
                title="Favorite"
              >
                <Star className={`h-3.5 w-3.5 ${file.is_favorite ? 'fill-amber-400' : ''}`} />
              </button>
            )}
          </div>
        </div>

        <h3 className="mt-3 truncate text-sm font-semibold text-slate-900 dark:text-white" title={file.name}>
          {file.name}
        </h3>
        <p className="mt-1 line-clamp-2 min-h-[2rem] text-xs text-slate-500 dark:text-slate-400">
          {file.description || 'No description added'}
        </p>
      </div>

      <div className="mt-4 pt-3 border-t border-slate-200/70 dark:border-white/[0.07]">
        <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
          <span className="truncate font-medium text-violet-600 dark:text-violet-400">
            {file.category_name}
          </span>
          <span className="font-mono uppercase">{file.extension}</span>
        </div>
        <div className="mt-1.5 flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
          <span className="inline-flex items-center gap-1">
            <Calendar className="h-3 w-3" /> {formatShortDate(file.entry_date)}
          </span>
          <span>{formatBytes(file.size)}</span>
        </div>
      </div>
    </motion.div>
  );
}
