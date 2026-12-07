export function formatBytes(bytes = 0) {
  if (!bytes || bytes <= 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  const idx = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1);
  const val = bytes / Math.pow(1024, idx);
  return `${val >= 10 || idx === 0 ? val.toFixed(0) : val.toFixed(1)} ${units[idx]}`;
}

export function getLocalDateStr(date = new Date()) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function formatDisplayDate(dateStr) {
  if (!dateStr) return 'Unknown date';
  const [y, m, d] = dateStr.split('-').map(Number);
  if (!y || !m || !d) return dateStr;
  const dt = new Date(y, m - 1, d);
  return dt.toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });
}

export function formatShortDate(dateStr) {
  if (!dateStr) return '';
  const [y, m, d] = dateStr.split('-').map(Number);
  if (!y || !m || !d) return dateStr;
  const dt = new Date(y, m - 1, d);
  return dt.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

export function getSecretStrength(secret) {
  if (!secret) return { score: 0, label: 'Empty', color: 'bg-slate-600' };
  let score = 0;
  if (secret.length >= 6) score += 1;
  if (secret.length >= 10) score += 1;
  if (/[A-Z]/.test(secret) && /[a-z]/.test(secret)) score += 1;
  if (/[0-9]/.test(secret)) score += 1;
  if (/[^A-Za-z0-9]/.test(secret)) score += 1;

  if (score <= 1) return { score: 1, label: 'Weak', color: 'bg-rose-500' };
  if (score === 2) return { score: 2, label: 'Fair', color: 'bg-amber-500' };
  if (score === 3) return { score: 3, label: 'Good', color: 'bg-blue-500' };
  if (score === 4) return { score: 4, label: 'Strong', color: 'bg-emerald-500' };
  return { score: 5, label: 'Fortress', color: 'bg-violet-500' };
}

export const FILE_GROUP_META = {
  document: {
    label: 'Document',
    badgeClass: 'bg-indigo-500/15 text-indigo-400 border-indigo-500/30',
    iconBg: 'from-indigo-500/20 to-blue-500/20 text-indigo-400',
  },
  image: {
    label: 'Image',
    badgeClass: 'bg-cyan-500/15 text-cyan-400 border-cyan-500/30',
    iconBg: 'from-cyan-500/20 to-teal-500/20 text-cyan-400',
  },
  video: {
    label: 'Video',
    badgeClass: 'bg-rose-500/15 text-rose-400 border-rose-500/30',
    iconBg: 'from-rose-500/20 to-pink-500/20 text-rose-400',
  },
  audio: {
    label: 'Audio',
    badgeClass: 'bg-amber-500/15 text-amber-400 border-amber-500/30',
    iconBg: 'from-amber-500/20 to-orange-500/20 text-amber-400',
  },
  archive: {
    label: 'Archive',
    badgeClass: 'bg-purple-500/15 text-purple-400 border-purple-500/30',
    iconBg: 'from-purple-500/20 to-violet-500/20 text-purple-400',
  },
  other: {
    label: 'File',
    badgeClass: 'bg-slate-500/15 text-slate-400 border-slate-500/30',
    iconBg: 'from-slate-500/20 to-slate-600/20 text-slate-400',
  },
};

export function isTextPreviewable(ext) {
  return ['txt', 'md', 'json', 'csv', 'xml', 'yaml', 'yml', 'log', 'py', 'js', 'ts', 'jsx', 'tsx', 'html', 'css', 'sql', 'env'].includes(
    (ext || '').toLowerCase()
  );
}
