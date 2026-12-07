import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AlertCircle, CheckCircle2, Eye, EyeOff, KeyRound, ShieldCheck } from 'lucide-react';
import { api } from '../api/client';
import { useVault } from '../context/VaultContext';
import { getSecretStrength } from '../utils/format';

export default function ChangePasswordPage() {
  const { pushToast } = useVault();
  const navigate = useNavigate();

  const [currentPin, setCurrentPin] = useState('');
  const [newPin, setNewPin] = useState('');
  const [confirmPin, setConfirmPin] = useState('');
  const [showPins, setShowPins] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState(false);

  const strength = getSecretStrength(newPin);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSuccess(false);

    if (newPin.trim().length < 4) {
      return setError('New secret code must be at least 4 characters.');
    }
    if (newPin !== confirmPin) {
      return setError('New secret codes do not match.');
    }

    setSubmitting(true);
    try {
      await api.changePassword(currentPin, newPin);
      setCurrentPin('');
      setNewPin('');
      setConfirmPin('');
      setSuccess(true);
      pushToast('Secret code changed! Other sessions were logged out.', 'success');
    } catch (err) {
      setError(err.message || 'Unable to update secret code');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto max-w-lg space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold text-slate-900 dark:text-white">
          Change Secret Code
        </h1>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Update your master PIN or password. Updating your secret code revokes all other active sessions.
        </p>
      </div>

      <form onSubmit={handleSubmit} className="glass-card space-y-4 p-6">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
            <KeyRound className="h-4 w-4 text-violet-500" />
            Update Master Credentials
          </div>
          <button
            type="button"
            onClick={() => setShowPins((s) => !s)}
            className="inline-flex items-center gap-1 text-xs text-slate-400 hover:text-violet-400"
          >
            {showPins ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
            {showPins ? 'Hide' : 'Show'}
          </button>
        </div>

        <div>
          <label className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-300">
            Current Secret Code
          </label>
          <input
            type={showPins ? 'text' : 'password'}
            value={currentPin}
            onChange={(e) => setCurrentPin(e.target.value)}
            placeholder="Enter current PIN/password"
            className="vault-input font-mono"
            required
          />
        </div>

        <div>
          <label className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-300">
            New Secret Code
          </label>
          <input
            type={showPins ? 'text' : 'password'}
            value={newPin}
            onChange={(e) => setNewPin(e.target.value)}
            placeholder="Minimum 4 characters"
            className="vault-input font-mono"
            required
          />
          {newPin && (
            <div className="mt-2 flex items-center gap-2">
              <div className="flex flex-1 gap-1">
                {[1, 2, 3, 4, 5].map((lvl) => (
                  <div
                    key={lvl}
                    className={`h-1 flex-1 rounded-full ${
                      lvl <= strength.score ? strength.color : 'bg-slate-300 dark:bg-white/10'
                    }`}
                  />
                ))}
              </div>
              <span className="text-[11px] text-slate-400">{strength.label}</span>
            </div>
          )}
        </div>

        <div>
          <label className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-300">
            Confirm New Secret Code
          </label>
          <input
            type={showPins ? 'text' : 'password'}
            value={confirmPin}
            onChange={(e) => setConfirmPin(e.target.value)}
            placeholder="Re-enter new secret code"
            className="vault-input font-mono"
            required
          />
        </div>

        {error && (
          <div className="flex items-center gap-2 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-400">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {success && (
          <div className="flex items-center gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3.5 py-2.5 text-xs text-emerald-400">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>Your secret code has been updated securely.</span>
          </div>
        )}

        <div className="flex items-center justify-end gap-3 pt-2">
          <button
            type="button"
            onClick={() => navigate('/settings')}
            className="vault-btn-ghost"
          >
            Back to Settings
          </button>
          <button type="submit" disabled={submitting} className="vault-btn-primary">
            <ShieldCheck className="h-4 w-4" />
            {submitting ? 'Updating...' : 'Update Secret Code'}
          </button>
        </div>
      </form>
    </div>
  );
}
