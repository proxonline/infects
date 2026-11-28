import React from 'react';
import { AlertCircle, RefreshCw } from 'lucide-react';
import { motion } from 'motion/react';
import { AmbientBackdrop } from '../shared/AmbientBackdrop';

interface StartupScreenProps {
  stageLabel: string;
  error?: string | null;
  onRetry?: () => void;
}

export const StartupScreen: React.FC<StartupScreenProps> = ({ stageLabel, error, onRetry }) => {
  return (
    <div className="relative min-h-screen w-full flex flex-col items-center justify-center bg-[var(--bg-primary)] text-[var(--text-primary)] px-6 select-none overflow-hidden">
      <AmbientBackdrop />

      <motion.div
        initial={{ opacity: 0, y: 18, scale: 0.97 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
        className="relative z-10 max-w-md w-full flex flex-col items-center text-center space-y-6"
      >
        <div className="relative flex flex-col items-center">
          <motion.h1
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.65, ease: [0.22, 1, 0.36, 1] }}
            className="font-script text-7xl sm:text-8xl text-[var(--accent)] glow-text leading-none tracking-wide"
          >
            Simple Chat
          </motion.h1>
          <div className="w-48 h-px bg-gradient-to-r from-transparent via-[var(--accent)] to-transparent mt-4 animate-draw-line" />
        </div>

        <motion.p
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 0.2, duration: 0.5 }}
          className="font-editorial italic text-xl text-[var(--text-secondary)]"
        >
          Private correspondence, crafted with quiet precision
        </motion.p>

        {error ? (
          <motion.div
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            className="w-full glass-elevated border border-[var(--border-subtle)] rounded-2xl p-6 space-y-4 text-left"
          >
            <div className="flex items-start gap-3">
              <AlertCircle className="w-5 h-5 text-red-400 shrink-0 mt-0.5" />
              <div className="space-y-1">
                <p className="text-sm font-medium text-[var(--text-primary)]">Initialization interrupted</p>
                <p className="text-xs text-[var(--text-secondary)] leading-relaxed">{error}</p>
              </div>
            </div>
            {onRetry && (
              <motion.button
                whileHover={{ scale: 1.02 }}
                whileTap={{ scale: 0.96 }}
                onClick={onRetry}
                className="w-full py-2.5 px-4 rounded-xl bg-[var(--accent)] text-[var(--accent-contrast)] text-sm font-medium inline-flex items-center justify-center gap-2"
              >
                <RefreshCw className="w-4 h-4" />
                Retry Connection
              </motion.button>
            )}
          </motion.div>
        ) : (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ delay: 0.25 }}
            className="flex items-center gap-3 pt-2 px-4 py-2 rounded-full glass-card border border-[var(--border-subtle)]"
          >
            <svg className="w-4 h-4 text-[var(--accent)] animate-spin" viewBox="0 0 24 24" fill="none">
              <circle
                className="opacity-20"
                cx="12"
                cy="12"
                r="10"
                stroke="currentColor"
                strokeWidth="2"
              />
              <path
                className="opacity-90"
                fill="currentColor"
                d="M4 12a8 8 0 018-8v2a6 6 0 00-6 6H4z"
              />
            </svg>
            <span className="text-xs tracking-wide text-[var(--text-secondary)]">{stageLabel}</span>
          </motion.div>
        )}
      </motion.div>
    </div>
  );
};
