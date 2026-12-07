import React from 'react';
import { motion } from 'framer-motion';
import { ShieldCheck } from 'lucide-react';

export default function LockAnimation({ state = 'locked' }) {
  // state: 'locked' | 'error' | 'unlocking'
  const isUnlocking = state === 'unlocking';
  const isError = state === 'error';

  return (
    <motion.div
      animate={
        isError
          ? { x: [0, -10, 10, -8, 8, -4, 4, 0] }
          : isUnlocking
          ? { scale: [1, 1.08, 0.96, 1.15], opacity: [1, 1, 1, 0.9] }
          : { y: [0, -4, 0] }
      }
      transition={
        isError
          ? { duration: 0.45 }
          : isUnlocking
          ? { duration: 0.65, ease: 'easeInOut' }
          : { duration: 4, repeat: Infinity, ease: 'easeInOut' }
      }
      className="relative flex h-24 w-24 items-center justify-center"
    >
      {/* Ambient pulsing glow rings */}
      <motion.div
        animate={{
          scale: isUnlocking ? [1, 1.8] : [1, 1.18, 1],
          opacity: isUnlocking ? [0.6, 0] : [0.35, 0.65, 0.35],
        }}
        transition={{
          duration: isUnlocking ? 0.6 : 3,
          repeat: isUnlocking ? 0 : Infinity,
          ease: 'easeInOut',
        }}
        className={`absolute inset-0 rounded-full blur-xl ${
          isError
            ? 'bg-rose-500/40'
            : isUnlocking
            ? 'bg-emerald-400/50'
            : 'bg-gradient-to-tr from-violet-600/50 to-blue-500/40'
        }`}
      />

      {/* Rotating orbital ring */}
      <motion.div
        animate={{ rotate: 360 }}
        transition={{ duration: 16, repeat: Infinity, ease: 'linear' }}
        className={`absolute inset-0 rounded-full border border-dashed ${
          isError
            ? 'border-rose-400/50'
            : isUnlocking
            ? 'border-emerald-400/70'
            : 'border-violet-400/35'
        }`}
      />

      {/* Padlock Body */}
      <div
        className={`relative flex h-16 w-16 items-center justify-center rounded-2xl border backdrop-blur-md shadow-2xl ${
          isError
            ? 'border-rose-400/50 bg-rose-950/60'
            : isUnlocking
            ? 'border-emerald-400/60 bg-emerald-950/60'
            : 'border-white/20 bg-gradient-to-b from-slate-800/90 to-slate-950/95'
        }`}
      >
        {isUnlocking ? (
          <motion.div
            initial={{ scale: 0.5, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            className="text-emerald-400"
          >
            <ShieldCheck className="h-8 w-8" />
          </motion.div>
        ) : (
          <svg
            viewBox="0 0 48 48"
            className="h-9 w-9"
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
          >
            {/* Shackle */}
            <motion.path
              d="M15 21V15C15 10.0294 19.0294 6 24 6C28.9706 6 33 10.0294 33 15V21"
              stroke={isError ? '#FB7185' : '#A78BFA'}
              strokeWidth="3.5"
              strokeLinecap="round"
              animate={isUnlocking ? { y: -5 } : { y: 0 }}
            />
            {/* Lock Case */}
            <rect
              x="10"
              y="20"
              width="28"
              height="21"
              rx="6"
              fill="url(#vaultLockGrad)"
              stroke={isError ? '#FDA4AF' : 'rgba(255,255,255,0.25)'}
              strokeWidth="1.5"
            />
            {/* Keyhole */}
            <circle cx="24" cy="29" r="2.6" fill="#0F172A" />
            <path
              d="M24 31V35"
              stroke="#0F172A"
              strokeWidth="2.4"
              strokeLinecap="round"
            />
            <defs>
              <linearGradient
                id="vaultLockGrad"
                x1="10"
                y1="20"
                x2="38"
                y2="41"
                gradientUnits="userSpaceOnUse"
              >
                <stop stopColor={isError ? '#F43F5E' : '#8B5CF6'} />
                <stop offset="1" stopColor={isError ? '#BE123C' : '#2563EB'} />
              </linearGradient>
            </defs>
          </svg>
        )}
      </div>
    </motion.div>
  );
}
