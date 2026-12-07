import React from 'react';
import { NavLink } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import {
  CalendarDays,
  Files,
  FolderKanban,
  KeyRound,
  LayoutDashboard,
  Lock,
  Settings,
  Shield,
  UploadCloud,
  X,
} from 'lucide-react';
import { useVault } from '../context/VaultContext';

const NAV_ITEMS = [
  { to: '/', label: 'Dashboard', icon: LayoutDashboard, end: true },
  { to: '/files', label: 'All Files', icon: Files },
  { to: '/upload', label: 'Upload Files', icon: UploadCloud },
  { to: '/calendar', label: 'Diary Calendar', icon: CalendarDays },
  { to: '/categories', label: 'Categories & Notes', icon: FolderKanban },
  { to: '/settings', label: 'Settings & Backup', icon: Settings },
  { to: '/change-password', label: 'Change Secret Code', icon: KeyRound },
];

function SidebarContent({ onNavigate }) {
  const { user, logout } = useVault();

  return (
    <div className="flex h-full flex-col justify-between p-4">
      <div>
        {/* Brand */}
        <div className="mb-7 flex items-center gap-3 px-2 pt-1">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-violet-600 via-indigo-600 to-blue-600 text-white shadow-glow">
            <Shield className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <h1 className="truncate text-sm font-extrabold tracking-wider text-slate-900 dark:text-white">
              SECRET VAULT
            </h1>
            <p className="truncate text-[11px] font-medium text-violet-600 dark:text-violet-400">
              {user?.vault_name || 'Private Digital Locker'}
            </p>
          </div>
        </div>

        {/* Navigation */}
        <nav className="space-y-1.5">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                onClick={onNavigate}
                className={({ isActive }) =>
                  `group flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition-all ${
                    isActive
                      ? 'bg-gradient-to-r from-violet-600/20 via-indigo-600/15 to-blue-600/10 text-violet-700 dark:text-white border border-violet-500/30 shadow-sm'
                      : 'text-slate-600 hover:bg-slate-200/60 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-white/[0.06] dark:hover:text-white border border-transparent'
                  }`
                }
              >
                {({ isActive }) => (
                  <>
                    <Icon
                      className={`h-4 w-4 shrink-0 transition-colors ${
                        isActive
                          ? 'text-violet-600 dark:text-violet-400'
                          : 'text-slate-400 group-hover:text-slate-700 dark:group-hover:text-slate-200'
                      }`}
                    />
                    <span className="truncate">{item.label}</span>
                  </>
                )}
              </NavLink>
            );
          })}
        </nav>
      </div>

      {/* Bottom Security Badge & Lock */}
      <div className="space-y-3 pt-4 border-t border-slate-200/80 dark:border-white/10">
        <div className="rounded-xl border border-emerald-500/20 bg-emerald-500/10 px-3 py-2.5 text-xs text-emerald-700 dark:text-emerald-300">
          <div className="flex items-center gap-2 font-semibold">
            <span className="h-2 w-2 rounded-full bg-emerald-400 animate-pulse" />
            AES-256 Encrypted Storage
          </div>
          <p className="mt-0.5 text-[11px] opacity-80">
            Private local vault • Zero public URLs
          </p>
        </div>

        <button
          onClick={logout}
          className="flex w-full items-center justify-center gap-2 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3.5 py-2.5 text-sm font-semibold text-rose-600 transition hover:bg-rose-500/20 dark:text-rose-300"
        >
          <Lock className="h-4 w-4" />
          Lock Vault Now
        </button>
      </div>
    </div>
  );
}

export default function Sidebar({ mobileOpen, onCloseMobile }) {
  return (
    <>
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:w-64 lg:shrink-0 lg:flex-col border-r border-slate-200/80 bg-white/75 backdrop-blur-xl dark:border-white/10 dark:bg-[#070B18]/85">
        <SidebarContent />
      </aside>

      {/* Mobile Drawer */}
      <AnimatePresence>
        {mobileOpen && (
          <div className="fixed inset-0 z-40 flex lg:hidden">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={onCloseMobile}
              className="fixed inset-0 bg-black/60 backdrop-blur-sm"
            />
            <motion.aside
              initial={{ x: -280 }}
              animate={{ x: 0 }}
              exit={{ x: -280 }}
              transition={{ type: 'spring', damping: 28, stiffness: 280 }}
              className="relative z-50 flex w-72 flex-col border-r border-slate-200/80 bg-white dark:border-white/10 dark:bg-[#070B18]"
            >
              <button
                onClick={onCloseMobile}
                className="absolute right-3 top-4 rounded-lg p-1.5 text-slate-400 hover:bg-slate-200/60 dark:hover:bg-white/10"
                aria-label="Close navigation menu"
              >
                <X className="h-5 w-5" />
              </button>
              <SidebarContent onNavigate={onCloseMobile} />
            </motion.aside>
          </div>
        )}
      </AnimatePresence>
    </>
  );
}
