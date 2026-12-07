const API_BASE = import.meta.env.VITE_API_URL || '';

const TOKEN_STORAGE_KEY = 'secret_vault_session_token';

let onUnauthorizedHandler = null;

export function setUnauthorizedHandler(fn) {
  onUnauthorizedHandler = fn;
}

export function getToken() {
  return sessionStorage.getItem(TOKEN_STORAGE_KEY);
}

export function setToken(token) {
  if (token) {
    sessionStorage.setItem(TOKEN_STORAGE_KEY, token);
  } else {
    sessionStorage.removeItem(TOKEN_STORAGE_KEY);
  }
}

export async function apiFetch(path, options = {}) {
  const token = getToken();
  const headers = { ...(options.headers || {}) };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  if (options.body && !(options.body instanceof FormData) && !headers['Content-Type']) {
    headers['Content-Type'] = 'application/json';
  }

  const res = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers,
  });

  if (res.status === 401 && onUnauthorizedHandler && !path.startsWith('/api/auth/login') && !path.startsWith('/api/auth/recover')) {
    onUnauthorizedHandler();
  }

  if (!res.ok) {
    let message = `Request failed (${res.status})`;
    try {
      const data = await res.json();
      message = data.detail || data.message || message;
    } catch {
      // ignore non-json error
    }
    const err = new Error(message);
    err.status = res.status;
    throw err;
  }

  if (options.rawResponse) {
    return res;
  }
  const contentType = res.headers.get('content-type') || '';
  if (contentType.includes('application/json')) {
    return res.json();
  }
  return res.blob();
}

export function uploadFilesWithProgress(formData, onProgress) {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', `${API_BASE}/api/files/upload`);
    const token = getToken();
    if (token) {
      xhr.setRequestHeader('Authorization', `Bearer ${token}`);
    }

    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable && onProgress) {
        const percent = Math.round((event.loaded / event.total) * 100);
        onProgress(percent, event.loaded, event.total);
      }
    };

    xhr.onload = () => {
      if (xhr.status === 401 && onUnauthorizedHandler) {
        onUnauthorizedHandler();
      }
      if (xhr.status >= 200 && xhr.status < 300) {
        try {
          resolve(JSON.parse(xhr.responseText));
        } catch {
          resolve({ ok: true });
        }
      } else {
        let msg = `Upload failed (${xhr.status})`;
        try {
          const parsed = JSON.parse(xhr.responseText);
          msg = parsed.detail || msg;
        } catch {
          // ignore
        }
        reject(new Error(msg));
      }
    };

    xhr.onerror = () => reject(new Error('Network error during file upload'));
    xhr.send(formData);
  });
}

export async function downloadProtectedFile(fileId, fileName) {
  const res = await apiFetch(`/api/files/${fileId}/content?download=1`, {
    rawResponse: true,
  });
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName || 'download';
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export async function downloadProtectedEndpoint(path, fallbackFilename) {
  const res = await apiFetch(path, { rawResponse: true });
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fallbackFilename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function buildContentStreamUrl(fileId, previewToken) {
  const params = new URLSearchParams();
  if (previewToken) params.set('preview_token', previewToken);
  return `${API_BASE}/api/files/${fileId}/content?${params.toString()}`;
}

export const api = {
  // Auth
  authStatus: () => apiFetch('/api/auth/status'),
  setupVault: (pin, vault_name) =>
    apiFetch('/api/auth/setup', { method: 'POST', body: JSON.stringify({ pin, vault_name }) }),
  login: (pin) =>
    apiFetch('/api/auth/login', { method: 'POST', body: JSON.stringify({ pin }) }),
  logout: () => apiFetch('/api/auth/logout', { method: 'POST' }),
  ping: () => apiFetch('/api/auth/ping', { method: 'POST' }),
  changePassword: (current_pin, new_pin) =>
    apiFetch('/api/auth/change-password', {
      method: 'POST',
      body: JSON.stringify({ current_pin, new_pin }),
    }),
  recoverVault: (recovery_key, new_pin) =>
    apiFetch('/api/auth/recover', {
      method: 'POST',
      body: JSON.stringify({ recovery_key, new_pin }),
    }),
  regenerateRecovery: (pin) =>
    apiFetch('/api/auth/regenerate-recovery', {
      method: 'POST',
      body: JSON.stringify({ pin }),
    }),
  getSettings: () => apiFetch('/api/auth/settings'),
  updateSettings: (updates) =>
    apiFetch('/api/auth/settings', { method: 'PATCH', body: JSON.stringify(updates) }),

  // Files
  getStats: (localToday) =>
    apiFetch(`/api/files/stats?local_today=${encodeURIComponent(localToday)}`),
  getFiles: (params = {}) => {
    const qs = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => {
      if (v !== undefined && v !== null && v !== '') qs.set(k, String(v));
    });
    return apiFetch(`/api/files?${qs.toString()}`);
  },
  getCalendar: (year, month) => apiFetch(`/api/files/calendar?year=${year}&month=${month}`),
  getFile: (id, markOpened = true) =>
    apiFetch(`/api/files/${id}?mark_opened=${markOpened ? 'true' : 'false'}`),
  updateFile: (id, updates) =>
    apiFetch(`/api/files/${id}`, { method: 'PATCH', body: JSON.stringify(updates) }),
  trashFile: (id) => apiFetch(`/api/files/${id}/trash`, { method: 'POST' }),
  restoreFile: (id) => apiFetch(`/api/files/${id}/restore`, { method: 'POST' }),
  deleteFilePermanently: (id) => apiFetch(`/api/files/${id}`, { method: 'DELETE' }),
  emptyTrash: () => apiFetch('/api/files/trash/empty', { method: 'POST' }),

  // Categories
  getCategories: () => apiFetch('/api/categories'),
  createCategory: (payload) =>
    apiFetch('/api/categories', { method: 'POST', body: JSON.stringify(payload) }),
  updateCategory: (id, payload) =>
    apiFetch(`/api/categories/${id}`, { method: 'PATCH', body: JSON.stringify(payload) }),
  deleteCategory: (id) => apiFetch(`/api/categories/${id}`, { method: 'DELETE' }),

  // Notes
  getNotes: (params = {}) => {
    const qs = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => {
      if (v !== undefined && v !== null && v !== '') qs.set(k, String(v));
    });
    return apiFetch(`/api/notes?${qs.toString()}`);
  },
  createNote: (payload) =>
    apiFetch('/api/notes', { method: 'POST', body: JSON.stringify(payload) }),
  updateNote: (id, payload) =>
    apiFetch(`/api/notes/${id}`, { method: 'PATCH', body: JSON.stringify(payload) }),
  deleteNote: (id) => apiFetch(`/api/notes/${id}`, { method: 'DELETE' }),

  // Backup & Restore
  restoreBackup: (file) => {
    const fd = new FormData();
    fd.append('backup_file', file);
    return apiFetch('/api/vault/restore', { method: 'POST', body: fd });
  },
};
