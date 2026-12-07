import React, { useEffect, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  Calendar,
  CheckCircle2,
  File as FileIcon,
  Folder,
  Pin,
  ShieldCheck,
  Star,
  Trash2,
  UploadCloud,
} from 'lucide-react';
import { api, uploadFilesWithProgress } from '../api/client';
import { useVault } from '../context/VaultContext';
import { formatBytes, getLocalDateStr } from '../utils/format';

export default function UploadPage() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { pushToast } = useVault();
  const fileInputRef = useRef(null);

  const [selectedFiles, setSelectedFiles] = useState([]);
  const [dragActive, setDragActive] = useState(false);
  const [categories, setCategories] = useState([]);

  // Metadata fields
  const [entryDate, setEntryDate] = useState(
    searchParams.get('date') || getLocalDateStr()
  );
  const [categoryId, setCategoryId] = useState(searchParams.get('category_id') || '');
  const [description, setDescription] = useState('');
  const [notes, setNotes] = useState('');
  const [tags, setTags] = useState('');
  const [isFavorite, setIsFavorite] = useState(false);
  const [isPinned, setIsPinned] = useState(false);

  // Upload progress
  const [uploading, setUploading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [uploadedResult, setUploadedResult] = useState([]);

  useEffect(() => {
    api.getCategories().then((r) => setCategories(r.categories || [])).catch(() => {});
  }, []);

  const addFiles = (fileList) => {
    const incoming = Array.from(fileList || []);
    if (!incoming.length) return;
    setSelectedFiles((prev) => {
      const existingNames = new Set(prev.map((f) => `${f.name}-${f.size}`));
      const unique = incoming.filter((f) => !existingNames.has(`${f.name}-${f.size}`));
      return [...prev, ...unique];
    });
  };

  const removeQueuedFile = (idx) => {
    setSelectedFiles((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleDrop = (e) => {
    e.preventDefault();
    setDragActive(false);
    addFiles(e.dataTransfer.files);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!selectedFiles.length) {
      return pushToast('Please select at least one file to upload.', 'warning');
    }

    setUploading(true);
    setProgress(0);
    try {
      const fd = new FormData();
      selectedFiles.forEach((f) => fd.append('files', f));
      fd.append('entry_date', entryDate);
      if (categoryId) fd.append('category_id', categoryId);
      fd.append('description', description);
      fd.append('notes', notes);
      fd.append('tags', tags);
      fd.append('is_favorite', String(isFavorite));
      fd.append('is_pinned', String(isPinned));

      const res = await uploadFilesWithProgress(fd, (pct) => setProgress(pct));
      setUploadedResult(res.files || []);
      setSelectedFiles([]);
      setDescription('');
      setNotes('');
      setTags('');
      pushToast(`Encrypted & saved ${res.count} file(s) to vault!`, 'success');
    } catch (err) {
      pushToast(err.message || 'Upload failed', 'error');
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold text-slate-900 dark:text-white">
          Upload to Secret Vault
        </h1>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Files are encrypted with AES-256-GCM at rest and logged into your date-based digital diary
        </p>
      </div>

      <form onSubmit={handleSubmit} className="space-y-6">
        {/* Dropzone */}
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setDragActive(true);
          }}
          onDragLeave={() => setDragActive(false)}
          onDrop={handleDrop}
          onClick={() => fileInputRef.current?.click()}
          className={`glass-card flex cursor-pointer flex-col items-center justify-center border-2 border-dashed p-10 text-center transition ${
            dragActive
              ? 'border-violet-500 bg-violet-500/10 shadow-glow'
              : 'border-slate-300 hover:border-violet-400 dark:border-white/15 dark:hover:border-violet-400/60'
          }`}
        >
          <input
            ref={fileInputRef}
            type="file"
            multiple
            className="hidden"
            onChange={(e) => addFiles(e.target.files)}
          />
          <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-violet-600/20 to-blue-600/20 text-violet-400">
            <UploadCloud className="h-7 w-7" />
          </div>
          <p className="mt-3 text-base font-bold text-slate-900 dark:text-white">
            Drag & drop files here, or click to browse
          </p>
          <p className="mt-1 max-w-lg text-xs text-slate-500 dark:text-slate-400">
            Supports PDF, Word, Excel, PowerPoint, Images (JPG, PNG, WEBP), Videos (MP4, MOV), Audio (MP3, WAV), ZIP, TXT & more
          </p>
        </div>

        {/* Queued Files */}
        {selectedFiles.length > 0 && (
          <div className="glass-card p-4 space-y-2.5">
            <div className="flex items-center justify-between text-xs font-semibold text-slate-600 dark:text-slate-300">
              <span>Selected Files ({selectedFiles.length})</span>
              <span>
                Total: {formatBytes(selectedFiles.reduce((acc, f) => acc + f.size, 0))}
              </span>
            </div>
            <div className="max-h-52 divide-y divide-slate-200/70 overflow-auto dark:divide-white/10">
              {selectedFiles.map((f, idx) => (
                <div key={`${f.name}-${idx}`} className="flex items-center justify-between py-2 text-sm">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <FileIcon className="h-4 w-4 shrink-0 text-violet-400" />
                    <span className="truncate font-medium text-slate-800 dark:text-slate-100">
                      {f.name}
                    </span>
                    <span className="shrink-0 text-xs text-slate-400">
                      ({formatBytes(f.size)})
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => removeQueuedFile(idx)}
                    className="rounded-lg p-1 text-slate-400 hover:bg-rose-500/15 hover:text-rose-400"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Diary Date, Category & Notes */}
        <div className="glass-card grid grid-cols-1 gap-4 p-5 sm:grid-cols-2">
          <div>
            <label className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-300">
              <Calendar className="h-3.5 w-3.5 text-violet-500" />
              Diary Entry Date
            </label>
            <input
              type="date"
              value={entryDate}
              onChange={(e) => setEntryDate(e.target.value)}
              className="vault-input"
              required
            />
            <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
              Attach this upload to today or any past/future calendar date
            </p>
          </div>

          <div>
            <label className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-300">
              <Folder className="h-3.5 w-3.5 text-blue-500" />
              Category / Folder
            </label>
            <select
              value={categoryId}
              onChange={(e) => setCategoryId(e.target.value)}
              className="vault-input"
            >
              <option value="">Auto-detect folder by file type</option>
              {categories.map((cat) => (
                <option key={cat.id} value={cat.id}>
                  {cat.name}
                </option>
              ))}
            </select>
          </div>

          <div className="sm:col-span-2">
            <label className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-300">
              Short Description
            </label>
            <input
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="e.g. Semester transcript, passport scan, family trip video..."
              className="vault-input"
            />
          </div>

          <div className="sm:col-span-2">
            <label className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-300">
              Personal Diary Notes
            </label>
            <textarea
              rows={3}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Write personal memories, context, or private notes about this entry..."
              className="vault-input"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-300">
              Tags (comma separated)
            </label>
            <input
              type="text"
              value={tags}
              onChange={(e) => setTags(e.target.value)}
              placeholder="e.g. college, 2026, official"
              className="vault-input"
            />
          </div>

          <div className="flex items-end gap-3 pb-1">
            <button
              type="button"
              onClick={() => setIsFavorite((v) => !v)}
              className={`flex flex-1 items-center justify-center gap-2 rounded-xl border px-3 py-2.5 text-xs font-semibold transition ${
                isFavorite
                  ? 'border-amber-500/40 bg-amber-500/15 text-amber-400'
                  : 'border-slate-300/80 text-slate-500 dark:border-white/10 dark:text-slate-400'
              }`}
            >
              <Star className={`h-4 w-4 ${isFavorite ? 'fill-amber-400' : ''}`} />
              Favorite
            </button>
            <button
              type="button"
              onClick={() => setIsPinned((v) => !v)}
              className={`flex flex-1 items-center justify-center gap-2 rounded-xl border px-3 py-2.5 text-xs font-semibold transition ${
                isPinned
                  ? 'border-violet-500/40 bg-violet-500/15 text-violet-400'
                  : 'border-slate-300/80 text-slate-500 dark:border-white/10 dark:text-slate-400'
              }`}
            >
              <Pin className="h-4 w-4" />
              Pin to Dashboard
            </button>
          </div>
        </div>

        {/* Progress Bar */}
        {uploading && (
          <div className="glass-card p-4">
            <div className="flex items-center justify-between text-xs font-semibold">
              <span className="text-violet-400">Encrypting & Uploading...</span>
              <span className="font-mono">{progress}%</span>
            </div>
            <div className="mt-2 h-2.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-white/10">
              <div
                style={{ width: `${progress}%` }}
                className="h-full rounded-full bg-gradient-to-r from-violet-600 via-indigo-500 to-cyan-400 transition-all duration-150"
              />
            </div>
          </div>
        )}

        <div className="flex items-center justify-between">
          <span className="inline-flex items-center gap-1.5 text-xs text-emerald-500">
            <ShieldCheck className="h-4 w-4" /> Encrypted before resting on disk
          </span>
          <button
            type="submit"
            disabled={uploading || selectedFiles.length === 0}
            className="vault-btn-primary px-6 py-3"
          >
            <UploadCloud className="h-4 w-4" />
            {uploading ? `Uploading (${progress}%)` : 'Encrypt & Save Files'}
          </button>
        </div>
      </form>

      {/* Recently Completed Uploads */}
      {uploadedResult.length > 0 && (
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          className="glass-card border-emerald-500/30 p-5"
        >
          <div className="flex items-center justify-between">
            <h3 className="flex items-center gap-2 text-sm font-bold text-emerald-400">
              <CheckCircle2 className="h-4 w-4" />
              Saved to Vault ({uploadedResult.length})
            </h3>
            <button
              onClick={() => navigate('/calendar')}
              className="text-xs font-semibold text-violet-400 hover:underline"
            >
              View in Diary Calendar →
            </button>
          </div>
          <div className="mt-3 space-y-2">
            {uploadedResult.map((f) => (
              <div
                key={f.id}
                onClick={() => navigate(`/files/${f.id}`)}
                className="glass-panel flex cursor-pointer items-center justify-between px-3.5 py-2 text-sm hover:border-violet-500/40"
              >
                <span className="truncate font-medium">{f.name}</span>
                <span className="text-xs text-slate-400">
                  {f.entry_date} • {formatBytes(f.size)}
                </span>
              </div>
            ))}
          </div>
        </motion.div>
      )}
    </div>
  );
}
