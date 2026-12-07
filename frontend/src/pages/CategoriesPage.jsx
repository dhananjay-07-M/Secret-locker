import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  ArrowRight,
  Folder,
  FolderPlus,
  Pin,
  Plus,
  RotateCcw,
  StickyNote,
  Trash2,
} from 'lucide-react';
import { api } from '../api/client';
import { useVault } from '../context/VaultContext';
import { formatBytes, formatShortDate, getLocalDateStr } from '../utils/format';
import FileCard from '../components/FileCard';

const FOLDER_COLORS = [
  '#6366F1', '#8B5CF6', '#EC4899', '#3B82F6', '#06B6D4', '#10B981', '#F59E0B', '#EF4444',
];

export default function CategoriesPage() {
  const navigate = useNavigate();
  const { pushToast } = useVault();

  const [tab, setTab] = useState('folders'); // 'folders' | 'notes' | 'trash'
  const [categories, setCategories] = useState([]);
  const [selectedCat, setSelectedCat] = useState(null);
  const [catFiles, setCatFiles] = useState([]);
  const [trashedFiles, setTrashedFiles] = useState([]);
  const [notes, setNotes] = useState([]);

  // New Custom Folder modal/inline
  const [showNewFolder, setShowNewFolder] = useState(false);
  const [newFolderName, setNewFolderName] = useState('');
  const [newFolderDesc, setNewFolderDesc] = useState('');
  const [newFolderColor, setNewFolderColor] = useState('#6366F1');

  // New Note form
  const [noteTitle, setNoteTitle] = useState('');
  const [noteContent, setNoteContent] = useState('');
  const [noteDate, setNoteDate] = useState(getLocalDateStr());

  const loadCategories = async () => {
    const res = await api.getCategories();
    setCategories(res.categories || []);
  };

  const loadTrash = async () => {
    const res = await api.getFiles({ trashed: 'true' });
    setTrashedFiles(res.files || []);
  };

  const loadNotes = async () => {
    const res = await api.getNotes();
    setNotes(res.notes || []);
  };

  useEffect(() => {
    loadCategories();
    loadTrash();
    loadNotes();
  }, []);

  const openCategory = async (cat) => {
    setSelectedCat(cat);
    const res = await api.getFiles({ category_id: cat.id });
    setCatFiles(res.files || []);
  };

  const handleCreateFolder = async (e) => {
    e.preventDefault();
    if (!newFolderName.trim()) return;
    try {
      await api.createCategory({
        name: newFolderName.trim(),
        description: newFolderDesc.trim(),
        color: newFolderColor,
      });
      setNewFolderName('');
      setNewFolderDesc('');
      setShowNewFolder(false);
      pushToast('Custom folder created!', 'success');
      loadCategories();
    } catch (err) {
      pushToast(err.message || 'Failed to create folder', 'error');
    }
  };

  const handleDeleteFolder = async (e, cat) => {
    e.stopPropagation();
    if (!window.confirm(`Delete custom folder "${cat.name}"? Its files will be safely moved to Others.`)) {
      return;
    }
    try {
      await api.deleteCategory(cat.id);
      if (selectedCat?.id === cat.id) setSelectedCat(null);
      pushToast(`Deleted "${cat.name}". Files moved to Others.`, 'info');
      loadCategories();
    } catch (err) {
      pushToast(err.message, 'error');
    }
  };

  const handleMoveFileCategory = async (fileId, targetCatId) => {
    await api.updateFile(fileId, { category_id: targetCatId });
    pushToast('File moved to selected folder', 'success');
    loadCategories();
    if (selectedCat) openCategory(selectedCat);
  };

  const handleRestore = async (file) => {
    await api.restoreFile(file.id);
    pushToast(`Restored "${file.name}"`, 'success');
    loadTrash();
    loadCategories();
  };

  const handlePermanentDelete = async (file) => {
    if (!window.confirm(`Permanently delete "${file.name}"? This cannot be undone.`)) return;
    await api.deleteFilePermanently(file.id);
    pushToast(`Permanently deleted "${file.name}"`, 'warning');
    loadTrash();
  };

  const handleEmptyTrash = async () => {
    if (!window.confirm('Permanently delete ALL files in Trash? This cannot be undone.')) return;
    const res = await api.emptyTrash();
    pushToast(`Emptied Trash (${res.deleted_count} file(s) deleted)`, 'warning');
    loadTrash();
  };

  const handleCreateNote = async (e) => {
    e.preventDefault();
    if (!noteTitle.trim()) return;
    await api.createNote({
      title: noteTitle.trim(),
      content: noteContent,
      entry_date: noteDate,
    });
    setNoteTitle('');
    setNoteContent('');
    pushToast('Private note saved!', 'success');
    loadNotes();
  };

  const handleTogglePinNote = async (note) => {
    await api.updateNote(note.id, { is_pinned: !note.is_pinned });
    loadNotes();
  };

  const handleDeleteNote = async (note) => {
    await api.deleteNote(note.id);
    pushToast('Note deleted', 'info');
    loadNotes();
  };

  return (
    <div className="space-y-6">
      {/* Header & Tabs */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900 dark:text-white">
            Categories, Private Notes & Trash
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Organize collections, create custom folders, write private diary notes, or restore trashed files
          </p>
        </div>

        <div className="flex flex-wrap gap-1.5 rounded-xl border border-slate-200 bg-white/70 p-1 dark:border-white/10 dark:bg-white/[0.04]">
          <button
            onClick={() => setTab('folders')}
            className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${
              tab === 'folders' ? 'bg-violet-600 text-white' : 'text-slate-500 dark:text-slate-300'
            }`}
          >
            Folders ({categories.length})
          </button>
          <button
            onClick={() => setTab('notes')}
            className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${
              tab === 'notes' ? 'bg-violet-600 text-white' : 'text-slate-500 dark:text-slate-300'
            }`}
          >
            Private Notes ({notes.length})
          </button>
          <button
            onClick={() => setTab('trash')}
            className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${
              tab === 'trash' ? 'bg-rose-600 text-white' : 'text-slate-500 dark:text-slate-300'
            }`}
          >
            Trash ({trashedFiles.length})
          </button>
        </div>
      </div>

      {/* FOLDERS TAB */}
      {tab === 'folders' && (
        <div className="space-y-6">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Vault Collections
            </h2>
            <button
              onClick={() => setShowNewFolder((v) => !v)}
              className="vault-btn-primary !py-2 text-xs"
            >
              <FolderPlus className="h-4 w-4" /> New Custom Folder
            </button>
          </div>

          {showNewFolder && (
            <form onSubmit={handleCreateFolder} className="glass-card space-y-4 p-5">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                Create Custom Folder
              </h3>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <input
                  type="text"
                  value={newFolderName}
                  onChange={(e) => setNewFolderName(e.target.value)}
                  placeholder="Folder name (e.g. Travel, Medical)"
                  className="vault-input"
                  required
                />
                <input
                  type="text"
                  value={newFolderDesc}
                  onChange={(e) => setNewFolderDesc(e.target.value)}
                  placeholder="Short description (optional)"
                  className="vault-input"
                />
              </div>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <span className="text-xs text-slate-500">Color:</span>
                  {FOLDER_COLORS.map((c) => (
                    <button
                      type="button"
                      key={c}
                      onClick={() => setNewFolderColor(c)}
                      style={{ backgroundColor: c }}
                      className={`h-6 w-6 rounded-full transition ${
                        newFolderColor === c ? 'ring-2 ring-white scale-110' : 'opacity-70'
                      }`}
                    />
                  ))}
                </div>
                <div className="flex gap-2">
                  <button type="button" onClick={() => setShowNewFolder(false)} className="vault-btn-ghost text-xs">
                    Cancel
                  </button>
                  <button type="submit" className="vault-btn-primary text-xs">
                    Create Folder
                  </button>
                </div>
              </div>
            </form>
          )}

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
            {categories.map((cat) => {
              const isSelected = selectedCat?.id === cat.id;
              return (
                <motion.div
                  key={cat.id}
                  whileHover={{ y: -2 }}
                  onClick={() => openCategory(cat)}
                  className={`glass-card group cursor-pointer p-4 transition ${
                    isSelected ? 'border-violet-500 ring-1 ring-violet-500/40' : 'hover:border-violet-400/40'
                  }`}
                >
                  <div className="flex items-start justify-between">
                    <div
                      className="flex h-10 w-10 items-center justify-center rounded-xl"
                      style={{ backgroundColor: `${cat.color}25`, color: cat.color }}
                    >
                      <Folder className="h-5 w-5" />
                    </div>
                    {!cat.is_default && (
                      <button
                        onClick={(e) => handleDeleteFolder(e, cat)}
                        className="rounded-lg p-1 text-slate-400 opacity-0 group-hover:opacity-100 hover:text-rose-400"
                        title="Delete custom folder"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                  <h3 className="mt-3 truncate text-sm font-bold text-slate-900 dark:text-white">
                    {cat.name}
                  </h3>
                  <p className="mt-0.5 line-clamp-1 text-[11px] text-slate-500 dark:text-slate-400">
                    {cat.description || 'Custom collection'}
                  </p>
                  <div className="mt-3 flex items-center justify-between border-t border-slate-200/70 pt-2.5 text-[11px] text-slate-500 dark:border-white/10 dark:text-slate-400">
                    <span>{cat.file_count} file(s)</span>
                    <span>{formatBytes(cat.total_size)}</span>
                  </div>
                </motion.div>
              );
            })}
          </div>

          {/* Selected Folder Contents */}
          {selectedCat && (
            <div className="glass-card p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="text-lg font-extrabold text-slate-900 dark:text-white">
                    {selectedCat.name}
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {catFiles.length} file(s) • Click any file to preview or use dropdown to move between folders
                  </p>
                </div>
                <button
                  onClick={() => navigate(`/upload?category_id=${selectedCat.id}`)}
                  className="vault-btn-primary text-xs"
                >
                  <Plus className="h-3.5 w-3.5" /> Upload Here
                </button>
              </div>

              {catFiles.length === 0 ? (
                <p className="py-8 text-center text-xs text-slate-400">
                  This folder is currently empty.
                </p>
              ) : (
                <div className="space-y-2.5">
                  {catFiles.map((file) => (
                    <div key={file.id} className="flex flex-col gap-2 sm:flex-row sm:items-center">
                      <div className="flex-1">
                        <FileCard file={file} viewMode="list" />
                      </div>
                      <div className="flex items-center gap-1.5 sm:w-52">
                        <ArrowRight className="hidden h-3.5 w-3.5 text-slate-400 sm:block" />
                        <select
                          value={file.category_id}
                          onChange={(e) => handleMoveFileCategory(file.id, e.target.value)}
                          className="vault-input !py-2 text-xs"
                          title="Move to folder"
                        >
                          {categories.map((c) => (
                            <option key={c.id} value={c.id}>
                              Move to: {c.name}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* PRIVATE NOTES TAB */}
      {tab === 'notes' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <form onSubmit={handleCreateNote} className="glass-card space-y-4 p-5 lg:col-span-4 h-fit">
            <h2 className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
              <StickyNote className="h-4 w-4 text-amber-400" />
              Write Private Note
            </h2>
            <div>
              <label className="mb-1 block text-xs text-slate-500">Title</label>
              <input
                type="text"
                value={noteTitle}
                onChange={(e) => setNoteTitle(e.target.value)}
                placeholder="Note title..."
                className="vault-input"
                required
              />
            </div>
            <div>
              <label className="mb-1 block text-xs text-slate-500">Diary Date</label>
              <input
                type="date"
                value={noteDate}
                onChange={(e) => setNoteDate(e.target.value)}
                className="vault-input"
                required
              />
            </div>
            <div>
              <label className="mb-1 block text-xs text-slate-500">Private Content</label>
              <textarea
                rows={6}
                value={noteContent}
                onChange={(e) => setNoteContent(e.target.value)}
                placeholder="Write private thoughts, reminders, or secure notes..."
                className="vault-input"
              />
            </div>
            <button type="submit" className="vault-btn-primary w-full">
              <Plus className="h-4 w-4" /> Save Private Note
            </button>
          </form>

          <div className="space-y-3 lg:col-span-8">
            {notes.length === 0 ? (
              <div className="glass-card py-14 text-center text-sm text-slate-400">
                No private notes yet. Create one on the left!
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                {notes.map((n) => (
                  <div key={n.id} className="glass-card flex flex-col justify-between p-4">
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                          {n.title}
                        </h3>
                        <div className="flex items-center gap-1">
                          <button
                            onClick={() => handleTogglePinNote(n)}
                            className={`rounded p-1 ${n.is_pinned ? 'text-violet-400' : 'text-slate-400'}`}
                            title="Pin note"
                          >
                            <Pin className="h-3.5 w-3.5" />
                          </button>
                          <button
                            onClick={() => handleDeleteNote(n)}
                            className="rounded p-1 text-slate-400 hover:text-rose-400"
                            title="Delete note"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                      <p className="mt-2 whitespace-pre-wrap text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                        {n.content || '(No content)'}
                      </p>
                    </div>
                    <p className="mt-3 pt-2 border-t border-slate-200/60 text-[11px] text-slate-400 dark:border-white/10">
                      Diary Date: {formatShortDate(n.entry_date)}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TRASH TAB */}
      {tab === 'trash' && (
        <div className="glass-card p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-white">
                Trash Bin
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Restore files back to your vault or permanently erase them from encrypted storage
              </p>
            </div>
            {trashedFiles.length > 0 && (
              <button
                onClick={handleEmptyTrash}
                className="rounded-xl border border-rose-500/40 bg-rose-500/15 px-3.5 py-2 text-xs font-semibold text-rose-400 hover:bg-rose-500/25"
              >
                Empty Trash
              </button>
            )}
          </div>

          {trashedFiles.length === 0 ? (
            <p className="py-12 text-center text-sm text-slate-400">
              Trash is empty.
            </p>
          ) : (
            <div className="space-y-2.5">
              {trashedFiles.map((f) => (
                <div
                  key={f.id}
                  className="glass-panel flex flex-wrap items-center justify-between gap-3 px-4 py-3"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-slate-900 dark:text-white">
                      {f.name}
                    </p>
                    <p className="text-xs text-slate-400">
                      {f.category_name} • {formatBytes(f.size)} • {f.entry_date}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => handleRestore(f)}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3 py-1.5 text-xs font-semibold text-emerald-400 hover:bg-emerald-500/20"
                    >
                      <RotateCcw className="h-3.5 w-3.5" /> Restore
                    </button>
                    <button
                      onClick={() => handlePermanentDelete(f)}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-1.5 text-xs font-semibold text-rose-400 hover:bg-rose-500/20"
                    >
                      <Trash2 className="h-3.5 w-3.5" /> Delete Forever
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
