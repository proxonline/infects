export class WarmupHtmlError extends Error {
  constructor(message = 'Backend server is still starting up. Retrying...') {
    super(message);
    this.name = 'WarmupHtmlError';
  }
}

export async function parseJsonSafe<T = any>(res: Response): Promise<T> {
  const contentType = res.headers.get('content-type') || '';
  const text = await res.text();

  if (!text.trim()) {
    if (!res.ok) {
      throw new Error(`Request failed with status ${res.status}`);
    }
    return {} as T;
  }

  const trimmed = text.trimStart();
  if (trimmed.startsWith('<') || (!contentType.includes('json') && trimmed.startsWith('<!'))) {
    if (trimmed.includes('Starting Server...') || trimmed.includes('warmup')) {
      throw new WarmupHtmlError(
        'Backend server is warming up. Please wait a moment and try again.'
      );
    }
    throw new Error(
      `API endpoint returned HTML instead of JSON (status ${res.status}). Ensure the backend server is running.`
    );
  }

  try {
    return JSON.parse(text) as T;
  } catch {
    throw new Error(`Invalid JSON response from server (status ${res.status}).`);
  }
}

export async function fetchApiJson<T = any>(
  url: string,
  init?: RequestInit,
  maxWarmupRetries = 3
): Promise<{ resp: Response; data: T }> {
  let lastError: unknown;
  for (let attempt = 0; attempt <= maxWarmupRetries; attempt++) {
    try {
      const resp = await fetch(url, init);
      const data = await parseJsonSafe<T>(resp);
      return { resp, data };
    } catch (err) {
      lastError = err;
      if (err instanceof WarmupHtmlError && attempt < maxWarmupRetries) {
        await new Promise((resolve) => setTimeout(resolve, 900 * (attempt + 1)));
        continue;
      }
      throw err;
    }
  }
  throw lastError;
}
