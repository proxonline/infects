import React, { useState, useRef, useEffect } from 'react';
import { Mic, Square, Trash2, Send, AlertCircle } from 'lucide-react';
import { formatDuration } from '../../utils/format';

interface VoiceRecorderProps {
  onSendVoiceNote: (blob: Blob, durationSec: number, mimeType: string) => Promise<void>;
  onCancel: () => void;
}

export const VoiceRecorder: React.FC<VoiceRecorderProps> = ({ onSendVoiceNote, onCancel }) => {
  const [recording, setRecording] = useState(false);
  const [duration, setDuration] = useState(0);
  const [recordedBlob, setRecordedBlob] = useState<Blob | null>(null);
  const [mimeType, setMimeType] = useState('audio/webm');
  const [error, setError] = useState('');
  const [sending, setSending] = useState(false);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const startTimeRef = useRef<number>(0);

  useEffect(() => {
    startRecording();
    return () => {
      stopTracks();
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, []);

  const stopTracks = () => {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
  };

  const startRecording = async () => {
    setError('');
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      setError('Voice recording is not supported in this browser.');
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;

      const supportedType = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
        ? 'audio/webm;codecs=opus'
        : MediaRecorder.isTypeSupported('audio/mp4')
        ? 'audio/mp4'
        : 'audio/webm';
      setMimeType(supportedType);

      const recorder = new MediaRecorder(stream, { mimeType: supportedType });
      mediaRecorderRef.current = recorder;
      chunksRef.current = [];

      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) chunksRef.current.push(e.data);
      };

      recorder.onstop = () => {
        const blob = new Blob(chunksRef.current, { type: supportedType });
        if (blob.size > 0) {
          setRecordedBlob(blob);
        } else {
          setError('Recorded audio was empty.');
        }
        stopTracks();
      };

      recorder.onerror = () => {
        setError('Recording failed unexpectedly.');
        setRecording(false);
        stopTracks();
      };

      recorder.start(200);
      startTimeRef.current = Date.now();
      setRecording(true);
      timerRef.current = setInterval(() => {
        setDuration(Math.floor((Date.now() - startTimeRef.current) / 1000));
      }, 250);
    } catch (err: any) {
      setError(
        err?.name === 'NotAllowedError'
          ? 'Microphone permission was denied. Allow microphone access to record voice notes.'
          : err?.message || 'Unable to access microphone.'
      );
    }
  };

  const stopRecording = () => {
    if (timerRef.current) clearInterval(timerRef.current);
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
    }
    setRecording(false);
  };

  const handleSend = async () => {
    if (!recordedBlob || recordedBlob.size === 0) return;
    setSending(true);
    try {
      await onSendVoiceNote(recordedBlob, Math.max(1, duration), mimeType);
    } catch (err: any) {
      setError(err?.message || 'Failed to send voice note.');
      setSending(false);
    }
  };

  if (error) {
    return (
      <div className="flex items-center justify-between gap-3 px-4 py-3 bg-red-500/10 border border-red-500/25 rounded-xl text-xs text-red-300">
        <div className="flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
        <button onClick={onCancel} className="px-3 py-1 rounded-lg bg-[var(--bg-elevated)] text-[var(--text-primary)]">
          Close
        </button>
      </div>
    );
  }

  return (
    <div className="flex items-center justify-between gap-3 px-4 py-2.5 bg-[var(--bg-elevated)] border border-[var(--border-subtle)] rounded-xl">
      <div className="flex items-center gap-3">
        <span className={`w-2.5 h-2.5 rounded-full ${recording ? 'bg-red-500 animate-pulse' : 'bg-[var(--accent)]'}`} />
        <Mic className="w-4 h-4 text-[var(--accent)]" />
        <span className="text-sm font-mono tabular-nums text-[var(--text-primary)]">
          {formatDuration(duration)}
        </span>
        <span className="text-xs text-[var(--text-secondary)]">
          {recording ? 'Recording...' : 'Ready to send'}
        </span>
      </div>

      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={onCancel}
          disabled={sending}
          title="Discard voice note"
          className="p-2 rounded-lg text-[var(--text-secondary)] hover:text-red-400 transition"
        >
          <Trash2 className="w-4 h-4" />
        </button>

        {recording ? (
          <button
            type="button"
            onClick={stopRecording}
            title="Stop recording"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-red-500/15 text-red-400 border border-red-500/30 text-xs font-medium"
          >
            <Square className="w-3.5 h-3.5 fill-current" />
            Stop
          </button>
        ) : (
          <button
            type="button"
            onClick={handleSend}
            disabled={!recordedBlob || sending}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[var(--accent)] text-[var(--accent-contrast)] text-xs font-medium disabled:opacity-50"
          >
            <Send className="w-3.5 h-3.5" />
            {sending ? 'Sending...' : 'Send'}
          </button>
        )}
      </div>
    </div>
  );
};
