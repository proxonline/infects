import React from 'react';
import { X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';

interface ConfirmDialogProps {
  open: boolean;
  title: string;
  description: string;
  confirmLabel?: string;
  cancelLabel?: string;
  destructive?: boolean;
  loading?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

export const ConfirmDialog: React.FC<ConfirmDialogProps> = ({
  open,
  title,
  description,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  destructive = false,
  loading = false,
  onConfirm,
  onCancel,
}) => {
  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2 }}
          className="fixed inset-0 z-[90] flex items-center justify-center bg-black/70 backdrop-blur-md p-4"
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.92, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.94, y: 8 }}
            transition={{ type: 'spring', stiffness: 400, damping: 28 }}
            className="w-full max-w-md glass-elevated bg-[var(--bg-secondary)] border border-[var(--border-subtle)] rounded-2xl p-6 shadow-2xl space-y-5"
          >
            <div className="flex items-start justify-between gap-4">
              <div>
                <h3 className="font-editorial text-xl font-semibold text-[var(--text-primary)]">
                  {title}
                </h3>
                <p className="text-sm text-[var(--text-secondary)] mt-1.5 leading-relaxed">
                  {description}
                </p>
              </div>
              <motion.button
                whileTap={{ scale: 0.88 }}
                onClick={onCancel}
                disabled={loading}
                className="p-1.5 rounded-lg text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)]"
              >
                <X className="w-4 h-4" />
              </motion.button>
            </div>
            <div className="flex items-center justify-end gap-3 pt-2">
              <motion.button
                whileTap={{ scale: 0.95 }}
                onClick={onCancel}
                disabled={loading}
                className="px-4 py-2 rounded-xl border border-[var(--border-subtle)] text-sm font-medium text-[var(--text-primary)] hover:bg-[var(--bg-elevated)]"
              >
                {cancelLabel}
              </motion.button>
              <motion.button
                whileTap={{ scale: 0.95 }}
                onClick={onConfirm}
                disabled={loading}
                className={`px-4 py-2 rounded-xl text-sm font-medium ${
                  destructive
                    ? 'bg-red-600 text-white hover:bg-red-500 shadow-[0_6px_20px_-4px_rgba(220,38,38,0.5)]'
                    : 'bg-[var(--accent)] text-[var(--accent-contrast)]'
                } disabled:opacity-50`}
              >
                {loading ? 'Please wait...' : confirmLabel}
              </motion.button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
