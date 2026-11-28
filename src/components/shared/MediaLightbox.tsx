import React from 'react';
import { X, Download, Loader2 } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { VideoPlayer } from '../messages/VideoPlayer';
import { useResolvedMediaUrl } from '../../utils/media';

interface MediaLightboxProps {
  media: { url: string; type: 'image' | 'video'; caption?: string } | null;
  onClose: () => void;
}

export const MediaLightbox: React.FC<MediaLightboxProps> = ({ media, onClose }) => {
  const { resolvedUrl, loading } = useResolvedMediaUrl(media?.url);
  const activeUrl = media ? resolvedUrl || media.url : '';

  return (
    <AnimatePresence>
      {media && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.22 }}
          onClick={onClose}
          className="fixed inset-0 z-[95] bg-black/90 backdrop-blur-md flex flex-col justify-between p-4 sm:p-8"
        >
          <div className="flex items-center justify-end gap-3" onClick={(e) => e.stopPropagation()}>
            <motion.a
              whileHover={{ scale: 1.07 }}
              whileTap={{ scale: 0.92 }}
              href={activeUrl}
              download
              target="_blank"
              rel="noreferrer"
              className="p-2.5 rounded-xl bg-white/10 text-white hover:bg-white/20 transition"
              title="Download"
            >
              <Download className="w-5 h-5" />
            </motion.a>
            <motion.button
              whileHover={{ scale: 1.07 }}
              whileTap={{ scale: 0.92 }}
              onClick={onClose}
              className="p-2.5 rounded-xl bg-white/10 text-white hover:bg-white/20 transition"
              title="Close"
            >
              <X className="w-5 h-5" />
            </motion.button>
          </div>

          <motion.div
            initial={{ opacity: 0, scale: 0.92 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.94 }}
            transition={{ type: 'spring', stiffness: 360, damping: 28 }}
            onClick={(e) => e.stopPropagation()}
            className="flex-1 flex items-center justify-center overflow-hidden my-4"
          >
            {media.type === 'image' ? (
              loading || !resolvedUrl ? (
                <Loader2 className="w-7 h-7 animate-spin text-[var(--accent)]" />
              ) : (
                <img
                  src={resolvedUrl}
                  alt={media.caption || 'Media'}
                  className="max-w-full max-h-full rounded-xl object-contain shadow-2xl"
                />
              )
            ) : (
              <VideoPlayer src={media.url} autoPlay compact={false} />
            )}
          </motion.div>

          {media.caption && (
            <p className="text-center text-sm text-[#F5F0E7] max-w-2xl mx-auto">{media.caption}</p>
          )}
        </motion.div>
      )}
    </AnimatePresence>
  );
};
