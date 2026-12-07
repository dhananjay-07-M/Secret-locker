import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Clock,
  Download,
  FileText,
  ListTree,
  Plus,
  StickyNote,
  Trash2,
  UploadCloud,
} from 'lucide-react';
import { api, downloadProtectedFile } from '../api/client';
import { useVault } from '../context/VaultContext';
import { formatBytes, formatDisplayDate, getLocalDateStr } from '../utils/format';
import { getFileIcon } from '../components/FileCard';

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export default function CalendarPage() {
  const navigate = useNavigate();
  const { pushToast } = useVault();

  const todayStr = getLocalDateStr();
  const [todayY, todayM] = todayStr.split('-').map(Number);

  const [year, setYear] = useState(todayY);
  const [month, setMonth] = useState(todayM); // 1..12
  const [selectedDate, setSelectedDate] = useState(todayStr);
  const [viewType, setViewType] = useState('calendar'); // 'calendar' | 'timeline'

  const [daysMap, setDaysMap] = useState({});
  const [loading, setLoading] = useState(true);

  // Quick Note creation
  const [showNoteForm, setShowNoteForm] = useState(false);
  const [noteTitle, setNoteTitle] = useState('');
  const [noteContent, setNoteContent] = useState('');
  const [savingNote, setSavingNote] = useState(false);

  const loadMonth = async (y = year, m = month) => {
    setLoading(true);
    try {
      const res = await api.getCalendar(y, m);
      setDaysMap(res.days || {});
    } catch (err) {
      pushToast(err.message || 'Failed to load calendar', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadMonth(year, month);
  }, [year, month]);

  const changeMonth = (delta) => {
    let nextM = month + delta;
    let nextY = year;
    if (nextM < 1) {
      nextM = 12;
      nextY -= 1;
    } else if (nextM > 12) {
      nextM = 1;
      nextY += 1;
    }
    setYear(nextY);
    setMonth(nextM);
  };

  const jumpToToday = () => {
    const [y, m] = todayStr.split('-').map(Number);
    setYear(y);
    setMonth(m);
    setSelectedDate(todayStr);
  };

  const calendarCells = useMemo(() => {
    const firstDay = new Date(year, month - 1, 1).getDay();
    const totalDays = new Date(year, month, 0).getDate();
    const cells = [];
    for (let i = 0; i < firstDay; i += 1) {
      cells.push(null);
    }
    for (let d = 1; d <= totalDays; d += 1) {
      const dateKey = `${year}-${String(month).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      cells.push({ day: d, dateKey });
    }
    return cells;
  }, [year, month]);

  const monthTitle = new Date(year, month - 1, 1).toLocaleDateString('en-US', {
    month: 'long',
    year: 'numeric',
  });

  const selectedEntry = daysMap[selectedDate] || { files: [], notes: [] };

  const timelineDates = useMemo(() => {
    return Object.keys(daysMap).sort((a, b) => b.localeCompare(a));
  }, [daysMap]);

  const handleSaveNote = async (e) => {
    e.preventDefault();
    if (!noteTitle.trim()) return;
    setSavingNote(true);
    try {
      await api.createNote({
        title: noteTitle.trim(),
        content: noteContent,
        entry_date: selectedDate,
      });
      setNoteTitle('');
      setNoteContent('');
      setShowNoteForm(false);
      pushToast('Diary note saved!', 'success');
      loadMonth(year, month);
    } catch (err) {
      pushToast(err.message || 'Failed to save note', 'error');
    } finally {
      setSavingNote(false);
    }
  };

  const handleDeleteNote = async (noteId) => {
    await api.deleteNote(noteId);
    pushToast('Note deleted', 'info');
    loadMonth(year, month);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900 dark:text-white">
            Digital Diary Calendar & Timeline
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Click any date to inspect documents, photos, memories, and personal notes saved on that day
          </p>
        </div>

        <div className="flex items-center gap-2">
          <div className="flex rounded-xl border border-slate-200 bg-white/70 p-1 dark:border-white/10 dark:bg-white/[0.04]">
            <button
              onClick={() => setViewType('calendar')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold ${
                viewType === 'calendar' ? 'bg-violet-600 text-white' : 'text-slate-500'
              }`}
            >
              <CalendarDays className="h-3.5 w-3.5" /> Calendar
            </button>
            <button
              onClick={() => setViewType('timeline')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold ${
                viewType === 'timeline' ? 'bg-violet-600 text-white' : 'text-slate-500'
              }`}
            >
              <ListTree className="h-3.5 w-3.5" /> Timeline
            </button>
          </div>
          <button onClick={jumpToToday} className="vault-btn-ghost text-xs">
            Today
          </button>
        </div>
      </div>

      {/* Month Navigator */}
      <div className="glass-card flex items-center justify-between px-5 py-3.5">
        <button
          onClick={() => changeMonth(-1)}
          className="rounded-xl p-2 text-slate-500 hover:bg-slate-200/70 dark:text-slate-300 dark:hover:bg-white/10"
          aria-label="Previous month"
        >
          <ChevronLeft className="h-5 w-5" />
        </button>
        <h2 className="text-base font-extrabold tracking-wide text-slate-900 dark:text-white sm:text-lg">
          {monthTitle}
        </h2>
        <button
          onClick={() => changeMonth(1)}
          className="rounded-xl p-2 text-slate-500 hover:bg-slate-200/70 dark:text-slate-300 dark:hover:bg-white/10"
          aria-label="Next month"
        >
          <ChevronRight className="h-5 w-5" />
        </button>
      </div>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        {/* Left: Calendar Grid or Timeline */}
        <div className="xl:col-span-7">
          {viewType === 'calendar' ? (
            <div className="glass-card p-4 sm:p-5">
              <div className="grid grid-cols-7 gap-1.5 text-center text-[11px] font-bold uppercase tracking-wider text-slate-400">
                {WEEKDAYS.map((d) => (
                  <div key={d} className="py-2">
                    {d}
                  </div>
                ))}
              </div>
              <div className="mt-1 grid grid-cols-7 gap-1.5 sm:gap-2">
                {calendarCells.map((cell, idx) => {
                  if (!cell) {
                    return <div key={`empty-${idx}`} className="h-16 sm:h-20" />;
                  }
                  const entry = daysMap[cell.dateKey];
                  const fileCount = entry?.files?.length || 0;
                  const noteCount = entry?.notes?.length || 0;
                  const isSelected = cell.dateKey === selectedDate;
                  const isToday = cell.dateKey === todayStr;

                  return (
                    <button
                      key={cell.dateKey}
                      onClick={() => setSelectedDate(cell.dateKey)}
                      className={`relative flex h-16 flex-col items-start justify-between rounded-xl border p-2 text-left transition sm:h-20 ${
                        isSelected
                          ? 'border-violet-500 bg-gradient-to-br from-violet-600/25 to-blue-600/20 shadow-glow'
                          : isToday
                          ? 'border-cyan-400/50 bg-cyan-500/10'
                          : 'border-slate-200/70 bg-white/50 hover:border-violet-400/50 dark:border-white/[0.07] dark:bg-white/[0.02] dark:hover:bg-white/[0.06]'
                      }`}
                    >
                      <span
                        className={`text-xs font-bold sm:text-sm ${
                          isSelected
                            ? 'text-violet-600 dark:text-white'
                            : isToday
                            ? 'text-cyan-500'
                            : 'text-slate-700 dark:text-slate-200'
                        }`}
                      >
                        {cell.day}
                      </span>

                      {(fileCount > 0 || noteCount > 0) && (
                        <div className="flex w-full flex-wrap items-center gap-1">
                          {fileCount > 0 && (
                            <span className="inline-flex items-center gap-0.5 rounded-md bg-violet-500/20 px-1.5 py-0.5 text-[10px] font-semibold text-violet-600 dark:text-violet-300">
                              {fileCount}
                            </span>
                          )}
                          {noteCount > 0 && (
                            <span className="inline-flex h-2 w-2 rounded-full bg-amber-400" title={`${noteCount} note(s)`} />
                          )}
                        </div>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          ) : (
            <div className="glass-card p-5 space-y-5">
              {loading ? (
                <div className="flex justify-center py-12">
                  <div className="h-7 w-7 animate-spin rounded-full border-2 border-violet-500 border-t-transparent" />
                </div>
              ) : timelineDates.length === 0 ? (
                <div className="py-12 text-center text-sm text-slate-400">
                  No diary entries recorded for {monthTitle}.
                </div>
              ) : (
                timelineDates.map((dKey) => {
                  const data = daysMap[dKey];
                  return (
                    <div
                      key={dKey}
                      onClick={() => setSelectedDate(dKey)}
                      className={`cursor-pointer rounded-2xl border p-4 transition ${
                        selectedDate === dKey
                          ? 'border-violet-500/50 bg-violet-500/10'
                          : 'border-slate-200/70 bg-white/50 dark:border-white/10 dark:bg-white/[0.02]'
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                          {formatDisplayDate(dKey)}
                        </h3>
                        <span className="text-xs text-slate-400">
                          {data.files.length} file(s) • {data.notes.length} note(s)
                        </span>
                      </div>
                      <div className="mt-2.5 space-y-1.5">
                        {data.files.map((f) => (
                          <div key={f.id} className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300">
                            <FileText className="h-3.5 w-3.5 text-violet-400" />
                            <span className="truncate font-medium">{f.name}</span>
                            <span className="text-slate-400">({f.category_name})</span>
                          </div>
                        ))}
                        {data.notes.map((n) => (
                          <div key={n.id} className="flex items-center gap-2 text-xs text-amber-400">
                            <StickyNote className="h-3.5 w-3.5" />
                            <span className="truncate">{n.title}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          )}
        </div>

        {/* Right: Selected Date Diary Panel */}
        <motion.div
          key={selectedDate}
          initial={{ opacity: 0, x: 8 }}
          animate={{ opacity: 1, x: 0 }}
          className="glass-card flex flex-col justify-between p-5 xl:col-span-5"
        >
          <div className="space-y-5">
            <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-200/70 pb-4 dark:border-white/10">
              <div>
                <span className="text-[11px] font-bold uppercase tracking-widest text-violet-500">
                  Diary Entry Date
                </span>
                <h2 className="mt-0.5 text-xl font-extrabold text-slate-900 dark:text-white">
                  {formatDisplayDate(selectedDate)}
                </h2>
              </div>
              <div className="flex gap-2">
                <button
                  onClick={() => setShowNoteForm((v) => !v)}
                  className="vault-btn-ghost !px-3 !py-1.5 text-xs"
                >
                  <Plus className="h-3.5 w-3.5" /> Note
                </button>
                <button
                  onClick={() => navigate(`/upload?date=${selectedDate}`)}
                  className="vault-btn-primary !px-3 !py-1.5 text-xs"
                >
                  <UploadCloud className="h-3.5 w-3.5" /> Add File
                </button>
              </div>
            </div>

            {/* Inline Quick Note Form */}
            {showNoteForm && (
              <form
                onSubmit={handleSaveNote}
                className="glass-panel space-y-3 border-violet-500/30 p-3.5"
              >
                <input
                  type="text"
                  value={noteTitle}
                  onChange={(e) => setNoteTitle(e.target.value)}
                  placeholder="Diary note title..."
                  className="vault-input !py-2 text-xs"
                  required
                />
                <textarea
                  rows={3}
                  value={noteContent}
                  onChange={(e) => setNoteContent(e.target.value)}
                  placeholder="Write your private memory or note for this date..."
                  className="vault-input !py-2 text-xs"
                />
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setShowNoteForm(false)}
                    className="vault-btn-ghost !py-1.5 text-xs"
                  >
                    Cancel
                  </button>
                  <button type="submit" disabled={savingNote} className="vault-btn-primary !py-1.5 text-xs">
                    {savingNote ? 'Saving...' : 'Save Note'}
                  </button>
                </div>
              </form>
            )}

            {/* Files on Selected Date */}
            <div>
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Saved Files ({selectedEntry.files.length})
              </h3>
              {selectedEntry.files.length === 0 ? (
                <p className="mt-2 rounded-xl border border-dashed border-slate-300/80 py-6 text-center text-xs text-slate-400 dark:border-white/10">
                  No files saved for {formatDisplayDate(selectedDate)}
                </p>
              ) : (
                <div className="mt-2.5 space-y-2">
                  {selectedEntry.files.map((f) => {
                    const Icon = getFileIcon(f);
                    return (
                      <div
                        key={f.id}
                        onClick={() => navigate(`/files/${f.id}`)}
                        className="glass-panel flex cursor-pointer items-center justify-between gap-3 p-3 transition hover:border-violet-500/40"
                      >
                        <div className="flex min-w-0 items-center gap-3">
                          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-violet-500/15 text-violet-400">
                            <Icon className="h-4 w-4" />
                          </div>
                          <div className="min-w-0">
                            <p className="truncate text-sm font-semibold text-slate-900 dark:text-white">
                              {f.name}
                            </p>
                            <p className="flex items-center gap-2 text-[11px] text-slate-400">
                              <span>{f.category_name}</span>
                              <span>•</span>
                              <span>{formatBytes(f.size)}</span>
                              {f.upload_time && (
                                <>
                                  <span>•</span>
                                  <span className="inline-flex items-center gap-0.5">
                                    <Clock className="h-3 w-3" /> {f.upload_time}
                                  </span>
                                </>
                              )}
                            </p>
                            {f.description && (
                              <p className="mt-0.5 truncate text-[11px] text-slate-500 dark:text-slate-400">
                                {f.description}
                              </p>
                            )}
                          </div>
                        </div>
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            downloadProtectedFile(f.id, f.name);
                          }}
                          className="rounded-lg p-2 text-slate-400 hover:bg-white/10 hover:text-blue-400"
                          title="Download"
                        >
                          <Download className="h-4 w-4" />
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Notes on Selected Date */}
            <div>
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Personal Diary Notes ({selectedEntry.notes.length})
              </h3>
              {selectedEntry.notes.length === 0 ? (
                <p className="mt-2 text-xs text-slate-400">No personal notes on this date.</p>
              ) : (
                <div className="mt-2.5 space-y-2.5">
                  {selectedEntry.notes.map((n) => (
                    <div key={n.id} className="glass-panel p-3.5">
                      <div className="flex items-start justify-between gap-2">
                        <h4 className="text-sm font-bold text-slate-900 dark:text-white">
                          {n.title}
                        </h4>
                        <button
                          onClick={() => handleDeleteNote(n.id)}
                          className="rounded p-1 text-slate-400 hover:text-rose-400"
                          title="Delete Note"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                      {n.content && (
                        <p className="mt-1.5 whitespace-pre-wrap text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                          {n.content}
                        </p>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </motion.div>
      </div>
    </div>
  );
}
