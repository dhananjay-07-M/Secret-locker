import React, { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  Calendar,
  Clock,
  Download,
  Edit3,
  FileType,
  Folder,
  HardDrive,
  Pin,
  Save,
  ShieldCheck,
  Star,
  Trash2,
  X,
} from 'lucide-react';
import { api, downloadProtectedFile } from '../api/client';
import { useVault } from '../context/VaultContext';
import { formatBytes, formatDisplayDate } from '../utils/format';
import FilePreview from '../components/FilePreview';

export default function FileDetailsPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { pushToast } = useVault();

  const [file, setFile] = useState(null);
  const [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState(false);

  // Edit state
  const [name, setName] = useState('');
  const [entryDate, setEntryDate] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [description, setDescription] = useState('');
  const [notes, setNotes] = useState('');
  const [tags, setTags] = useState('');
  const [saving, setSaving] = useState(false);

  const loadData = async () => {
    setLoading(true);
    try {
      const [fileRes, catsRes] = await Promise.all([
        api.getFile(id, true),
        api.getCategories(),
      ]);
      const f = fileRes.file;
      setFile(f);
      setCategories(catsRes.categories || []);
      setName(f.name || '');
      setEntryDate(f.entry_date || '');
      setCategoryId(f.category_id || '');
      setDescription(f.description || '');
      setNotes(f.notes || '');
      setTags((f.tags || []).join(', '));
    } catch (err) {
      pushToast(err.message || 'File not found', 'error');
      navigate('/files');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [id]);

  const handleSaveEdit = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await api.updateFile(id, {
        name: name.trim(),
        entry_date: entryDate,
        category_id: categoryId,
        description,
        notes,
        tags: tags.split(',').map((t) => t.trim()).filter(Boolean),
      });
      setFile((prev) => ({ ...prev, ...res.file }));
      setEditing(false);
      pushToast('File details updated!', 'success');
    } catch (err) {
      pushToast(err.message || 'Update failed', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleToggleFavorite = async () => {
    const res = await api.updateFile(id, { is_favorite: !file.is_favorite });
    setFile((prev) => ({ ...prev, ...res.file }));
  };

  const handleTogglePin = async () => {
    const res = await api.updateFile(id, { is_pinned: !file.is_pinned });
    setFile((prev) => ({ ...prev, ...res.file }));
  };

  const handleTrash = async () => {
    await api.trashFile(id);
    pushToast(`Moved "${file.name}" to Trash`, 'info');
    navigate('/files');
  };

  const handlePermanentDelete = async () => {
    if (!window.confirm(`Permanently delete "${file.name}" from encrypted storage?`)) return;
    await api.deleteFilePermanently(id);
    pushToast(`Permanently deleted "${file.name}"`, 'warning');
    navigate('/files');
  };

  if (loading || !file) {
    return (
      <div className="flex justify-center py-24">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-violet-500 border-t-transparent" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Top Action Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          onClick={() => navigate(-1)}
          className="vault-btn-ghost !px-3 !py-2 text-xs"
        >
          <ArrowLeft className="h-4 w-4" /> Back
        </button>

        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={handleToggleFavorite}
            className={`vault-btn-ghost !px-3 !py-2 text-xs ${
              file.is_favorite ? '!border-amber-500/40 !text-amber-400' : ''
            }`}
          >
            <Star className={`h-4 w-4 ${file.is_favorite ? 'fill-amber-400' : ''}`} />
            {file.is_favorite ? 'Favorited' : 'Favorite'}
          </button>
          <button
            onClick={handleTogglePin}
            className={`vault-btn-ghost !px-3 !py-2 text-xs ${
              file.is_pinned ? '!border-violet-500/40 !text-violet-400' : ''
            }`}
          >
            <Pin className="h-4 w-4" />
            {file.is_pinned ? 'Pinned' : 'Pin'}
          </button>
          <button
            onClick={() => setEditing((v) => !v)}
            className="vault-btn-ghost !px-3 !py-2 text-xs"
          >
            {editing ? <X className="h-4 w-4" /> : <Edit3 className="h-4 w-4" />}
            {editing ? 'Cancel Edit' : 'Edit'}
          </button>
          <button
            onClick={() => downloadProtectedFile(file.id, file.name)}
            className="vault-btn-primary !px-4 !py-2 text-xs"
          >
            <Download className="h-4 w-4" /> Download
          </button>
          <button
            onClick={handleTrash}
            className="inline-flex items-center gap-1.5 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs font-semibold text-rose-400 hover:bg-rose-500/20"
          >
            <Trash2 className="h-4 w-4" /> Trash
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        {/* Preview Pane */}
        <div className="xl:col-span-8">
          <FilePreview file={file} />
        </div>

        {/* Metadata / Edit Pane */}
        <div className="glass-card p-5 space-y-5 xl:col-span-4 h-fit">
          {editing ? (
            <form onSubmit={handleSaveEdit} className="space-y-4">
              <h2 className="text-base font-bold text-slate-900 dark:text-white">
                Edit File Details
              </h2>
              <div>
                <label className="mb-1 block text-xs text-slate-500">File Name</label>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="vault-input"
                  required
                />
              </div>
              <div>
                <label className="mb-1 block text-xs text-slate-500">Selected Diary Date</label>
                <input
                  type="date"
                  value={entryDate}
                  onChange={(e) => setEntryDate(e.target.value)}
                  className="vault-input"
                  required
                />
              </div>
              <div>
                <label className="mb-1 block text-xs text-slate-500">Category / Folder</label>
                <select
                  value={categoryId}
                  onChange={(e) => setCategoryId(e.target.value)}
                  className="vault-input"
                >
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs text-slate-500">Description</label>
                <input
                  type="text"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  className="vault-input"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs text-slate-500">Personal Notes</label>
                <textarea
                  rows={4}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  className="vault-input"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs text-slate-500">Tags</label>
                <input
                  type="text"
                  value={tags}
                  onChange={(e) => setTags(e.target.value)}
                  placeholder="tag1, tag2"
                  className="vault-input"
                />
              </div>
              <button type="submit" disabled={saving} className="vault-btn-primary w-full">
                <Save className="h-4 w-4" />
                {saving ? 'Saving...' : 'Save Changes'}
              </button>
            </form>
          ) : (
            <>
              <div>
                <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-400">
                  <ShieldCheck className="h-3.5 w-3.5" /> Encrypted Vault Object
                </span>
                <h1 className="mt-2.5 break-words text-lg font-extrabold text-slate-900 dark:text-white">
                  {file.name}
                </h1>
                {file.description && (
                  <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">
                    {file.description}
                  </p>
                )}
              </div>

              <div className="space-y-3 border-t border-slate-200/70 pt-4 text-xs dark:border-white/10">
                <div className="flex items-center justify-between">
                  <span className="flex items-center gap-1.5 text-slate-500 dark:text-slate-400">
                    <Calendar className="h-3.5 w-3.5 text-violet-400" /> Selected Diary Date
                  </span>
                  <span className="font-semibold text-slate-900 dark:text-white">
                    {formatDisplayDate(file.entry_date)}
                  </span>
                </div>

                <div className="flex items-center justify-between">
                  <span className="flex items-center gap-1.5 text-slate-500 dark:text-slate-400">
                    <Clock className="h-3.5 w-3.5 text-blue-400" /> Original Upload
                  </span>
                  <span className="font-mono text-slate-700 dark:text-slate-300">
                    {file.upload_date} {file.upload_time}
                  </span>
                </div>

                <div className="flex items-center justify-between">
                  <span className="flex items-center gap-1.5 text-slate-500 dark:text-slate-400">
                    <Folder className="h-3.5 w-3.5 text-cyan-400" /> Category
                  </span>
                  <span className="font-semibold text-violet-500 dark:text-violet-300">
                    {file.category_name}
                  </span>
                </div>

                <div className="flex items-center justify-between">
                  <span className="flex items-center gap-1.5 text-slate-500 dark:text-slate-400">
                    <HardDrive className="h-3.5 w-3.5 text-emerald-400" /> File Size
                  </span>
                  <span className="font-mono text-slate-800 dark:text-slate-200">
                    {formatBytes(file.size)}
                  </span>
                </div>

                <div className="flex items-center justify-between">
                  <span className="flex items-center gap-1.5 text-slate-500 dark:text-slate-400">
                    <FileType className="h-3.5 w-3.5 text-amber-400" /> Format
                  </span>
                  <span className="font-mono uppercase text-slate-800 dark:text-slate-200">
                    .{file.extension} ({file.mime_type})
                  </span>
                </div>
              </div>

              {file.notes && (
                <div className="border-t border-slate-200/70 pt-4 dark:border-white/10">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    Personal Diary Notes
                  </h3>
                  <p className="mt-2 whitespace-pre-wrap rounded-xl bg-slate-100/70 p-3 text-xs leading-relaxed text-slate-700 dark:bg-white/[0.04] dark:text-slate-300">
                    {file.notes}
                  </p>
                </div>
              )}

              {file.tags?.length > 0 && (
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {file.tags.map((tag) => (
                    <span
                      key={tag}
                      className="rounded-lg border border-violet-500/25 bg-violet-500/10 px-2 py-0.5 text-[11px] text-violet-400"
                    >
                      #{tag}
                    </span>
                  ))}
                </div>
              )}

              <div className="border-t border-slate-200/70 pt-4 dark:border-white/10">
                <p className="text-[10px] font-mono text-slate-400 break-all">
                  SHA-256: {file.sha256}
                </p>
                <button
                  onClick={handlePermanentDelete}
                  className="mt-3 text-xs font-semibold text-rose-400 hover:underline"
                >
                  Permanently Delete File
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
