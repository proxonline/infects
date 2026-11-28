import React, { useEffect, useRef, useState } from 'react';
import {
  Play,
  Pause,
  Volume2,
  VolumeX,
  Maximize2,
  PictureInPicture2,
  Download,
  AlertCircle,
  Loader2,
} from 'lucide-react';
import { formatDuration } from '../../utils/format';
import { useResolvedMediaUrl } from '../../utils/media';

interface VideoPlayerProps {
  src: string;
  fileName?: string;
  onExpand?: () => void;
  autoPlay?: boolean;
  compact?: boolean;
  className?: string;
}

export const VideoPlayer: React.FC<VideoPlayerProps> = ({
  src,
  fileName,
  onExpand,
  autoPlay = false,
  compact = true,
  className = '',
}) => {
  const { resolvedUrl, loading: resolvingMedia, failed: resolveFailed } = useResolvedMediaUrl(src);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [playing, setPlaying] = useState(false);
  const [muted, setMuted] = useState(false);
  const [volume, setVolume] = useState(1);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [rate, setRate] = useState<0.5 | 1 | 1.5 | 2>(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    setError(resolveFailed ? 'Video is unavailable on this device.' : '');
  }, [resolveFailed, src]);

  useEffect(() => {
    const vid = videoRef.current;
    if (!vid || !resolvedUrl) return;

    const onLoadedMeta = () => {
      if (isFinite(vid.duration) && vid.duration > 0) setDuration(vid.duration);
      setLoading(false);
    };
    const onCanPlay = () => setLoading(false);
    const onWaiting = () => setLoading(true);
    const onPlaying = () => {
      setPlaying(true);
      setLoading(false);
    };
    const onPause = () => setPlaying(false);
    const onEnded = () => setPlaying(false);
    const onTime = () => setCurrentTime(vid.currentTime);
    const onErr = () => {
      setLoading(false);
      setError('Unable to play this video format in browser. You can still download it.');
    };

    vid.addEventListener('loadedmetadata', onLoadedMeta);
    vid.addEventListener('canplay', onCanPlay);
    vid.addEventListener('waiting', onWaiting);
    vid.addEventListener('playing', onPlaying);
    vid.addEventListener('pause', onPause);
    vid.addEventListener('ended', onEnded);
    vid.addEventListener('timeupdate', onTime);
    vid.addEventListener('error', onErr);

    return () => {
      vid.removeEventListener('loadedmetadata', onLoadedMeta);
      vid.removeEventListener('canplay', onCanPlay);
      vid.removeEventListener('waiting', onWaiting);
      vid.removeEventListener('playing', onPlaying);
      vid.removeEventListener('pause', onPause);
      vid.removeEventListener('ended', onEnded);
      vid.removeEventListener('timeupdate', onTime);
      vid.removeEventListener('error', onErr);
    };
  }, [resolvedUrl]);

  const togglePlay = async (e?: React.MouseEvent) => {
    e?.stopPropagation();
    const vid = videoRef.current;
    if (!vid) return;
    if (vid.paused) {
      await vid.play().catch(() => {});
    } else {
      vid.pause();
    }
  };

  const handleSeek = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = parseFloat(e.target.value);
    setCurrentTime(val);
    if (videoRef.current) videoRef.current.currentTime = val;
  };

  const toggleMute = () => {
    const next = !muted;
    setMuted(next);
    if (videoRef.current) videoRef.current.muted = next;
  };

  const handleVolumeChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const v = parseFloat(e.target.value);
    setVolume(v);
    setMuted(v === 0);
    if (videoRef.current) {
      videoRef.current.volume = v;
      videoRef.current.muted = v === 0;
    }
  };

  const cycleRate = () => {
    const order: (0.5 | 1 | 1.5 | 2)[] = [0.5, 1, 1.5, 2];
    const next = order[(order.indexOf(rate) + 1) % order.length];
    setRate(next);
    if (videoRef.current) videoRef.current.playbackRate = next;
  };

  const togglePiP = async () => {
    if (videoRef.current && document.pictureInPictureEnabled) {
      if (document.pictureInPictureElement) {
        await document.exitPictureInPicture().catch(() => {});
      } else {
        await videoRef.current.requestPictureInPicture().catch(() => {});
      }
    }
  };

  const toggleFullscreen = async () => {
    if (onExpand) {
      onExpand();
      return;
    }
    const vid = videoRef.current;
    if (!vid) return;
    if (!document.fullscreenElement) {
      await vid.requestFullscreen().catch(() => {});
    } else {
      await document.exitFullscreen().catch(() => {});
    }
  };

  return (
    <div
      className={`relative rounded-xl overflow-hidden bg-black border border-white/10 group/vid ${
        compact ? 'max-w-[340px] sm:max-w-[380px]' : 'w-full max-w-4xl'
      } ${className}`}
    >
      <video
        ref={videoRef}
        src={resolvedUrl || undefined}
        preload="metadata"
        playsInline
        autoPlay={autoPlay}
        onClick={togglePlay}
        className={`w-full ${compact ? 'max-h-72' : 'max-h-[75vh]'} object-contain bg-black cursor-pointer`}
      />

      {/* Center Play Overlay / Loading */}
      {error ? (
        <div className="p-3 bg-red-950/90 text-red-200 text-xs flex items-center justify-between gap-3">
          <span className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            {error}
          </span>
          {resolvedUrl && (
            <a
              href={resolvedUrl}
              download={fileName || 'video.mp4'}
              className="px-2.5 py-1 rounded bg-white/15 hover:bg-white/25 text-white shrink-0"
            >
              Download
            </a>
          )}
        </div>
      ) : (
        <>
          {!playing && (
            <button
              type="button"
              onClick={togglePlay}
              aria-label="Play video"
              className="absolute inset-0 flex items-center justify-center bg-black/25 hover:bg-black/35 transition"
            >
              <span className="w-12 h-12 rounded-full bg-black/75 border border-[#C5A46D]/60 text-[#F5F0E7] flex items-center justify-center shadow-xl">
                {loading || resolvingMedia ? (
                  <Loader2 className="w-5 h-5 animate-spin" />
                ) : (
                  <Play className="w-5 h-5 ml-0.5" />
                )}
              </span>
            </button>
          )}

          {/* Bottom Control Bar */}
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-gradient-to-t from-black/90 via-black/70 to-transparent px-3 pt-4 pb-2 space-y-1.5 text-[#F5F0E7]"
          >
            <input
              type="range"
              min={0}
              max={Math.max(1, duration)}
              step={0.1}
              value={currentTime}
              onChange={handleSeek}
              aria-label="Seek video"
              className="w-full h-1 accent-[#C5A46D] cursor-pointer"
            />
            <div className="flex items-center justify-between gap-2 text-[11px]">
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={togglePlay}
                  aria-label={playing ? 'Pause' : 'Play'}
                  className="p-1 rounded hover:bg-white/15"
                >
                  {playing ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                </button>
                <button
                  type="button"
                  onClick={toggleMute}
                  aria-label={muted ? 'Unmute' : 'Mute'}
                  className="p-1 rounded hover:bg-white/15"
                >
                  {muted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
                </button>
                {!compact && (
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.05}
                    value={muted ? 0 : volume}
                    onChange={handleVolumeChange}
                    aria-label="Volume"
                    className="w-16 h-1 accent-[#C5A46D] cursor-pointer"
                  />
                )}
                <span className="tabular-nums opacity-85 ml-1">
                  {formatDuration(currentTime)} / {formatDuration(duration)}
                </span>
              </div>

              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={cycleRate}
                  title="Playback speed"
                  className="px-1.5 py-0.5 rounded bg-white/10 hover:bg-white/20 font-mono text-[10px]"
                >
                  {rate}x
                </button>
                {document.pictureInPictureEnabled && (
                  <button
                    type="button"
                    onClick={togglePiP}
                    title="Picture-in-Picture"
                    className="p-1 rounded hover:bg-white/15"
                  >
                    <PictureInPicture2 className="w-3.5 h-3.5" />
                  </button>
                )}
                <a
                  href={resolvedUrl || src}
                  download={fileName || 'video.mp4'}
                  target="_blank"
                  rel="noreferrer"
                  title="Download video"
                  className="p-1 rounded hover:bg-white/15"
                >
                  <Download className="w-3.5 h-3.5" />
                </a>
                <button
                  type="button"
                  onClick={toggleFullscreen}
                  title={onExpand ? 'Open theater view' : 'Fullscreen'}
                  className="p-1 rounded hover:bg-white/15"
                >
                  <Maximize2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
};
