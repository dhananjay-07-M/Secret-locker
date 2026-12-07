import React, { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Activity,
  Archive,
  Check,
  Copy,
  Download,
  FileJson,
  KeyRound,
  Moon,
  RefreshCw,
  Shield,
  Sun,
  Upload,
} from 'lucide-react';
import { api, downloadProtectedEndpoint } from '../api/client';
import { useVault } from '../context/VaultContext';

export default function SettingsPage() {
  const { user, setUser, theme, toggleTheme, pushToast } = useVault();
  const restoreInputRef = useRef(null);

  const [vaultName, setVaultName] = useState(user?.vault_name || 'My Secret Vault');
  const [timeoutMinutes, setTimeoutMinutes] = useState(user?.session_timeout_minutes || 30);
  const [lockOnTabHide, setLockOnTabHide] = useState(Boolean(user?.lock_on_tab_hide));
  const [saving, setSaving] = useState(false);

  const [recentActivity, setRecentActivity] = useState([]);
  const [verifyPin, setVerifyPin] = useState('');
  const [newRecoveryKey, setNewRecoveryKey] = useState('');
  const [copied, setCopied] = useState(false);
  const [restoring, setRestoring] = useState(false);

  useEffect(() => {
    api.getSettings().then((res) => {
      if (res.user) {
        setVaultName(res.user.vault_name);
        setTimeoutMinutes(res.user.session_timeout_minutes);
        setLockOnTabHide(Boolean(res.user.lock_on_tab_hide));
      }
      setRecentActivity(res.recent_activity || []);
    }).catch(() => {});
  }, []);

  const handleSaveSettings = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await api.updateSettings({
        vault_name: vaultName.trim(),
        session_timeout_minutes: Number(timeoutMinutes),
        lock_on_tab_hide: lockOnTabHide,
      });
      setUser(res.user);
      pushToast('Vault settings saved!', 'success');
    } catch (err) {
      pushToast(err.message || 'Failed to save settings', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleRegenerateRecovery = async (e) => {
    e.preventDefault();
    if (!verifyPin.trim()) return;
    try {
      const res = await api.regenerateRecovery(verifyPin);
      setNewRecoveryKey(res.recovery_key);
      setVerifyPin('');
      pushToast('New recovery key generated. Save it securely!', 'success');
    } catch (err) {
      pushToast(err.message || 'Verification failed', 'error');
    }
  };

  const handleRestoreBackup = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setRestoring(true);
    try {
      const res = await api.restoreBackup(file);
      pushToast(
        `Restored ${res.restored_files} file(s) and ${res.restored_notes} note(s)!`,
        'success'
      );
    } catch (err) {
      pushToast(err.message || 'Restore failed', 'error');
    } finally {
      setRestoring(false);
      e.target.value = '';
    }
  };

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold text-slate-900 dark:text-white">
          Vault Settings & Backup
        </h1>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Configure automatic session timeout, appearance, recovery key, and full vault backups
        </p>
      </div>

      {/* General & Security Settings */}
      <form onSubmit={handleSaveSettings} className="glass-card space-y-5 p-6">
        <div className="flex items-center justify-between">
          <h2 className="flex items-center gap-2 text-base font-bold text-slate-900 dark:text-white">
            <Shield className="h-4 w-4 text-violet-500" />
            Security & Preferences
          </h2>
          <Link to="/change-password" className="text-xs font-semibold text-violet-400 hover:underline">
            Change Secret Code →
          </Link>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-300">
              Vault Display Name
            </label>
            <input
              type="text"
              value={vaultName}
              onChange={(e) => setVaultName(e.target.value)}
              className="vault-input"
              required
            />
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-300">
              Inactivity Auto-Lock Timeout
            </label>
            <select
              value={timeoutMinutes}
              onChange={(e) => setTimeoutMinutes(Number(e.target.value))}
              className="vault-input"
            >
              <option value={5}>5 minutes</option>
              <option value={15}>15 minutes</option>
              <option value={30}>30 minutes</option>
              <option value={60}>60 minutes</option>
              <option value={120}>2 hours</option>
            </select>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-4 border-t border-slate-200/70 pt-4 dark:border-white/10">
          <label className="flex cursor-pointer items-center gap-3 text-sm text-slate-700 dark:text-slate-200">
            <input
              type="checkbox"
              checked={lockOnTabHide}
              onChange={(e) => setLockOnTabHide(e.target.checked)}
              className="h-4 w-4 rounded accent-violet-600"
            />
            <span>Auto-lock immediately when switching away from browser tab</span>
          </label>

          <button
            type="button"
            onClick={toggleTheme}
            className="vault-btn-ghost text-xs"
          >
            {theme === 'dark' ? <Sun className="h-4 w-4 text-amber-400" /> : <Moon className="h-4 w-4" />}
            Theme: {theme === 'dark' ? 'Dark Mode' : 'Light Mode'}
          </button>
        </div>

        <div className="flex justify-end">
          <button type="submit" disabled={saving} className="vault-btn-primary">
            {saving ? 'Saving...' : 'Save Preferences'}
          </button>
        </div>
      </form>

      {/* Recovery Key Management */}
      <div className="glass-card space-y-4 p-6">
        <h2 className="flex items-center gap-2 text-base font-bold text-slate-900 dark:text-white">
          <KeyRound className="h-4 w-4 text-amber-400" />
          Regenerate Recovery Key
        </h2>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          If you lost your recovery key, enter your current secret code to issue a fresh 24-character key. Previous keys will stop working.
        </p>

        <form onSubmit={handleRegenerateRecovery} className="flex flex-col gap-3 sm:flex-row">
          <input
            type="password"
            value={verifyPin}
            onChange={(e) => setVerifyPin(e.target.value)}
            placeholder="Enter current secret code"
            className="vault-input sm:max-w-xs font-mono"
            required
          />
          <button type="submit" className="vault-btn-ghost">
            <RefreshCw className="h-4 w-4" /> Generate New Key
          </button>
        </form>

        {newRecoveryKey && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-500/30 bg-amber-500/10 p-4">
            <code className="font-mono text-sm font-bold text-amber-300 select-all">
              {newRecoveryKey}
            </code>
            <button
              onClick={async () => {
                await navigator.clipboard.writeText(newRecoveryKey);
                setCopied(true);
                setTimeout(() => setCopied(false), 2000);
              }}
              className="vault-btn-ghost !py-1.5 text-xs"
            >
              {copied ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
              {copied ? 'Copied' : 'Copy'}
            </button>
          </div>
        )}
      </div>

      {/* Backup, Export & Restore */}
      <div className="glass-card space-y-4 p-6">
        <h2 className="flex items-center gap-2 text-base font-bold text-slate-900 dark:text-white">
          <Archive className="h-4 w-4 text-cyan-400" />
          Backup, Export & Restore
        </h2>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Export structured JSON metadata or download a full ZIP archive containing all stored files, diary dates, categories, and notes.
        </p>

        <div className="flex flex-wrap gap-3">
          <button
            onClick={() =>
              downloadProtectedEndpoint('/api/vault/export-metadata', 'secret-vault-metadata.json')
            }
            className="vault-btn-ghost"
          >
            <FileJson className="h-4 w-4 text-violet-400" />
            Export Metadata (JSON)
          </button>

          <button
            onClick={() =>
              downloadProtectedEndpoint('/api/vault/backup', 'secret-vault-backup.zip')
            }
            className="vault-btn-primary"
          >
            <Download className="h-4 w-4" />
            Download Full Backup (.zip)
          </button>

          <input
            ref={restoreInputRef}
            type="file"
            accept=".zip"
            className="hidden"
            onChange={handleRestoreBackup}
          />
          <button
            onClick={() => restoreInputRef.current?.click()}
            disabled={restoring}
            className="vault-btn-ghost"
          >
            <Upload className="h-4 w-4 text-emerald-400" />
            {restoring ? 'Restoring...' : 'Restore from Backup (.zip)'}
          </button>
        </div>
      </div>

      {/* Recent Security Audit Activity */}
      <div className="glass-card p-6">
        <h2 className="flex items-center gap-2 text-base font-bold text-slate-900 dark:text-white">
          <Activity className="h-4 w-4 text-emerald-400" />
          Recent Vault Security Activity
        </h2>
        <div className="mt-4 divide-y divide-slate-200/70 dark:divide-white/10">
          {recentActivity.map((log) => (
            <div key={log.id} className="flex items-center justify-between py-2.5 text-xs">
              <span className="font-mono font-semibold text-slate-800 dark:text-slate-200">
                {log.action}
              </span>
              <span className="text-slate-400">
                {new Date(log.created_at).toLocaleString()}
              </span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
