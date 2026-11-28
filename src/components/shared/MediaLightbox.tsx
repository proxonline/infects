import React from 'react';
import { X, Download, Loader2 } from 'lucide-react';
import { VideoPlayer } from '../messages/VideoPlayer';
import { useResolvedMediaUrl } from '../../utils/media';

interface MediaLightboxProps {
  media: { url: string; type: 'image' | 'video'; caption?: string } | null;
  onClose: () => void;
}

export const MediaLightbox: React.FC<MediaLightboxProps> = ({ media, onClose }) => {
  const { resolvedUrl, loading } = useResolvedMediaUrl(media?.url);
  if (!media) return null;

  const activeUrl = resolvedUrl || media.url;

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-[95] bg-black/90 backdrop-blur-sm flex flex-col justify-between p-4 sm:p-8"
    >
      <div className="flex items-center justify-end gap-3" onClick={(e) => e.stopPropagation()}>
        <a
          href={activeUrl}
          download
          target="_blank"
          rel="noreferrer"
          className="p-2.5 rounded-xl bg-white/10 text-white hover:bg-white/20 transition"
          title="Download"
        >
          <Download className="w-5 h-5" />
        </a>
        <button
          onClick={onClose}
          className="p-2.5 rounded-xl bg-white/10 text-white hover:bg-white/20 transition"
          title="Close"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      <div
        onClick={(e) => e.stopPropagation()}
        className="flex-1 flex items-center justify-center overflow-hidden my-4"
      >
        {media.type === 'image' ? (
          loading || !resolvedUrl ? (
            <Loader2 className="w-7 h-7 animate-spin text-[#C5A46D]" />
          ) : (
            <img
              src={resolvedUrl}
              alt={media.caption || 'Media'}
              className="max-w-full max-h-full rounded-xl object-contain"
            />
          )
        ) : (
          <VideoPlayer src={media.url} autoPlay compact={false} />
        )}
      </div>

      {media.caption && (
        <p className="text-center text-sm text-[#F5F0E7] max-w-2xl mx-auto">{media.caption}</p>
      )}
    </div>
  );
};
