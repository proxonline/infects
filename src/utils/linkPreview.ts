import { auth } from '../firebase';
import { LinkPreviewData } from '../types';
import { fetchApiJson } from './http';

const previewCache = new Map<string, LinkPreviewData>();

export function extractUrls(text: string): string[] {
  const urlRegex = /(https?:\/\/[^\s<>"{}|\\^`[\]]+)/gi;
  return text.match(urlRegex) || [];
}

export async function fetchLinkPreview(url: string): Promise<LinkPreviewData | null> {
  if (previewCache.has(url)) {
    return previewCache.get(url)!;
  }

  try {
    const token = await auth.currentUser?.getIdToken();
    if (!token) return null;

    const { resp: res, data } = await fetchApiJson<LinkPreviewData>('/api/link-preview', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ url }),
    });

    if (!res.ok) {
      return null;
    }

    if (!data?.url || !data?.title) return null;

    previewCache.set(url, data);
    return data;
  } catch {
    return null;
  }
}
