import React, { useEffect, useState } from 'react';
import { Download, FileArchive, FileText, Loader2, Lock, ZoomIn, ZoomOut } from 'lucide-react';
import { apiFetch, buildContentStreamUrl, downloadProtectedFile } from '../api/client';
import { formatBytes, isTextPreviewable } from '../utils/format';

export default function FilePreview({ file }) {
  const [blobUrl, setBlobUrl] = useState(null);
  const [textContent, setTextContent] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [zoom, setZoom] = useState(1);

  const ext = (file?.extension || '').toLowerCase();
  const group = file?.file_group;
  const isPdf = ext === 'pdf';
  const isImage = group === 'image';
  const isVideo = group === 'video';
  const isAudio = group === 'audio';
  const isText = isTextPreviewable(ext);

  useEffect(() => {
    let active = true;
    let createdUrl = null;
    setBlobUrl(null);
    setTextContent(null);
    setError('');
    setZoom(1);

    if (!file || isVideo || isAudio || file.inspection) {
      return undefined;
    }

    if (isImage || isPdf || isText) {
      setLoading(true);
      apiFetch(`/api/files/${file.id}/content`, { rawResponse: true })
        .then(async (res) => {
          if (!active) return;
          if (isText) {
            const txt = await res.text();
            if (active) setTextContent(txt.slice(0, 200000));
          } else {
            const blob = await res.blob();
            createdUrl = URL.createObjectURL(blob);
            if (active) setBlobUrl(createdUrl);
          }
        })
        .catch((err) => {
          if (active) setError(err.message || 'Unable to load preview');
        })
        .finally(() => {
          if (active) setLoading(false);
        });
    }

    return () => {
      active = false;
      if (createdUrl) URL.revokeObjectURL(createdUrl);
    };
  }, [file?.id, isImage, isPdf, isText, isVideo, isAudio, file?.inspection]);

  if (!file) return null;

  if (loading) {
    return (
      <div className="flex h-80 flex-col items-center justify-center gap-3 rounded-2xl border border-slate-200/80 bg-slate-100/60 dark:border-white/10 dark:bg-black/30">
        <Loader2 className="h-8 w-8 animate-spin text-violet-500" />
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Decrypting private preview...
        </p>
      </div>
    );
  }

  if (error) {
    return (
      <div className="flex h-64 flex-col items-center justify-center gap-2 rounded-2xl border border-rose-500/30 bg-rose-500/10 p-6 text-center text-sm text-rose-400">
        <p>{error}</p>
      </div>
    );
  }

  if (isImage && blobUrl) {
    return (
      <div className="relative overflow-hidden rounded-2xl border border-slate-200/80 bg-slate-950/90 dark:border-white/10">
        <div className="absolute right-3 top-3 z-10 flex items-center gap-1.5 rounded-xl bg-black/60 p-1 backdrop-blur-md">
          <button
            onClick={() => setZoom((z) => Math.max(0.5, Number((z - 0.25).toFixed(2))))}
            className="rounded-lg p-1.5 text-white hover:bg-white/15"
            title="Zoom out"
          >
            <ZoomOut className="h-4 w-4" />
          </button>
          <span className="px-1.5 font-mono text-xs text-white">{Math.round(zoom * 100)}%</span>
          <button
            onClick={() => setZoom((z) => Math.min(3, Number((z + 0.25).toFixed(2))))}
            className="rounded-lg p-1.5 text-white hover:bg-white/15"
            title="Zoom in"
          >
            <ZoomIn className="h-4 w-4" />
          </button>
        </div>
        <div className="flex max-h-[540px] items-center justify-center overflow-auto p-4">
          <img
            src={blobUrl}
            alt={file.name}
            style={{ transform: `scale(${zoom})`, transformOrigin: 'center' }}
            className="max-h-[490px] rounded-lg object-contain transition-transform duration-150"
          />
        </div>
      </div>
    );
  }

  if (isPdf && blobUrl) {
    return (
      <div className="overflow-hidden rounded-2xl border border-slate-200/80 bg-slate-900 dark:border-white/10">
        <iframe
          src={blobUrl}
          title={file.name}
          className="h-[560px] w-full bg-white"
        />
      </div>
    );
  }

  if (isVideo) {
    const streamUrl = buildContentStreamUrl(file.id, file.preview_token);
    return (
      <div className="overflow-hidden rounded-2xl border border-slate-200/80 bg-black dark:border-white/10">
        <video
          src={streamUrl}
          controls
          playsInline
          className="max-h-[520px] w-full"
        />
      </div>
    );
  }

  if (isAudio) {
    const streamUrl = buildContentStreamUrl(file.id, file.preview_token);
    return (
      <div className="flex flex-col items-center justify-center gap-5 rounded-2xl border border-slate-200/80 bg-gradient-to-br from-violet-950/40 via-slate-900 to-blue-950/40 p-8 dark:border-white/10">
        <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-violet-500/20 text-violet-300">
          <Lock className="h-7 w-7" />
        </div>
        <p className="text-sm font-medium text-slate-200">{file.name}</p>
        <audio src={streamUrl} controls className="w-full max-w-md" />
      </div>
    );
  }

  if (isText && textContent !== null) {
    return (
      <div className="overflow-hidden rounded-2xl border border-slate-200/80 bg-slate-950 text-slate-100 dark:border-white/10">
        <div className="flex items-center justify-between border-b border-white/10 px-4 py-2 text-xs text-slate-400">
          <span className="font-mono uppercase">{ext} preview</span>
          <span>{formatBytes(file.size)}</span>
        </div>
        <pre className="max-h-[500px] overflow-auto p-4 font-mono text-xs leading-relaxed text-slate-200 whitespace-pre-wrap">
          {textContent || '(Empty file)'}
        </pre>
      </div>
    );
  }

  if (file.inspection?.kind === 'docx') {
    return (
      <div className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white dark:border-white/10 dark:bg-slate-950/80">
        <div className="flex items-center justify-between border-b border-slate-200/70 px-4 py-2.5 text-xs text-slate-500 dark:border-white/10 dark:text-slate-400">
          <span className="inline-flex items-center gap-1.5 font-medium">
            <FileText className="h-4 w-4 text-blue-500" /> Word Document Content Preview
          </span>
          <button
            onClick={() => downloadProtectedFile(file.id, file.name)}
            className="text-violet-500 hover:underline font-medium"
          >
            Download original .docx
          </button>
        </div>
        <div className="max-h-[460px] space-y-2.5 overflow-auto p-5 text-sm leading-relaxed text-slate-700 dark:text-slate-200">
          {file.inspection.paragraphs?.length ? (
            file.inspection.paragraphs.map((p, i) => <p key={i}>{p}</p>)
          ) : (
            <p className="italic text-slate-400">No text paragraphs detected in document.</p>
          )}
        </div>
      </div>
    );
  }

  if (file.inspection?.kind === 'zip') {
    return (
      <div className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white dark:border-white/10 dark:bg-slate-950/80">
        <div className="flex items-center justify-between border-b border-slate-200/70 px-4 py-2.5 text-xs text-slate-500 dark:border-white/10 dark:text-slate-400">
          <span className="inline-flex items-center gap-1.5 font-medium">
            <FileArchive className="h-4 w-4 text-purple-500" /> Archive Contents ({file.inspection.total_entries} entries)
          </span>
        </div>
        <div className="max-h-[420px] divide-y divide-slate-200/60 overflow-auto dark:divide-white/5">
          {file.inspection.entries?.map((entry, idx) => (
            <div key={idx} className="flex items-center justify-between px-4 py-2 text-xs">
              <span className="truncate font-mono text-slate-700 dark:text-slate-200">
                {entry.name}
              </span>
              <span className="ml-4 shrink-0 text-slate-400">
                {entry.is_dir ? 'Folder' : formatBytes(entry.size)}
              </span>
            </div>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col items-center justify-center gap-4 rounded-2xl border border-dashed border-slate-300 bg-slate-100/50 p-10 text-center dark:border-white/15 dark:bg-white/[0.02]">
      <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-violet-500/15 text-violet-400">
        <FileText className="h-7 w-7" />
      </div>
      <div>
        <p className="text-sm font-semibold text-slate-800 dark:text-white">
          Preview not rendered inline for .{ext}
        </p>
        <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
          File is securely encrypted inside your vault ({formatBytes(file.size)}). Download to open locally.
        </p>
      </div>
      <button
        onClick={() => downloadProtectedFile(file.id, file.name)}
        className="vault-btn-primary"
      >
        <Download className="h-4 w-4" />
        Download {file.name}
      </button>
    </div>
  );
}
