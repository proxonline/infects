import { useEffect, useState } from 'react';
import { auth, db, doc, getDoc, setDoc } from '../firebase';

const MAX_FILE_SIZE_BYTES = 50 * 1024 * 1024; // 50MB
const CHUNK_RAW_BYTES = 450_000; // ~600 KB base64 per Firestore document (well below 1 MB limit)

const ALLOWED_IMAGE_TYPES = [
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
  'image/gif',
  'image/avif',
  'image/heic',
  'image/heif',
  'image/svg+xml',
];
const ALLOWED_IMAGE_EXTS = ['jpg', 'jpeg', 'png', 'webp', 'gif', 'avif', 'heic', 'heif', 'svg', 'bmp'];

const ALLOWED_VIDEO_TYPES = [
  'video/mp4',
  'video/webm',
  'video/quicktime',
  'video/x-m4v',
  'video/x-matroska',
  'video/x-msvideo',
  'video/ogg',
  'video/3gpp',
];
const ALLOWED_VIDEO_EXTS = ['mp4', 'webm', 'mov', 'm4v', 'mkv', 'avi', 'ogv', '3gp'];

const ALLOWED_AUDIO_TYPES = [
  'audio/webm',
  'audio/mp4',
  'audio/x-m4a',
  'audio/m4a',
  'audio/mpeg',
  'audio/mp3',
  'audio/ogg',
  'audio/wav',
  'audio/x-wav',
  'audio/aac',
  'audio/opus',
  'audio/flac',
];
const ALLOWED_AUDIO_EXTS = ['webm', 'mp4', 'm4a', 'mp3', 'ogg', 'wav', 'aac', 'opus', 'flac'];

const ALLOWED_DOC_TYPES = [
  'application/pdf',
  'text/plain',
  'text/csv',
  'text/markdown',
  'application/json',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.ms-excel',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/vnd.ms-powerpoint',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  'application/zip',
  'application/x-zip-compressed',
  'application/x-rar-compressed',
  'application/x-7z-compressed',
  'application/octet-stream',
];
const ALLOWED_DOC_EXTS = [
  'pdf',
  'txt',
  'csv',
  'md',
  'json',
  'doc',
  'docx',
  'xls',
  'xlsx',
  'ppt',
  'pptx',
  'zip',
  'rar',
  '7z',
  'rtf',
];

function getFileExtension(file: File | Blob): string {
  const name = 'name' in file && typeof file.name === 'string' ? file.name : '';
  const dot = name.lastIndexOf('.');
  return dot >= 0 ? name.slice(dot + 1).toLowerCase() : '';
}

export function validateFileForCategory(
  file: File | Blob,
  category: 'image' | 'video' | 'audio' | 'document'
): string | null {
  if (file.size === 0) return 'Selected file is empty.';
  if (file.size > MAX_FILE_SIZE_BYTES) {
    return `File exceeds the 50 MB limit (${(file.size / (1024 * 1024)).toFixed(1)} MB).`;
  }

  const type = (file.type || '').split(';')[0].trim().toLowerCase();
  const ext = getFileExtension(file);

  if (category === 'image') {
    const okType = !type
      ? ALLOWED_IMAGE_EXTS.includes(ext)
      : ALLOWED_IMAGE_TYPES.includes(type) || type.startsWith('image/');
    if (!okType && !ALLOWED_IMAGE_EXTS.includes(ext)) {
      return 'Unsupported image format. Use JPEG, PNG, WebP, GIF, AVIF, or HEIC.';
    }
  }
  if (category === 'video') {
    const okType = !type
      ? ALLOWED_VIDEO_EXTS.includes(ext)
      : ALLOWED_VIDEO_TYPES.includes(type) || type.startsWith('video/');
    if (!okType && !ALLOWED_VIDEO_EXTS.includes(ext)) {
      return 'Unsupported video format. Use MP4, WebM, MOV, M4V, MKV, or AVI.';
    }
  }
  if (category === 'audio') {
    const okType = !type
      ? ALLOWED_AUDIO_EXTS.includes(ext)
      : ALLOWED_AUDIO_TYPES.includes(type) || type.startsWith('audio/');
    if (!okType && !ALLOWED_AUDIO_EXTS.includes(ext)) {
      return 'Unsupported audio format. Use MP3, M4A, WAV, OGG, WebM, or AAC.';
    }
  }
  if (category === 'document') {
    const okType = !type
      ? ALLOWED_DOC_EXTS.includes(ext)
      : ALLOWED_DOC_TYPES.includes(type) || type.startsWith('text/') || ALLOWED_DOC_EXTS.includes(ext);
    if (!okType) {
      return 'Unsupported document type. Allowed: PDF, Word, Excel, PowerPoint, TXT, CSV, ZIP.';
    }
  }
  return null;
}

export async function compressImageFile(
  file: File,
  maxDim = 1440,
  quality = 0.82
): Promise<Blob> {
  if (file.type === 'image/gif' || file.name.toLowerCase().endsWith('.gif')) return file;
  return new Promise((resolve) => {
    const img = new window.Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      URL.revokeObjectURL(url);
      let { width, height } = img;
      if (width <= maxDim && height <= maxDim && file.size < 450_000) {
        resolve(file);
        return;
      }
      if (width > height && width > maxDim) {
        height = Math.round((height * maxDim) / width);
        width = maxDim;
      } else if (height > maxDim) {
        width = Math.round((width * maxDim) / height);
        height = maxDim;
      }
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        resolve(file);
        return;
      }
      ctx.drawImage(img, 0, 0, width, height);
      canvas.toBlob(
        (blob) => {
          resolve(blob || file);
        },
        'image/jpeg',
        quality
      );
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      resolve(file);
    };
    img.src = url;
  });
}

function uint8ToBase64(bytes: Uint8Array): string {
  const STEP = 0x8000;
  let binary = '';
  for (let i = 0; i < bytes.length; i += STEP) {
    const slice = bytes.subarray(i, Math.min(i + STEP, bytes.length));
    binary += String.fromCharCode(...slice);
  }
  return btoa(binary);
}

function base64ToUint8(base64: string): Uint8Array {
  const binary = atob(base64);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    out[i] = binary.charCodeAt(i);
  }
  return out;
}

function generateMediaId(): string {
  const arr = new Uint8Array(6);
  crypto.getRandomValues(arr);
  const hex = Array.from(arr, (b) => b.toString(16).padStart(2, '0')).join('');
  return `${Date.now()}_${hex}`;
}

export function extractMediaIdFromUrl(url?: string): string | null {
  if (!url) return null;
  const match = url.match(/^\/api\/media\/([a-zA-Z0-9_-]{4,80})(?:\/|$)/);
  return match ? match[1] : null;
}

async function writeMediaToFirestore(
  mediaId: string,
  bytes: Uint8Array,
  fileName: string,
  mimeType: string,
  storagePath: string,
  ownerUid: string,
  onProgress?: (pct: number) => void
): Promise<void> {
  const createdAt = Date.now();
  const safeFileName = fileName.slice(0, 240) || 'attachment.bin';
  const cleanMime = (mimeType || 'application/octet-stream').slice(0, 120);
  const cleanPath = storagePath.slice(0, 300);

  if (bytes.length <= CHUNK_RAW_BYTES) {
    await setDoc(doc(db, 'mediaFiles', mediaId), {
      id: mediaId,
      ownerUid,
      fileName: safeFileName,
      mimeType: cleanMime,
      size: bytes.length,
      chunkCount: 0,
      inlineData: uint8ToBase64(bytes),
      storagePath: cleanPath,
      createdAt,
    });
    onProgress?.(85);
    return;
  }

  const chunkCount = Math.ceil(bytes.length / CHUNK_RAW_BYTES);
  await setDoc(doc(db, 'mediaFiles', mediaId), {
    id: mediaId,
    ownerUid,
    fileName: safeFileName,
    mimeType: cleanMime,
    size: bytes.length,
    chunkCount,
    storagePath: cleanPath,
    createdAt,
  });
  onProgress?.(10);

  const BATCH_SIZE = 4;
  for (let start = 0; start < chunkCount; start += BATCH_SIZE) {
    const end = Math.min(start + BATCH_SIZE, chunkCount);
    const writes: Promise<void>[] = [];
    for (let idx = start; idx < end; idx++) {
      const slice = bytes.subarray(idx * CHUNK_RAW_BYTES, Math.min((idx + 1) * CHUNK_RAW_BYTES, bytes.length));
      writes.push(
        setDoc(doc(db, 'mediaFiles', mediaId, 'chunks', String(idx)), {
          mediaId,
          ownerUid,
          index: idx,
          data: uint8ToBase64(slice),
          createdAt,
        })
      );
    }
    await Promise.all(writes);
    onProgress?.(Math.min(88, 10 + Math.round((end / chunkCount) * 78)));
  }
}

async function uploadViaXhr(
  blob: Blob,
  mediaId: string,
  storagePath: string,
  fileName: string,
  contentType: string,
  idToken: string
): Promise<string> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', '/api/media/upload', true);
    xhr.setRequestHeader('Authorization', `Bearer ${idToken}`);
    xhr.setRequestHeader('Content-Type', 'application/octet-stream');
    xhr.setRequestHeader('x-media-id', mediaId);
    xhr.setRequestHeader('x-content-type', contentType || 'application/octet-stream');
    xhr.setRequestHeader('x-file-name', encodeURIComponent(fileName));
    xhr.setRequestHeader('x-storage-path', storagePath);

    xhr.onload = () => {
      const text = xhr.responseText || '';
      if (text.trimStart().startsWith('<')) {
        reject(new Error('WARMUP_HTML'));
        return;
      }
      try {
        const parsed = text ? JSON.parse(text) : {};
        if (xhr.status >= 200 && xhr.status < 300 && parsed.downloadUrl) {
          resolve(parsed.downloadUrl);
          return;
        }
        reject(new Error(parsed.error || `Upload failed with status ${xhr.status}.`));
      } catch {
        reject(new Error(`Invalid server response (${xhr.status}).`));
      }
    };

    xhr.onerror = () => reject(new Error('Network error while caching media.'));
    xhr.ontimeout = () => reject(new Error('Media cache timed out.'));
    xhr.timeout = 30_000;
    xhr.send(blob);
  });
}

const resolvedMediaCache = new Map<string, string>();
const inFlightResolves = new Map<string, Promise<string>>();
const backedUpCheckedSet = new Set<string>();

export async function uploadMediaToStorage(
  storagePath: string,
  file: Blob,
  contentType: string,
  onProgress?: (pct: number) => void
): Promise<{ downloadUrl: string; storagePath: string }> {
  const user = auth.currentUser;
  const idToken = await user?.getIdToken();
  if (!user || !idToken) {
    throw new Error('Authentication required to upload media.');
  }

  const rawName =
    ('name' in file && typeof file.name === 'string' && file.name) ||
    storagePath.split('/').pop() ||
    'attachment';
  const safeName =
    rawName
      .replace(/[^a-zA-Z0-9._-]/g, '_')
      .slice(0, 120) || 'attachment.bin';
  const cleanMime = (contentType || file.type || 'application/octet-stream').split(';')[0].trim();
  const mediaId = generateMediaId();
  const downloadUrl = `/api/media/${mediaId}/${encodeURIComponent(safeName)}`;

  const buffer = await file.arrayBuffer();
  const bytes = new Uint8Array(buffer);
  if (bytes.length === 0) {
    throw new Error('Selected file is empty.');
  }

  // Authoritative persistent storage in Firestore (accessible from both dev and shared preview containers)
  await writeMediaToFirestore(mediaId, bytes, safeName, cleanMime, storagePath, user.uid, onProgress);

  // Cache an instant ObjectURL locally so the uploader renders immediately with zero extra fetch
  const localBlobUrl = URL.createObjectURL(new Blob([bytes], { type: cleanMime }));
  resolvedMediaCache.set(downloadUrl, localBlobUrl);
  backedUpCheckedSet.add(mediaId);

  // Best-effort local Express cache for HTTP 206 Range streaming on the originating container
  uploadViaXhr(file, mediaId, storagePath, safeName, cleanMime, idToken).catch(() => {});

  onProgress?.(100);
  return { downloadUrl, storagePath };
}

async function loadMediaBlobFromFirestore(mediaId: string): Promise<Blob | null> {
  const metaSnap = await getDoc(doc(db, 'mediaFiles', mediaId));
  if (!metaSnap.exists()) return null;

  const meta = metaSnap.data() as {
    mimeType?: string;
    chunkCount?: number;
    inlineData?: string;
  };
  const mimeType = meta.mimeType || 'application/octet-stream';

  if ((!meta.chunkCount || meta.chunkCount === 0) && typeof meta.inlineData === 'string') {
    const bytes = base64ToUint8(meta.inlineData);
    return new Blob([bytes.buffer as ArrayBuffer], { type: mimeType });
  }

  const chunkCount = Number(meta.chunkCount || 0);
  if (chunkCount <= 0) return null;

  const parts: BlobPart[] = new Array(chunkCount);
  const BATCH_SIZE = 6;
  for (let start = 0; start < chunkCount; start += BATCH_SIZE) {
    const end = Math.min(start + BATCH_SIZE, chunkCount);
    const indices = Array.from({ length: end - start }, (_, k) => start + k);
    const snaps = await Promise.all(
      indices.map((idx) => getDoc(doc(db, 'mediaFiles', mediaId, 'chunks', String(idx))))
    );
    for (let k = 0; k < snaps.length; k++) {
      const snap = snaps[k];
      if (!snap.exists()) return null;
      const chunkData = snap.data()?.data;
      if (typeof chunkData !== 'string') return null;
      const decoded = base64ToUint8(chunkData);
      parts[indices[k]] = decoded.buffer as ArrayBuffer;
    }
  }

  return new Blob(parts, { type: mimeType });
}

export async function resolveMediaUrl(rawUrl?: string): Promise<string> {
  if (!rawUrl) return '';
  if (
    rawUrl.startsWith('blob:') ||
    rawUrl.startsWith('data:') ||
    rawUrl.startsWith('http://') ||
    rawUrl.startsWith('https://')
  ) {
    return rawUrl;
  }

  const cached = resolvedMediaCache.get(rawUrl);
  if (cached) return cached;

  const mediaId = extractMediaIdFromUrl(rawUrl);
  if (!mediaId) return rawUrl;

  const existingPromise = inFlightResolves.get(rawUrl);
  if (existingPromise) return existingPromise;

  const task = (async () => {
    try {
      // 1. Check local Express media endpoint first (supports HTTP 206 streaming on originating container)
      try {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 3500);
        const headResp = await fetch(rawUrl, { method: 'HEAD', signal: controller.signal });
        clearTimeout(timer);
        const ct = (headResp.headers.get('content-type') || '').toLowerCase();
        if (headResp.ok && !ct.includes('text/html')) {
          resolvedMediaCache.set(rawUrl, rawUrl);
          return rawUrl;
        }
      } catch {
        // Fall through to shared Firestore media store
      }

      // 2. Fallback to persistent cross-container Firestore /mediaFiles/{mediaId}
      const blob = await loadMediaBlobFromFirestore(mediaId);
      if (blob) {
        const objectUrl = URL.createObjectURL(blob);
        resolvedMediaCache.set(rawUrl, objectUrl);
        return objectUrl;
      }

      return '';
    } finally {
      inFlightResolves.delete(rawUrl);
    }
  })();

  inFlightResolves.set(rawUrl, task);
  return task;
}

/**
 * Automatically backfills pre-existing local /api/media/{id} files owned by the signed-in user
 * into shared Firestore storage so invited users on other containers can view them.
 */
export async function ensureMediaBackedUpToFirestore(
  rawUrl?: string,
  storagePathHint?: string
): Promise<void> {
  const user = auth.currentUser;
  const mediaId = extractMediaIdFromUrl(rawUrl);
  if (!user || !rawUrl || !mediaId || backedUpCheckedSet.has(mediaId)) return;
  backedUpCheckedSet.add(mediaId);

  try {
    const existingSnap = await getDoc(doc(db, 'mediaFiles', mediaId));
    if (existingSnap.exists()) return;

    const resp = await fetch(rawUrl);
    const ct = (resp.headers.get('content-type') || '').toLowerCase();
    if (!resp.ok || ct.includes('text/html')) return;

    const blob = await resp.blob();
    if (!blob.size || blob.size > MAX_FILE_SIZE_BYTES) return;

    const bytes = new Uint8Array(await blob.arrayBuffer());
    const fileName = decodeURIComponent(rawUrl.split('/').pop() || 'media.bin');
    await writeMediaToFirestore(
      mediaId,
      bytes,
      fileName,
      blob.type || ct || 'application/octet-stream',
      storagePathHint || fileName,
      user.uid
    );
  } catch {
    // Non-fatal background sync
  }
}

export function useResolvedMediaUrl(src?: string): {
  resolvedUrl: string;
  loading: boolean;
  failed: boolean;
} {
  const isApiMedia = Boolean(src && extractMediaIdFromUrl(src));
  const initialCached = src ? resolvedMediaCache.get(src) : undefined;

  const [state, setState] = useState<{
    src: string | undefined;
    resolvedUrl: string;
    loading: boolean;
    failed: boolean;
  }>(() => ({
    src,
    resolvedUrl: initialCached || (isApiMedia ? '' : src || ''),
    loading: Boolean(isApiMedia && !initialCached),
    failed: false,
  }));

  useEffect(() => {
    if (!src) {
      setState({ src, resolvedUrl: '', loading: false, failed: false });
      return;
    }

    if (!extractMediaIdFromUrl(src)) {
      setState({ src, resolvedUrl: src, loading: false, failed: false });
      return;
    }

    const cached = resolvedMediaCache.get(src);
    if (cached) {
      setState({ src, resolvedUrl: cached, loading: false, failed: false });
      return;
    }

    let cancelled = false;
    setState({ src, resolvedUrl: '', loading: true, failed: false });

    resolveMediaUrl(src)
      .then((url) => {
        if (cancelled) return;
        setState({
          src,
          resolvedUrl: url,
          loading: false,
          failed: !url,
        });
      })
      .catch(() => {
        if (cancelled) return;
        setState({ src, resolvedUrl: '', loading: false, failed: true });
      });

    return () => {
      cancelled = true;
    };
  }, [src]);

  if (!src) {
    return { resolvedUrl: '', loading: false, failed: false };
  }
  if (!isApiMedia) {
    return { resolvedUrl: src, loading: false, failed: false };
  }
  if (initialCached) {
    return { resolvedUrl: initialCached, loading: false, failed: false };
  }
  if (state.src !== src) {
    return { resolvedUrl: '', loading: true, failed: false };
  }
  return {
    resolvedUrl: state.resolvedUrl,
    loading: state.loading,
    failed: state.failed,
  };
}

export function formatFileSize(bytes?: number): string {
  if (!bytes) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function fileToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const result = reader.result as string;
      const base64 = result.includes(',') ? result.split(',')[1] : result;
      resolve(base64);
    };
    reader.onerror = () => reject(new Error('Failed to read file data.'));
    reader.readAsDataURL(blob);
  });
}
