import React, { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  AlertCircle,
  ArrowLeft,
  Check,
  Copy,
  Download,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  ShieldCheck,
  Sparkles,
  Unlock,
} from 'lucide-react';
import { api } from '../api/client';
import { useVault } from '../context/VaultContext';
import LockAnimation from '../components/LockAnimation';
import { getSecretStrength } from '../utils/format';

export default function LoginPage() {
  const { applyAuthenticatedSession, pushToast } = useVault();

  const [statusLoading, setStatusLoading] = useState(true);
  const [statusError, setStatusError] = useState(false);
  const [vaultNameDisplay, setVaultNameDisplay] = useState('SECRET VAULT');
  const [mode, setMode] = useState('login'); // 'login' | 'setup' | 'recover' | 'recovery-saved'

  // Inputs
  const [pin, setPin] = useState('');
  const [confirmPin, setConfirmPin] = useState('');
  const [vaultName, setVaultName] = useState('My Secret Vault');
  const [recoveryKeyInput, setRecoveryKeyInput] = useState('');
  const [showPin, setShowPin] = useState(false);

  // Feedback
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [lockState, setLockState] = useState('locked'); // 'locked' | 'error' | 'unlocking'
  const [retryAfter, setRetryAfter] = useState(0);

  // Pending authenticated session while user copies recovery key
  const [pendingSession, setPendingSession] = useState(null);
  const [issuedRecoveryKey, setIssuedRecoveryKey] = useState('');
  const [copiedKey, setCopiedKey] = useState(false);

  const loadStatus = async () => {
    setStatusLoading(true);
    setStatusError(false);
    try {
      const res = await api.authStatus();
      if (typeof res?.initialized !== 'boolean') {
        throw new Error('Invalid vault status');
      }
      setVaultNameDisplay(res.vault_name || 'SECRET VAULT');
      setMode(res.initialized ? 'login' : 'setup');
      setRetryAfter(res.retry_after_seconds || 0);
    } catch {
      setStatusError(true);
    } finally {
      setStatusLoading(false);
    }
  };

  useEffect(() => {
    loadStatus();
  }, []);

  useEffect(() => {
    if (retryAfter <= 0) return;
    const t = setInterval(() => {
      setRetryAfter((s) => (s > 1 ? s - 1 : 0));
    }, 1000);
    return () => clearInterval(t);
  }, [retryAfter]);

  const triggerError = (msg) => {
    setError(msg);
    setLockState('error');
    setTimeout(() => setLockState('locked'), 700);
  };

  const handleLogin = async (e) => {
    e.preventDefault();
    if (!pin.trim() || submitting) return;
    setError('');
    setSubmitting(true);
    try {
      const res = await api.login(pin);
      setLockState('unlocking');
      setTimeout(() => {
        applyAuthenticatedSession(res.token, res.user);
        pushToast('Vault unlocked. Welcome back!', 'success');
      }, 650);
    } catch (err) {
      if (err.status === 429) {
        setRetryAfter(120);
      }
      triggerError(err.message || 'Incorrect secret code.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSetup = async (e) => {
    e.preventDefault();
    setError('');
    if (pin.trim().length < 4) {
      return triggerError('Secret code must be at least 4 characters.');
    }
    if (pin !== confirmPin) {
      return triggerError('Secret codes do not match.');
    }
    setSubmitting(true);
    try {
      const res = await api.setupVault(pin, vaultName);
      setIssuedRecoveryKey(res.recovery_key);
      setPendingSession({ token: res.token, user: res.user });
      setMode('recovery-saved');
      setPin('');
      setConfirmPin('');
    } catch (err) {
      triggerError(err.message || 'Failed to initialize vault.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleRecover = async (e) => {
    e.preventDefault();
    setError('');
    if (!recoveryKeyInput.trim()) {
      return triggerError('Please enter your recovery key.');
    }
    if (pin.trim().length < 4) {
      return triggerError('New secret code must be at least 4 characters.');
    }
    if (pin !== confirmPin) {
      return triggerError('New secret codes do not match.');
    }
    setSubmitting(true);
    try {
      const res = await api.recoverVault(recoveryKeyInput.trim(), pin);
      setIssuedRecoveryKey(res.new_recovery_key);
      setPendingSession({ token: res.token, user: res.user });
      setMode('recovery-saved');
      setPin('');
      setConfirmPin('');
      setRecoveryKeyInput('');
    } catch (err) {
      triggerError(err.message || 'Recovery failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const copyRecoveryKey = async () => {
    await navigator.clipboard.writeText(issuedRecoveryKey);
    setCopiedKey(true);
    setTimeout(() => setCopiedKey(false), 2000);
  };

  const downloadRecoveryKey = () => {
    const content = [
      'SECRET VAULT — EMERGENCY RECOVERY KEY',
      '======================================',
      `Generated: ${new Date().toISOString()}`,
      '',
      `Recovery Key: ${issuedRecoveryKey}`,
      '',
      'Keep this key in a safe offline place. It is only displayed once.',
      'You can use it to reset your secret PIN/password if forgotten.',
    ].join('\n');
    const blob = new Blob([content], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'secret-vault-recovery-key.txt';
    a.click();
    URL.revokeObjectURL(url);
  };

  const enterAfterRecovery = () => {
    if (!pendingSession) return;
    setLockState('unlocking');
    setTimeout(() => {
      applyAuthenticatedSession(pendingSession.token, pendingSession.user);
      pushToast('Vault initialized and unlocked!', 'success');
    }, 550);
  };

  const strength = getSecretStrength(pin);

  return (
    <div className="relative flex min-h-screen items-center justify-center overflow-hidden bg-[#050814] px-4 py-10 text-slate-100 vault-bg-mesh">
      {/* Animated background orbs */}
      <div className="pointer-events-none absolute -left-24 top-16 h-80 w-80 rounded-full bg-violet-600/20 blur-[110px]" />
      <div className="pointer-events-none absolute -right-24 bottom-12 h-96 w-96 rounded-full bg-blue-600/20 blur-[120px]" />

      <motion.div
        initial={{ opacity: 0, y: 20, scale: 0.98 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.45 }}
        className="relative z-10 w-full max-w-md"
      >
        <div className="rounded-3xl border border-white/15 bg-slate-900/75 p-7 shadow-2xl shadow-black/60 backdrop-blur-2xl sm:p-8">
          {/* Header & Animated Lock */}
          <div className="flex flex-col items-center text-center">
            <LockAnimation state={lockState} />
            <div className="mt-4 inline-flex items-center gap-1.5 rounded-full border border-violet-400/25 bg-violet-500/10 px-3 py-1 text-[11px] font-semibold uppercase tracking-widest text-violet-300">
              <ShieldCheck className="h-3.5 w-3.5" />
              Encrypted Digital Locker
            </div>
            <h1 className="mt-3 bg-gradient-to-r from-white via-violet-100 to-blue-200 bg-clip-text text-2xl font-extrabold tracking-tight text-transparent sm:text-3xl">
              SECRET VAULT
            </h1>
            <p className="mt-1 text-xs text-slate-400">
              {!statusLoading && !statusError && mode === 'setup' && 'First launch — create your master secret code'}
              {!statusLoading && !statusError && mode === 'login' && `${vaultNameDisplay} • Enter secret PIN or password`}
              {mode === 'recover' && 'Recover vault access using your 24-character key'}
              {mode === 'recovery-saved' && 'Save your one-time emergency recovery key'}
            </p>
          </div>

          {statusLoading ? (
            <div className="mt-8 flex justify-center py-8">
              <div className="h-7 w-7 animate-spin rounded-full border-2 border-violet-500 border-t-transparent" />
            </div>
          ) : statusError ? (
            <div className="mt-6 space-y-4">
              <div role="alert" className="flex items-start gap-2 rounded-xl border border-amber-400/30 bg-amber-500/10 p-4 text-sm text-amber-200">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                <p>The vault server is unavailable. Sign-in and setup are paused until it reconnects.</p>
              </div>
              <button type="button" onClick={loadStatus} className="vault-btn-primary w-full py-3">
                Retry connection
              </button>
            </div>
          ) : (
            <AnimatePresence mode="wait">
              {mode === 'recovery-saved' ? (
                <motion.div
                  key="recovery-saved"
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="mt-6 space-y-4"
                >
                  <div className="rounded-2xl border border-amber-400/30 bg-amber-500/10 p-4 text-xs text-amber-200">
                    <p className="font-semibold text-amber-300">Important: Save this Recovery Key now</p>
                    <p className="mt-1 opacity-90">
                      This key is shown only once and lets you regain access if you forget your secret code.
                    </p>
                  </div>

                  <div className="rounded-2xl border border-violet-400/30 bg-black/50 p-4 text-center">
                    <p className="font-mono text-sm font-bold tracking-wider text-violet-200 sm:text-base select-all">
                      {issuedRecoveryKey}
                    </p>
                  </div>

                  <div className="grid grid-cols-2 gap-2.5">
                    <button
                      type="button"
                      onClick={copyRecoveryKey}
                      className="flex items-center justify-center gap-2 rounded-xl border border-white/15 bg-white/[0.06] px-3 py-2.5 text-xs font-semibold text-white transition hover:bg-white/10"
                    >
                      {copiedKey ? <Check className="h-4 w-4 text-emerald-400" /> : <Copy className="h-4 w-4" />}
                      {copiedKey ? 'Copied!' : 'Copy Key'}
                    </button>
                    <button
                      type="button"
                      onClick={downloadRecoveryKey}
                      className="flex items-center justify-center gap-2 rounded-xl border border-white/15 bg-white/[0.06] px-3 py-2.5 text-xs font-semibold text-white transition hover:bg-white/10"
                    >
                      <Download className="h-4 w-4" />
                      Download .txt
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={enterAfterRecovery}
                    className="vault-btn-primary w-full py-3"
                  >
                    <Unlock className="h-4 w-4" />
                    I Saved My Key — Enter Vault
                  </button>
                </motion.div>
              ) : mode === 'setup' ? (
                <motion.form
                  key="setup"
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  onSubmit={handleSetup}
                  className="mt-6 space-y-4"
                >
                  <div>
                    <label className="mb-1.5 block text-xs font-medium text-slate-300">
                      Vault Name
                    </label>
                    <input
                      type="text"
                      value={vaultName}
                      onChange={(e) => setVaultName(e.target.value)}
                      placeholder="My Secret Vault"
                      className="vault-input !bg-white/[0.05] !text-white !border-white/15"
                      required
                    />
                  </div>

                  <div>
                    <label className="mb-1.5 block text-xs font-medium text-slate-300">
                      Create Secret PIN or Password
                    </label>
                    <div className="relative">
                      <input
                        type={showPin ? 'text' : 'password'}
                        value={pin}
                        onChange={(e) => setPin(e.target.value)}
                        placeholder="Minimum 4 characters"
                        className="vault-input !bg-white/[0.05] !text-white !border-white/15 pr-11 font-mono"
                        autoFocus
                        required
                      />
                      <button
                        type="button"
                        onClick={() => setShowPin((s) => !s)}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white"
                        aria-label={showPin ? 'Hide password' : 'Show password'}
                      >
                        {showPin ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                      </button>
                    </div>
                    {pin && (
                      <div className="mt-2 flex items-center gap-2">
                        <div className="flex flex-1 gap-1">
                          {[1, 2, 3, 4, 5].map((lvl) => (
                            <div
                              key={lvl}
                              className={`h-1 flex-1 rounded-full transition-colors ${
                                lvl <= strength.score ? strength.color : 'bg-white/10'
                              }`}
                            />
                          ))}
                        </div>
                        <span className="text-[11px] font-medium text-slate-400">
                          {strength.label}
                        </span>
                      </div>
                    )}
                  </div>

                  <div>
                    <label className="mb-1.5 block text-xs font-medium text-slate-300">
                      Confirm Secret Code
                    </label>
                    <input
                      type={showPin ? 'text' : 'password'}
                      value={confirmPin}
                      onChange={(e) => setConfirmPin(e.target.value)}
                      placeholder="Re-enter secret code"
                      className="vault-input !bg-white/[0.05] !text-white !border-white/15 font-mono"
                      required
                    />
                  </div>

                  {error && (
                    <div className="flex items-center gap-2 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-300">
                      <AlertCircle className="h-4 w-4 shrink-0" />
                      <span>{error}</span>
                    </div>
                  )}

                  <button type="submit" disabled={submitting} className="vault-btn-primary w-full py-3">
                    <Sparkles className="h-4 w-4" />
                    {submitting ? 'Encrypting Vault...' : 'Create Secret Vault'}
                  </button>
                </motion.form>
              ) : mode === 'recover' ? (
                <motion.form
                  key="recover"
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  onSubmit={handleRecover}
                  className="mt-6 space-y-4"
                >
                  <div>
                    <label className="mb-1.5 block text-xs font-medium text-slate-300">
                      24-Character Recovery Key
                    </label>
                    <input
                      type="text"
                      value={recoveryKeyInput}
                      onChange={(e) => setRecoveryKeyInput(e.target.value)}
                      placeholder="XXXX-XXXX-XXXX-XXXX-XXXX-XXXX"
                      className="vault-input !bg-white/[0.05] !text-white !border-white/15 font-mono uppercase"
                      autoFocus
                      required
                    />
                  </div>

                  <div>
                    <label className="mb-1.5 block text-xs font-medium text-slate-300">
                      New Secret PIN or Password
                    </label>
                    <div className="relative">
                      <input
                        type={showPin ? 'text' : 'password'}
                        value={pin}
                        onChange={(e) => setPin(e.target.value)}
                        placeholder="Minimum 4 characters"
                        className="vault-input !bg-white/[0.05] !text-white !border-white/15 pr-11 font-mono"
                        required
                      />
                      <button
                        type="button"
                        onClick={() => setShowPin((s) => !s)}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white"
                      >
                        {showPin ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                      </button>
                    </div>
                  </div>

                  <div>
                    <label className="mb-1.5 block text-xs font-medium text-slate-300">
                      Confirm New Secret Code
                    </label>
                    <input
                      type={showPin ? 'text' : 'password'}
                      value={confirmPin}
                      onChange={(e) => setConfirmPin(e.target.value)}
                      placeholder="Re-enter new secret code"
                      className="vault-input !bg-white/[0.05] !text-white !border-white/15 font-mono"
                      required
                    />
                  </div>

                  {error && (
                    <div className="flex items-center gap-2 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-300">
                      <AlertCircle className="h-4 w-4 shrink-0" />
                      <span>{error}</span>
                    </div>
                  )}

                  <button type="submit" disabled={submitting} className="vault-btn-primary w-full py-3">
                    <KeyRound className="h-4 w-4" />
                    {submitting ? 'Verifying Key...' : 'Reset Code & Unlock'}
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setError('');
                      setMode('login');
                    }}
                    className="flex w-full items-center justify-center gap-1.5 text-xs text-slate-400 hover:text-white"
                  >
                    <ArrowLeft className="h-3.5 w-3.5" />
                    Back to Vault Login
                  </button>
                </motion.form>
              ) : (
                <motion.form
                  key="login"
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  onSubmit={handleLogin}
                  className="mt-6 space-y-4"
                >
                  <div>
                    <label className="mb-1.5 block text-xs font-medium text-slate-300">
                      Secret PIN / Password
                    </label>
                    <div className="relative">
                      <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                      <input
                        type={showPin ? 'text' : 'password'}
                        value={pin}
                        onChange={(e) => setPin(e.target.value)}
                        placeholder="Enter your secret code"
                        disabled={retryAfter > 0}
                        className="vault-input !bg-white/[0.05] !text-white !border-white/15 pl-10 pr-11 font-mono tracking-wider"
                        autoFocus
                        required
                      />
                      <button
                        type="button"
                        onClick={() => setShowPin((s) => !s)}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white"
                        aria-label={showPin ? 'Hide password' : 'Show password'}
                      >
                        {showPin ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                      </button>
                    </div>
                  </div>

                  {error && (
                    <motion.div
                      initial={{ opacity: 0, y: -4 }}
                      animate={{ opacity: 1, y: 0 }}
                      className="flex items-center gap-2 rounded-xl border border-rose-500/35 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-300"
                    >
                      <AlertCircle className="h-4 w-4 shrink-0" />
                      <span>
                        {retryAfter > 0
                          ? `Vault temporarily locked. Try again in ${retryAfter}s.`
                          : error}
                      </span>
                    </motion.div>
                  )}

                  <button
                    type="submit"
                    disabled={submitting || retryAfter > 0}
                    className="vault-btn-primary w-full py-3"
                  >
                    <Unlock className="h-4 w-4" />
                    {submitting
                      ? 'Verifying...'
                      : retryAfter > 0
                      ? `Locked (${retryAfter}s)`
                      : 'Unlock Vault'}
                  </button>

                  <div className="pt-2 text-center">
                    <button
                      type="button"
                      onClick={() => {
                        setError('');
                        setPin('');
                        setMode('recover');
                      }}
                      className="inline-flex items-center gap-1.5 text-xs font-medium text-violet-400 hover:text-violet-300"
                    >
                      <KeyRound className="h-3.5 w-3.5" />
                      Forgot secret code? Recover with key
                    </button>
                  </div>
                </motion.form>
              )}
            </AnimatePresence>
          )}
        </div>

        <p className="mt-4 text-center text-[11px] text-slate-500">
          Protected with scrypt key derivation & AES-256-GCM encrypted local storage
        </p>
      </motion.div>
    </div>
  );
}
