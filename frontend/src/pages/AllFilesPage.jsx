import React, { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  ArrowDownUp,
  Calendar,
  Filter,
  LayoutGrid,
  List,
  Search,
  Star,
  UploadCloud,
  X,
} from 'lucide-react';
import { api } from '../api/client';
import { useVault } from '../context/VaultContext';
import { getLocalDateStr } from '../utils/format';
import FileCard from '../components/FileCard';

const DATE_PRESETS = [
  { id: '', label: 'All Dates' },
  { id: 'today', label: 'Today' },
  { id: 'yesterday', label: 'Yesterday' },
  { id: 'last7', label: 'Last 7 Days' },
  { id: 'last30', label: 'Last 30 Days' },
  { id: 'custom', label: 'Custom Range' },
];

export default function AllFilesPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();
  const { pushToast } = useVault();

  const [files, setFiles] = useState([]);
  const [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(true);
  const [viewMode, setViewMode] = useState('grid');

  // Filters
  const [q, setQ] = useState(searchParams.get('q') || '');
  const [categoryId, setCategoryId] = useState(searchParams.get('category_id') || '');
  const [fileGroup, setFileGroup] = useState(searchParams.get('file_group') || '');
  const [extension, setExtension] = useState('');
  const [datePreset, setDatePreset] = useState('');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [favoritesOnly, setFavoritesOnly] = useState(searchParams.get('favorites') === '1');
  const [sortBy, setSortBy] = useState('entry_date');
  const [sortDir, setSortDir] = useState('desc');

  useEffect(() => {
    setQ(searchParams.get('q') || '');
    if (searchParams.get('category_id')) setCategoryId(searchParams.get('category_id'));
    if (searchParams.get('file_group')) setFileGroup(searchParams.get('file_group'));
  }, [searchParams]);

  useEffect(() => {
    api.getCategories().then((r) => setCategories(r.categories || [])).catch(() => {});
  }, []);

  const fetchFiles = async () => {
    setLoading(true);
    try {
      const params = {
        q: q.trim(),
        category_id: categoryId,
        file_group: fileGroup,
        extension: extension.trim(),
        local_today: getLocalDateStr(),
        favorites_only: favoritesOnly ? 'true' : '',
        sort_by: sortBy,
        sort_dir: sortDir,
      };
      if (datePreset && datePreset !== 'custom') {
        params.date_preset = datePreset;
      } else if (datePreset === 'custom') {
        params.date_from = dateFrom;
        params.date_to = dateTo;
      }
      const res = await api.getFiles(params);
      setFiles(res.files || []);
    } catch (err) {
      pushToast(err.message || 'Failed to load files', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const t = setTimeout(fetchFiles, 180);
    return () => clearTimeout(t);
  }, [q, categoryId, fileGroup, extension, datePreset, dateFrom, dateTo, favoritesOnly, sortBy, sortDir]);

  const clearFilters = () => {
    setQ('');
    setCategoryId('');
    setFileGroup('');
    setExtension('');
    setDatePreset('');
    setDateFrom('');
    setDateTo('');
    setFavoritesOnly(false);
    setSearchParams({});
  };

  const handleToggleFavorite = async (file) => {
    await api.updateFile(file.id, { is_favorite: !file.is_favorite });
    fetchFiles();
  };

  const handleTogglePin = async (file) => {
    await api.updateFile(file.id, { is_pinned: !file.is_pinned });
    fetchFiles();
  };

  const handleTrash = async (file) => {
    await api.trashFile(file.id);
    pushToast(`Moved "${file.name}" to Trash`, 'info');
    fetchFiles();
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900 dark:text-white">
            All Vault Files
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Search, filter by date or category, preview, and manage your encrypted files
          </p>
        </div>
        <div className="flex items-center gap-2">
          <div className="flex rounded-xl border border-slate-200 bg-white/70 p-1 dark:border-white/10 dark:bg-white/[0.04]">
            <button
              onClick={() => setViewMode('grid')}
              className={`rounded-lg p-1.5 ${viewMode === 'grid' ? 'bg-violet-600 text-white' : 'text-slate-400'}`}
              title="Grid View"
            >
              <LayoutGrid className="h-4 w-4" />
            </button>
            <button
              onClick={() => setViewMode('list')}
              className={`rounded-lg p-1.5 ${viewMode === 'list' ? 'bg-violet-600 text-white' : 'text-slate-400'}`}
              title="List View"
            >
              <List className="h-4 w-4" />
            </button>
          </div>
          <button onClick={() => navigate('/upload')} className="vault-btn-primary">
            <UploadCloud className="h-4 w-4" /> Upload
          </button>
        </div>
      </div>

      {/* Search & Filter Panel */}
      <div className="glass-card space-y-4 p-4 sm:p-5">
        <div className="grid grid-cols-1 gap-3 md:grid-cols-12">
          <div className="relative md:col-span-5">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Search by file name, description, notes, date, format..."
              className="vault-input pl-10"
            />
          </div>

          <div className="md:col-span-3">
            <select
              value={categoryId}
              onChange={(e) => setCategoryId(e.target.value)}
              className="vault-input"
            >
              <option value="">All Categories</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>

          <div className="md:col-span-2">
            <select
              value={fileGroup}
              onChange={(e) => setFileGroup(e.target.value)}
              className="vault-input"
            >
              <option value="">All Types</option>
              <option value="document">Documents</option>
              <option value="image">Images</option>
              <option value="video">Videos</option>
              <option value="audio">Audio</option>
              <option value="archive">Archives</option>
              <option value="other">Others</option>
            </select>
          </div>

          <div className="md:col-span-2">
            <input
              type="text"
              value={extension}
              onChange={(e) => setExtension(e.target.value)}
              placeholder="Format (e.g. pdf)"
              className="vault-input"
            />
          </div>
        </div>

        {/* Date Presets & Sorting */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <Calendar className="mr-1 h-4 w-4 text-violet-500" />
            {DATE_PRESETS.map((preset) => (
              <button
                key={preset.id}
                onClick={() => setDatePreset(preset.id)}
                className={`rounded-lg px-2.5 py-1 text-xs font-medium transition ${
                  datePreset === preset.id
                    ? 'bg-violet-600 text-white shadow'
                    : 'bg-slate-200/60 text-slate-600 hover:bg-slate-200 dark:bg-white/[0.06] dark:text-slate-300 dark:hover:bg-white/10'
                }`}
              >
                {preset.label}
              </button>
            ))}

            <button
              onClick={() => setFavoritesOnly((f) => !f)}
              className={`ml-1 inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-medium transition ${
                favoritesOnly
                  ? 'bg-amber-500/20 text-amber-400 border border-amber-500/40'
                  : 'bg-slate-200/60 text-slate-600 dark:bg-white/[0.06] dark:text-slate-300'
              }`}
            >
              <Star className={`h-3 w-3 ${favoritesOnly ? 'fill-amber-400' : ''}`} />
              Favorites
            </button>
          </div>

          <div className="flex items-center gap-2">
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value)}
              className="rounded-lg border border-slate-200 bg-white/80 px-2.5 py-1.5 text-xs dark:border-white/10 dark:bg-white/[0.05] dark:text-slate-200"
            >
              <option value="entry_date">Sort: Diary Date</option>
              <option value="upload_date">Sort: Upload Time</option>
              <option value="name">Sort: Name</option>
              <option value="size">Sort: Size</option>
              <option value="type">Sort: File Format</option>
            </select>
            <button
              onClick={() => setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'))}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white/80 px-2.5 py-1.5 text-xs font-medium dark:border-white/10 dark:bg-white/[0.05] dark:text-slate-200"
              title="Toggle sort direction"
            >
              <ArrowDownUp className="h-3.5 w-3.5" />
              {sortDir.toUpperCase()}
            </button>
            {(q || categoryId || fileGroup || extension || datePreset || favoritesOnly) && (
              <button
                onClick={clearFilters}
                className="inline-flex items-center gap-1 rounded-lg px-2 py-1.5 text-xs text-rose-400 hover:bg-rose-500/10"
              >
                <X className="h-3.5 w-3.5" /> Reset
              </button>
            )}
          </div>
        </div>

        {datePreset === 'custom' && (
          <div className="flex flex-wrap items-center gap-3 pt-2 border-t border-slate-200/60 dark:border-white/10">
            <label className="text-xs text-slate-500">From:</label>
            <input
              type="date"
              value={dateFrom}
              onChange={(e) => setDateFrom(e.target.value)}
              className="vault-input !w-auto !py-1.5 text-xs"
            />
            <label className="text-xs text-slate-500">To:</label>
            <input
              type="date"
              value={dateTo}
              onChange={(e) => setDateTo(e.target.value)}
              className="vault-input !w-auto !py-1.5 text-xs"
            />
          </div>
        )}
      </div>

      {/* Results */}
      {loading ? (
        <div className="flex justify-center py-16">
          <div className="h-8 w-8 animate-spin rounded-full border-2 border-violet-500 border-t-transparent" />
        </div>
      ) : files.length === 0 ? (
        <div className="glass-card flex flex-col items-center justify-center py-16 text-center">
          <Filter className="h-10 w-10 text-slate-400" />
          <p className="mt-3 text-base font-bold text-slate-900 dark:text-white">
            No matching files found
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Try adjusting your search query, date filter, or upload new files.
          </p>
        </div>
      ) : (
        <div
          className={
            viewMode === 'grid'
              ? 'grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4'
              : 'space-y-2.5'
          }
        >
          {files.map((file) => (
            <FileCard
              key={file.id}
              file={file}
              viewMode={viewMode}
              onToggleFavorite={handleToggleFavorite}
              onTogglePin={handleTogglePin}
              onTrash={handleTrash}
            />
          ))}
        </div>
      )}
    </div>
  );
}
