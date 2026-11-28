import React, { useState, useRef, useEffect, useMemo } from 'react';
import { Play, Pause, Download, FileAudio, Loader2, AlertCircle } from 'lucide-react';
import { formatDuration } from '../../utils/format';
import { useResolvedMediaUrl } from '../../utils/media';
import { fetchApiJson } from '../../utils/http';
import { auth } from '../../firebase';

interface AudioPlayerProps {
  src: string;
  durationHint?: number;
  isOutgoing?: boolean;
  mimeType?: string;
  fileName?: string;
}

export const AudioPlayer: React.FC<AudioPlayerProps> = ({
  src,
  durationHint = 0,
  isOutgoing = false,
  mimeType = 'audio/webm',
  fileName,
}) => {
  const { resolvedUrl, loading: resolvingAudio, failed: resolveFailed } = useResolvedMediaUrl(src);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [playing, setPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(durationHint);
  const [rate, setRate] = useState<1 | 1.5 | 2>(1);
  const [transcript, setTranscript] = useState('');
  const [transcribing, setTranscribing] = useState(false);
  const [transcribeError, setTranscribeError] = useState('');
  const [playError, setPlayError] = useState('');

  useEffect(() => {
    setPlayError(resolveFailed ? 'Audio unavailable on this device.' : '');
  }, [resolveFailed, src]);

  // Deterministic waveform profile seeded by src so each audio note has its own organic silhouette
  const waveformBars = useMemo(() => {
    let seed = 7;
    for (let i = 0; i < src.length; i++) {
      seed = (seed * 31 + src.charCodeAt(i)) % 997;
    }
    return Array.from({ length: 28 }, (_, idx) => {
      const n = Math.abs(Math.sin(seed * 0.13 + idx * 0.72) * 0.7 + Math.cos(idx * 1.4) * 0.3);
      return Math.max(22, Math.round(n * 100));
    });
  }, [src]);

  useEffect(() => {
    const el = audioRef.current;
    if (!el) return;
    const onTime = () => setCurrentTime(el.currentTime);
    const onLoaded = () => {
      if (isFinite(el.duration) && el.duration > 0) setDuration(el.duration);
      setPlayError('');
    };
    const onEnded = () => setPlaying(false);
    const onErr = () => {
      setPlaying(false);
      setPlayError('Unable to stream audio. Try downloading.');
    };

    el.addEventListener('timeupdate', onTime);
    el.addEventListener('loadedmetadata', onLoaded);
    el.addEventListener('ended', onEnded);
    el.addEventListener('error', onErr);
    return () => {
      el.removeEventListener('timeupdate', onTime);
      el.removeEventListener('loadedmetadata', onLoaded);
      el.removeEventListener('ended', onEnded);
      el.removeEventListener('error', onErr);
    };
  }, [resolvedUrl]);

  const togglePlay = async () => {
    const el = audioRef.current;
    if (!el) return;
    setPlayError('');
    if (playing) {
      el.pause();
      setPlaying(false);
    } else {
      try {
        await el.play();
        setPlaying(true);
      } catch (err: any) {
        setPlayError(err?.message || 'Audio playback failed.');
        setPlaying(false);
      }
    }
  };

  const cycleRate = () => {
    const next: 1 | 1.5 | 2 = rate === 1 ? 1.5 : rate === 1.5 ? 2 : 1;
    setRate(next);
    if (audioRef.current) audioRef.current.playbackRate = next;
  };

  const handleBarSeek = (barIndex: number) => {
    const total = Math.max(1, duration);
    const target = ((barIndex + 0.5) / waveformBars.length) * total;
    setCurrentTime(target);
    if (audioRef.current) audioRef.current.currentTime = target;
  };

  const handleTranscribe = async () => {
    if (transcript || transcribing || !resolvedUrl) return;
    setTranscribing(true);
    setTranscribeError('');
    try {
      const resp = await fetch(resolvedUrl);
      const blob = await resp.blob();
      const base64 = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onloadend = () => {
          const r = reader.result as string;
          resolve(r.includes(',') ? r.split(',')[1] : r);
        };
        reader.onerror = () => reject(new Error('Failed to load audio.'));
        reader.readAsDataURL(blob);
      });

      const idToken = await auth.currentUser?.getIdToken();
      const { resp: apiRes, data } = await fetchApiJson<{ text?: string; error?: string }>('/api/ai/transcribe', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(idToken ? { Authorization: `Bearer ${idToken}` } : {}),
        },
        body: JSON.stringify({ mimeType: blob.type || mimeType, data: base64 }),
      });
      if (!apiRes.ok) throw new Error(data.error || 'Transcription failed');
      setTranscript(data.text || 'No speech detected.');
    } catch (err: any) {
      setTranscribeError(err?.message || 'Unable to transcribe audio.');
    } finally {
      setTranscribing(false);
    }
  };

  const progressRatio = duration > 0 ? Math.min(1, currentTime / duration) : 0;

  return (
    <div className="space-y-2 min-w-[250px] sm:min-w-[280px]">
      <audio ref={audioRef} src={resolvedUrl || undefined} preload="metadata" />
      {fileName && (
        <p className="text-[11px] font-medium truncate opacity-90">{fileName}</p>
      )}
      <div className="flex items-center gap-2.5">
        <button
          type="button"
          onClick={togglePlay}
          disabled={resolvingAudio || !resolvedUrl}
          aria-label={playing ? 'Pause audio' : 'Play audio'}
          className={`w-9 h-9 rounded-full flex items-center justify-center shrink-0 transition disabled:opacity-50 ${
            isOutgoing
              ? 'bg-[var(--accent-contrast)]/15 text-[var(--bubble-out-text)]'
              : 'bg-[var(--accent)] text-[var(--accent-contrast)]'
          }`}
        >
          {resolvingAudio ? (
            <Loader2 className="w-4 h-4 animate-spin" />
          ) : playing ? (
            <Pause className="w-4 h-4" />
          ) : (
            <Play className="w-4 h-4 ml-0.5" />
          )}
        </button>

        <div className="flex-1 min-w-0 space-y-1">
          {/* Interactive Waveform Scrub Bars */}
          <div
            className="flex items-center gap-[2px] h-7 cursor-pointer"
            role="slider"
            aria-label="Audio waveform progress"
            aria-valuemin={0}
            aria-valuemax={Math.max(1, Math.round(duration))}
            aria-valuenow={Math.round(currentTime)}
          >
            {waveformBars.map((heightPct, idx) => {
              const barProgress = (idx + 1) / waveformBars.length;
              const active = barProgress <= progressRatio;
              return (
                <button
                  key={idx}
                  type="button"
                  onClick={() => handleBarSeek(idx)}
                  aria-label={`Seek to ${Math.round(barProgress * 100)}%`}
                  className="flex-1 h-full flex items-center justify-center group/bar"
                >
                  <span
                    className={`w-full rounded-full transition-all ${
                      active ? 'opacity-100 scale-y-105' : 'opacity-35 group-hover/bar:opacity-70'
                    }`}
                    style={{
                      height: `${heightPct}%`,
                      backgroundColor: 'currentColor',
                    }}
                  />
                </button>
              );
            })}
          </div>
          <div className="flex items-center justify-between text-[10px] opacity-80 tabular-nums">
            <span>{formatDuration(currentTime)}</span>
            <span>{formatDuration(duration)}</span>
          </div>
        </div>

        <button
          type="button"
          onClick={cycleRate}
          title="Playback speed"
          className="px-1.5 py-0.5 rounded text-[10px] font-mono border border-current/25 hover:opacity-80"
        >
          {rate}x
        </button>

        <a
          href={resolvedUrl || src}
          download={fileName || 'audio-note.webm'}
          target="_blank"
          rel="noreferrer"
          title="Download audio"
          className="p-1.5 rounded-lg hover:opacity-75"
        >
          <Download className="w-3.5 h-3.5" />
        </a>
      </div>

      {playError && (
        <p className="text-[11px] text-red-400 flex items-center gap-1">
          <AlertCircle className="w-3 h-3 shrink-0" />
          {playError}
        </p>
      )}

      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={handleTranscribe}
          disabled={transcribing}
          className="inline-flex items-center gap-1 text-[11px] opacity-80 hover:opacity-100 underline"
        >
          {transcribing ? <Loader2 className="w-3 h-3 animate-spin" /> : <FileAudio className="w-3 h-3" />}
          {transcribing ? 'Transcribing...' : transcript ? 'Transcribed' : 'Transcribe'}
        </button>
      </div>

      {transcript && (
        <p className="text-xs italic opacity-90 border-t border-current/15 pt-1.5 leading-relaxed">
          “{transcript}”
        </p>
      )}
      {transcribeError && (
        <p className="text-[11px] text-red-400">{transcribeError}</p>
      )}
    </div>
  );
};
