import React from 'react';
import { AlertCircle, RefreshCw } from 'lucide-react';

interface StartupScreenProps {
  stageLabel: string;
  error?: string | null;
  onRetry?: () => void;
}

export const StartupScreen: React.FC<StartupScreenProps> = ({ stageLabel, error, onRetry }) => {
  return (
    <div className="min-h-screen w-full flex flex-col items-center justify-center bg-[#11110F] text-[#F5F0E7] px-6 select-none">
      <div className="max-w-md w-full flex flex-col items-center text-center space-y-6">
        <div className="relative flex flex-col items-center">
          <h1 className="font-script text-7xl sm:text-8xl text-[#C5A46D] leading-none tracking-wide">
            Simple Chat
          </h1>
          <div className="w-44 h-px bg-gradient-to-r from-transparent via-[#C5A46D] to-transparent mt-4 animate-draw-line" />
        </div>

        <p className="font-editorial italic text-xl text-[#A7A094]">
          Private correspondence, crafted with quiet precision
        </p>

        {error ? (
          <div className="w-full bg-[#191816] border border-[#373229] rounded-2xl p-6 space-y-4 text-left">
            <div className="flex items-start gap-3">
              <AlertCircle className="w-5 h-5 text-red-400 shrink-0 mt-0.5" />
              <div className="space-y-1">
                <p className="text-sm font-medium text-[#F5F0E7]">Initialization interrupted</p>
                <p className="text-xs text-[#A7A094] leading-relaxed">{error}</p>
              </div>
            </div>
            {onRetry && (
              <button
                onClick={onRetry}
                className="w-full py-2.5 px-4 rounded-xl bg-[#C5A46D] text-[#11110F] text-sm font-medium inline-flex items-center justify-center gap-2 hover:opacity-90 transition"
              >
                <RefreshCw className="w-4 h-4" />
                Retry Connection
              </button>
            )}
          </div>
        ) : (
          <div className="flex items-center gap-3 pt-2">
            <svg className="w-4 h-4 text-[#C5A46D] animate-spin" viewBox="0 0 24 24" fill="none">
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
            <span className="text-xs tracking-wide text-[#A7A094]">{stageLabel}</span>
          </div>
        )}
      </div>
    </div>
  );
};
