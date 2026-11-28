import React, { useEffect, useState } from 'react';
import { getInitials } from '../../utils/format';
import { useResolvedMediaUrl } from '../../utils/media';

interface AvatarProps {
  src?: string;
  name?: string;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  online?: boolean;
  statusRing?: 'none' | 'unseen' | 'seen';
  className?: string;
}

const SIZE_CLASSES: Record<NonNullable<AvatarProps['size']>, string> = {
  xs: 'w-8 h-8 text-xs',
  sm: 'w-10 h-10 text-xs',
  md: 'w-11 h-11 text-sm',
  lg: 'w-14 h-14 text-base',
  xl: 'w-24 h-24 text-2xl',
};

export const Avatar: React.FC<AvatarProps> = ({
  src,
  name,
  size = 'md',
  online = false,
  statusRing = 'none',
  className = '',
}) => {
  const { resolvedUrl } = useResolvedMediaUrl(src);
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    setImgFailed(false);
  }, [resolvedUrl]);

  const initials = getInitials(name);

  const ringClass =
    statusRing === 'unseen'
      ? 'ring-2 ring-[var(--accent)] ring-offset-2 ring-offset-[var(--bg-primary)]'
      : statusRing === 'seen'
      ? 'ring-2 ring-[var(--border-subtle)] ring-offset-2 ring-offset-[var(--bg-primary)]'
      : '';

  return (
    <div className={`relative inline-flex shrink-0 ${className}`}>
      {resolvedUrl && !imgFailed ? (
        <img
          src={resolvedUrl}
          alt={name || 'Avatar'}
          referrerPolicy="no-referrer"
          onError={() => setImgFailed(true)}
          className={`${SIZE_CLASSES[size]} rounded-full object-cover border border-[var(--border-subtle)] ${ringClass}`}
        />
      ) : (
        <div
          className={`${SIZE_CLASSES[size]} rounded-full bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-[var(--accent)] font-editorial font-semibold flex items-center justify-center select-none ${ringClass}`}
        >
          {initials}
        </div>
      )}

      {online && (
        <span
          title="Online"
          className="absolute bottom-0 right-0 w-3 h-3 rounded-full bg-emerald-500 border-2 border-[var(--bg-primary)]"
        />
      )}
    </div>
  );
};
