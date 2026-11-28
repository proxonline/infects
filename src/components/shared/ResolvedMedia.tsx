import React, { useState } from 'react';
import { Loader2, ImageOff } from 'lucide-react';
import { useResolvedMediaUrl } from '../../utils/media';

interface ResolvedImgProps extends Omit<React.ImgHTMLAttributes<HTMLImageElement>, 'src'> {
  src?: string;
  fallbackText?: string;
}

export const ResolvedImg: React.FC<ResolvedImgProps> = ({
  src,
  alt,
  className = '',
  fallbackText = 'Media unavailable',
  ...rest
}) => {
  const { resolvedUrl, loading, failed } = useResolvedMediaUrl(src);
  const [imgError, setImgError] = useState(false);

  if (loading) {
    return (
      <div
        className={`flex items-center justify-center bg-black/30 text-[var(--text-secondary)] min-h-[120px] min-w-[160px] ${className}`}
      >
        <Loader2 className="w-5 h-5 animate-spin opacity-75" />
      </div>
    );
  }

  if (failed || imgError || !resolvedUrl) {
    return (
      <div
        className={`flex flex-col items-center justify-center gap-1.5 bg-black/25 text-[var(--text-secondary)] p-4 min-h-[100px] ${className}`}
      >
        <ImageOff className="w-5 h-5 opacity-60" />
        <span className="text-[11px]">{fallbackText}</span>
      </div>
    );
  }

  return (
    <img
      src={resolvedUrl}
      alt={alt}
      className={className}
      onError={() => setImgError(true)}
      {...rest}
    />
  );
};

interface ResolvedDownloadLinkProps extends Omit<React.AnchorHTMLAttributes<HTMLAnchorElement>, 'href'> {
  href?: string;
  children: React.ReactNode;
}

export const ResolvedDownloadLink: React.FC<ResolvedDownloadLinkProps> = ({
  href,
  children,
  ...rest
}) => {
  const { resolvedUrl } = useResolvedMediaUrl(href);
  return (
    <a href={resolvedUrl || href || '#'} {...rest}>
      {children}
    </a>
  );
};
