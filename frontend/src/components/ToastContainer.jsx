import React from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { AlertTriangle, CheckCircle2, Info, X, XCircle } from 'lucide-react';
import { useVault } from '../context/VaultContext';

const ICONS = {
  success: { Icon: CheckCircle2, color: 'text-emerald-400 border-emerald-500/30 bg-emerald-500/10' },
  error: { Icon: XCircle, color: 'text-rose-400 border-rose-500/30 bg-rose-500/10' },
  warning: { Icon: AlertTriangle, color: 'text-amber-400 border-amber-500/30 bg-amber-500/10' },
  info: { Icon: Info, color: 'text-violet-400 border-violet-500/30 bg-violet-500/10' },
};

export default function ToastContainer() {
  const { toasts, dismissToast } = useVault();

  return (
    <div className="pointer-events-none fixed bottom-5 right-5 z-50 flex max-w-sm flex-col gap-2.5">
      <AnimatePresence>
        {toasts.map((t) => {
          const cfg = ICONS[t.type] || ICONS.info;
          const Icon = cfg.Icon;
          return (
            <motion.div
              key={t.id}
              initial={{ opacity: 0, y: 18, scale: 0.95 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, x: 40, scale: 0.95 }}
              className="pointer-events-auto flex items-center gap-3 rounded-xl border border-slate-200/80 bg-white/95 px-4 py-3 text-sm shadow-2xl backdrop-blur-xl dark:border-white/15 dark:bg-slate-900/95"
            >
              <span className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border ${cfg.color}`}>
                <Icon className="h-4 w-4" />
              </span>
              <p className="flex-1 text-slate-800 dark:text-slate-100">{t.message}</p>
              <button
                onClick={() => dismissToast(t.id)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-200/60 hover:text-slate-600 dark:hover:bg-white/10 dark:hover:text-white"
                aria-label="Dismiss notification"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </motion.div>
          );
        })}
      </AnimatePresence>
    </div>
  );
}
