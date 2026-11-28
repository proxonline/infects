import express, { type Request, type Response, type NextFunction } from 'express';
import dotenv from 'dotenv';
import fs from 'fs';
import path from 'path';
import dns from 'dns/promises';
import net from 'net';
import crypto from 'crypto';
import { fileURLToPath } from 'url';
import { GoogleGenAI, ThinkingLevel } from '@google/genai';
import { AccessToken } from 'livekit-server-sdk';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const UPLOADS_DIR = path.resolve(__dirname, '.uploads');
fs.mkdirSync(UPLOADS_DIR, { recursive: true });

const app = express();
app.use(express.json({ limit: '25mb' }));

process.on('unhandledRejection', (reason) => {
  console.error('Unhandled Promise Rejection:', reason);
});

process.on('uncaughtException', (err) => {
  console.error('Uncaught Exception:', err);
});

// Nginx proxies intercept 403/502/503/504 and replace JSON responses with HTML pages.
// Map those statuses to safe HTTP error codes so API clients always receive JSON.
function toSafeApiStatus(rawStatus: unknown): number {
  const code = typeof rawStatus === 'number' ? rawStatus : Number(rawStatus);
  if (!Number.isFinite(code) || code < 400 || code >= 600) return 500;
  if (code === 403) return 400;
  if (code === 502 || code === 503 || code === 504) return 500;
  return code;
}

function extractErrorMessage(err: any, fallback: string): string {
  const raw = typeof err?.message === 'string' ? err.message.trim() : '';
  if (!raw) return fallback;
  if (raw.startsWith('{')) {
    try {
      const parsed = JSON.parse(raw);
      const nested = parsed?.error?.message || parsed?.message;
      if (typeof nested === 'string' && nested.trim()) return nested.trim();
    } catch {
      // fall through
    }
  }
  return raw;
}

async function callGeminiWithRetry<T>(fn: () => Promise<T>, maxRetries = 2): Promise<T> {
  let lastError: any;
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      return await fn();
    } catch (err: any) {
      lastError = err;
      const status = Number(err?.status);
      const retryable = status === 429 || status === 500 || status === 502 || status === 503 || status === 504;
      if (!retryable || attempt === maxRetries) {
        throw err;
      }
      const delayMs = 600 * Math.pow(2, attempt);
      await new Promise((resolve) => setTimeout(resolve, delayMs));
    }
  }
  throw lastError;
}

// Read Firebase web apiKey for verifying Firebase Auth ID tokens via Identity Toolkit REST
let firebaseApiKey = '';
try {
  const cfgRaw = fs.readFileSync(path.resolve(__dirname, 'firebase-applet-config.json'), 'utf8');
  const cfg = JSON.parse(cfgRaw);
  firebaseApiKey = cfg.apiKey || '';
} catch {
  console.warn('Warning: firebase-applet-config.json could not be loaded on server.');
}

interface AuthedRequest extends Request {
  user?: {
    uid: string;
    email?: string;
  };
}

async function verifyFirebaseAuth(req: AuthedRequest, res: Response, next: NextFunction) {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Authentication required. Missing Bearer token.' });
  }
  const idToken = authHeader.slice(7).trim();
  if (!idToken || !firebaseApiKey) {
    return res.status(401).json({ error: 'Invalid authentication configuration.' });
  }

  try {
    const resp = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(firebaseApiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken }),
      }
    );
    if (!resp.ok) {
      return res.status(401).json({ error: 'Invalid or expired authentication session.' });
    }
    const data = await resp.json();
    const user = data?.users?.[0];
    if (!user?.localId) {
      return res.status(401).json({ error: 'Unable to verify user identity.' });
    }
    req.user = { uid: user.localId, email: user.email };
    next();
  } catch (err) {
    console.error('Auth verification error:', err);
    return res.status(500).json({ error: 'Authentication verification failed.' });
  }
}

// Initialize GoogleGenAI client on the server side
function getGeminiClient() {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    throw new Error('GEMINI_API_KEY is not configured in server secrets.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

// SSRF protection helpers for /api/link-preview
function isPrivateOrReservedIp(ip: string): boolean {
  if (net.isIPv4(ip)) {
    const parts = ip.split('.').map(Number);
    const [a, b] = parts;
    if (a === 10) return true;
    if (a === 127) return true;
    if (a === 0) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 100 && b >= 64 && b <= 127) return true;
    if (a >= 224) return true;
    return false;
  }
  if (net.isIPv6(ip)) {
    const normalized = ip.toLowerCase();
    if (normalized === '::1' || normalized === '::') return true;
    if (normalized.startsWith('fc') || normalized.startsWith('fd')) return true;
    if (normalized.startsWith('fe80')) return true;
    if (normalized.startsWith('::ffff:')) {
      return isPrivateOrReservedIp(normalized.replace('::ffff:', ''));
    }
    return false;
  }
  return true;
}

function decodeHtmlEntities(str: string): string {
  return str
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&#x27;/g, "'")
    .trim();
}

function extractMetaTag(html: string, key: string): string {
  const patterns = [
    new RegExp(`<meta[^>]+(?:property|name)=["']${key}["'][^>]+content=["']([^"']+)["']`, 'i'),
    new RegExp(`<meta[^>]+content=["']([^"']+)["'][^>]+(?:property|name)=["']${key}["']`, 'i'),
  ];
  for (const regex of patterns) {
    const match = html.match(regex);
    if (match?.[1]) return decodeHtmlEntities(match[1]);
  }
  return '';
}

// Health & Service Capability Inspection
app.get('/api/health', (_req, res) => {
  const livekitUrl = process.env.LIVEKIT_URL || '';
  const livekitKey = process.env.LIVEKIT_API_KEY || '';
  const livekitSecret = process.env.LIVEKIT_API_SECRET || '';
  const missingLiveKit: string[] = [];
  if (!livekitUrl) missingLiveKit.push('LIVEKIT_URL');
  if (!livekitKey) missingLiveKit.push('LIVEKIT_API_KEY');
  if (!livekitSecret) missingLiveKit.push('LIVEKIT_API_SECRET');

  const geminiKey = process.env.GEMINI_API_KEY;
  const geminiConfigured = Boolean(geminiKey && geminiKey !== 'MY_GEMINI_API_KEY');

  res.json({
    ok: true,
    geminiConfigured,
    livekit: {
      configured: missingLiveKit.length === 0,
      url: missingLiveKit.length === 0 ? livekitUrl : null,
      missing: missingLiveKit,
    },
  });
});

// Authenticated Media Upload & Byte-Range Streaming (photos, videos, audio, documents, GIFs)
app.post(
  '/api/media/upload',
  verifyFirebaseAuth,
  express.raw({ type: '*/*', limit: '50mb' }),
  async (req: AuthedRequest, res: Response) => {
    try {
      const body = req.body;
      if (!Buffer.isBuffer(body) || body.length === 0) {
        return res.status(400).json({ error: 'Uploaded file is empty.' });
      }
      if (body.length > 50 * 1024 * 1024) {
        return res.status(413).json({ error: 'File exceeds the 50 MB upload limit.' });
      }

      let rawName = String(req.headers['x-file-name'] || 'attachment.bin');
      try {
        rawName = decodeURIComponent(rawName);
      } catch {
        // Keep raw header if not URI-encoded
      }
      const safeName =
        path
          .basename(rawName)
          .replace(/[^a-zA-Z0-9._-]/g, '_')
          .slice(0, 120) || 'attachment.bin';
      const contentType =
        String(req.headers['x-content-type'] || 'application/octet-stream')
          .split(';')[0]
          .trim() || 'application/octet-stream';
      const storagePath = String(req.headers['x-storage-path'] || safeName).slice(0, 240);

      const requestedMediaId = String(req.headers['x-media-id'] || '').trim();
      const mediaId = /^[a-zA-Z0-9_-]{4,80}$/.test(requestedMediaId)
        ? requestedMediaId
        : `${Date.now()}_${crypto.randomBytes(6).toString('hex')}`;
      const dataPath = path.join(UPLOADS_DIR, mediaId);
      const metaPath = path.join(UPLOADS_DIR, `${mediaId}.meta.json`);

      await fs.promises.writeFile(dataPath, body);
      await fs.promises.writeFile(
        metaPath,
        JSON.stringify({
          mediaId,
          originalName: safeName,
          mimeType: contentType,
          size: body.length,
          ownerUid: req.user!.uid,
          storagePath,
          createdAt: Date.now(),
        })
      );

      const downloadUrl = `/api/media/${mediaId}/${encodeURIComponent(safeName)}`;
      return res.json({
        mediaId,
        downloadUrl,
        storagePath,
        size: body.length,
        mimeType: contentType,
      });
    } catch (err: any) {
      console.error('Media upload error:', err);
      return res.status(500).json({ error: err?.message || 'Failed to store uploaded file.' });
    }
  }
);

app.get('/api/media/:mediaId/:filename?', async (req: Request, res: Response) => {
  try {
    const mediaId = req.params.mediaId;
    if (!/^[a-zA-Z0-9_-]{4,80}$/.test(mediaId)) {
      return res.status(400).json({ error: 'Invalid media identifier.' });
    }

    const dataPath = path.join(UPLOADS_DIR, mediaId);
    const metaPath = path.join(UPLOADS_DIR, `${mediaId}.meta.json`);

    if (!fs.existsSync(dataPath)) {
      return res.status(404).json({ error: 'Media file not found.' });
    }

    let mimeType = 'application/octet-stream';
    let originalName = req.params.filename || mediaId;
    try {
      const metaRaw = await fs.promises.readFile(metaPath, 'utf8');
      const meta = JSON.parse(metaRaw);
      if (meta.mimeType) mimeType = meta.mimeType;
      if (meta.originalName) originalName = meta.originalName;
    } catch {
      // Fallback to defaults if metadata sidecar missing
    }

    const stat = await fs.promises.stat(dataPath);
    const totalSize = stat.size;
    const range = req.headers.range;

    res.setHeader('Content-Type', mimeType);
    res.setHeader('Accept-Ranges', 'bytes');
    res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
    res.setHeader('Content-Disposition', `inline; filename="${originalName.replace(/"/g, '')}"`);

    if (range) {
      const parts = range.replace(/bytes=/, '').split('-');
      const start = parseInt(parts[0], 10);
      const end = parts[1] ? parseInt(parts[1], 10) : totalSize - 1;
      if (isNaN(start) || isNaN(end) || start >= totalSize || end >= totalSize || start > end) {
        res.status(416).setHeader('Content-Range', `bytes */${totalSize}`);
        return res.end();
      }
      const chunkSize = end - start + 1;
      res.status(206);
      res.setHeader('Content-Range', `bytes ${start}-${end}/${totalSize}`);
      res.setHeader('Content-Length', String(chunkSize));
      const stream = fs.createReadStream(dataPath, { start, end });
      return stream.pipe(res);
    }

    res.setHeader('Content-Length', String(totalSize));
    const stream = fs.createReadStream(dataPath);
    return stream.pipe(res);
  } catch (err: any) {
    console.error('Media serve error:', err);
    return res.status(500).json({ error: 'Unable to read media file.' });
  }
});

// Real Link Preview Fetcher (SSRF-hardened)
app.post('/api/link-preview', verifyFirebaseAuth, async (req: AuthedRequest, res: Response) => {
  try {
    const { url } = req.body;
    if (typeof url !== 'string' || url.length > 2048) {
      return res.status(400).json({ error: 'Invalid URL' });
    }

    let parsed: URL;
    try {
      parsed = new URL(url);
    } catch {
      return res.status(400).json({ error: 'Malformed URL' });
    }

    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return res.status(400).json({ error: 'Only HTTP/HTTPS URLs are supported' });
    }

    const hostname = parsed.hostname.toLowerCase();
    if (hostname === 'localhost' || hostname.endsWith('.local') || hostname.endsWith('.internal')) {
      return res.status(400).json({ error: 'Disallowed host' });
    }

    if (net.isIP(hostname)) {
      if (isPrivateOrReservedIp(hostname)) {
        return res.status(400).json({ error: 'Disallowed IP address' });
      }
    } else {
      const addresses = await dns.lookup(hostname, { all: true });
      if (!addresses.length || addresses.some((a) => isPrivateOrReservedIp(a.address))) {
        return res.status(400).json({ error: 'Host resolves to restricted network' });
      }
    }

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 5000);

    const response = await fetch(parsed.toString(), {
      method: 'GET',
      redirect: 'follow',
      signal: controller.signal,
      headers: {
        'User-Agent': 'SimpleChatLinkPreview/1.0',
        Accept: 'text/html,application/xhtml+xml',
      },
    });
    clearTimeout(timeout);

    if (!response.ok) {
      return res.status(422).json({ error: `Target returned status ${response.status}` });
    }

    const contentType = response.headers.get('content-type') || '';
    if (!contentType.includes('text/html') && !contentType.includes('application/xhtml')) {
      return res.json({
        url: parsed.toString(),
        title: parsed.hostname,
        description: `${contentType || 'Resource'} at ${parsed.pathname}`,
        image: '',
        siteName: parsed.hostname,
      });
    }

    const reader = response.body?.getReader();
    let html = '';
    if (reader) {
      const decoder = new TextDecoder();
      let total = 0;
      while (total < 300_000) {
        const { done, value } = await reader.read();
        if (done) break;
        total += value.byteLength;
        html += decoder.decode(value, { stream: true });
        if (html.includes('</head>')) break;
      }
      await reader.cancel().catch(() => {});
    }

    const titleMatch = html.match(/<title[^>]*>([^<]+)<\/title>/i);
    const title =
      extractMetaTag(html, 'og:title') ||
      extractMetaTag(html, 'twitter:title') ||
      (titleMatch?.[1] ? decodeHtmlEntities(titleMatch[1]) : parsed.hostname);

    const description =
      extractMetaTag(html, 'og:description') ||
      extractMetaTag(html, 'twitter:description') ||
      extractMetaTag(html, 'description') ||
      '';

    let image = extractMetaTag(html, 'og:image') || extractMetaTag(html, 'twitter:image') || '';
    if (image) {
      try {
        const resolvedImg = new URL(image, parsed.toString());
        if (resolvedImg.protocol === 'http:' || resolvedImg.protocol === 'https:') {
          image = resolvedImg.toString();
        } else {
          image = '';
        }
      } catch {
        image = '';
      }
    }

    const siteName = extractMetaTag(html, 'og:site_name') || parsed.hostname;

    return res.json({
      url: parsed.toString(),
      title: title.slice(0, 200),
      description: description.slice(0, 400),
      image,
      siteName: siteName.slice(0, 100),
    });
  } catch (err: any) {
    return res.status(422).json({ error: err?.message || 'Failed to fetch link metadata' });
  }
});

// LiveKit SFU Token Minting for Scalable Group Calls
app.post('/api/calls/livekit-token', verifyFirebaseAuth, async (req: AuthedRequest, res: Response) => {
  try {
    const livekitUrl = process.env.LIVEKIT_URL;
    const apiKey = process.env.LIVEKIT_API_KEY;
    const apiSecret = process.env.LIVEKIT_API_SECRET;

    const missing: string[] = [];
    if (!livekitUrl) missing.push('LIVEKIT_URL');
    if (!apiKey) missing.push('LIVEKIT_API_KEY');
    if (!apiSecret) missing.push('LIVEKIT_API_SECRET');

    if (missing.length > 0) {
      return res.status(501).json({
        error: 'LiveKit SFU is not configured on the server.',
        missing,
      });
    }

    const { roomName, participantName } = req.body;
    if (typeof roomName !== 'string' || !/^[a-zA-Z0-9_-]{3,128}$/.test(roomName)) {
      return res.status(400).json({ error: 'Invalid room name' });
    }

    const at = new AccessToken(apiKey, apiSecret, {
      identity: req.user!.uid,
      name: typeof participantName === 'string' && participantName.trim() ? participantName.slice(0, 64) : req.user!.uid,
      ttl: '2h',
    });

    at.addGrant({
      roomJoin: true,
      room: roomName,
      canPublish: true,
      canSubscribe: true,
      canPublishData: true,
    });

    const token = await at.toJwt();
    return res.json({ token, url: livekitUrl });
  } catch (err: any) {
    console.error('LiveKit token error:', err);
    return res.status(500).json({ error: err?.message || 'Failed to mint LiveKit token' });
  }
});

// Gemini AI Routes (Server-side only)
app.post('/api/ai/chat', verifyFirebaseAuth, async (req: AuthedRequest, res: Response) => {
  try {
    const { prompt, mode } = req.body;
    if (typeof prompt !== 'string' || !prompt.trim()) {
      return res.status(400).json({ error: 'Prompt is required.' });
    }

    const ai = getGeminiClient();
    let selectedModel = 'gemini-4-hydrogen';
    const config: Record<string, unknown> = {
      systemInstruction:
        'You are Simple Chat Intelligence, an articulate, discreet assistant inside the Simple Chat messaging platform. Provide concise, thoughtful, and helpful responses.',
    };

    if (mode === 'deep') {
      selectedModel = 'gemini-4-carbon';
      config.thinkingConfig = { thinkingLevel: ThinkingLevel.HIGH };
    } else if (mode === 'fast') {
      selectedModel = 'gemini-3.1-flash-lite';
    }

    const response = await callGeminiWithRetry(() =>
      ai.models.generateContent({
        model: selectedModel,
        contents: prompt,
        config,
      })
    );

    res.json({ text: response.text || '', model: selectedModel });
  } catch (error: any) {
    console.error('AI Chat Error:', error);
    const status = toSafeApiStatus(error?.status);
    res.status(status).json({ error: extractErrorMessage(error, 'AI request failed') });
  }
});

app.post('/api/ai/generate-image', verifyFirebaseAuth, async (req: AuthedRequest, res: Response) => {
  try {
    const { prompt, aspectRatio } = req.body;
    if (typeof prompt !== 'string' || !prompt.trim()) {
      return res.status(400).json({ error: 'Image prompt is required.' });
    }

    const allowedRatios = ['1:1', '2:3', '3:2', '3:4', '4:3', '9:16', '16:9', '21:9'];
    const ratio = allowedRatios.includes(aspectRatio) ? aspectRatio : '1:1';

    const ai = getGeminiClient();
    const response = await callGeminiWithRetry(() =>
      ai.models.generateContent({
        model: 'gemini-nano-banana-2.1',
        contents: prompt,
        config: {
          imageConfig: {
            aspectRatio: ratio,
          },
        },
      })
    );

    let imageUrl = '';
    const candidate = response.candidates?.[0];
    if (candidate?.content?.parts) {
      for (const part of candidate.content.parts) {
        if (part.inlineData?.data && part.inlineData?.mimeType) {
          imageUrl = `data:${part.inlineData.mimeType};base64,${part.inlineData.data}`;
          break;
        }
      }
    }

    if (!imageUrl) {
      return res.status(422).json({
        error: 'The image model did not return an image asset. Try refining your prompt or verify paid API key billing if required.',
      });
    }

    res.json({ imageUrl, text: response.text || '' });
  } catch (error: any) {
    console.error('Image Generation Error:', error);
    const status = toSafeApiStatus(error?.status);
    res.status(status).json({ error: extractErrorMessage(error, 'Image generation failed') });
  }
});

app.post('/api/ai/analyze-media', verifyFirebaseAuth, async (req: AuthedRequest, res: Response) => {
  try {
    const { mimeType, data, prompt } = req.body;
    if (typeof data !== 'string' || !data) {
      return res.status(400).json({ error: 'Media data is required.' });
    }

    const ai = getGeminiClient();
    const response = await callGeminiWithRetry(() =>
      ai.models.generateContent({
        model: 'gemini-4-neon',
        contents: [
          {
            inlineData: {
              mimeType: typeof mimeType === 'string' ? mimeType : 'image/jpeg',
              data,
            },
          },
          {
            text: typeof prompt === 'string' && prompt.trim()
              ? prompt
              : 'Analyze this media carefully and summarize the key details and context.',
          },
        ],
      })
    );

    res.json({ text: response.text || '' });
  } catch (error: any) {
    console.error('Media Analysis Error:', error);
    const status = toSafeApiStatus(error?.status);
    res.status(status).json({ error: extractErrorMessage(error, 'Media analysis failed') });
  }
});

app.post('/api/ai/transcribe', verifyFirebaseAuth, async (req: AuthedRequest, res: Response) => {
  try {
    const { mimeType, data } = req.body;
    if (typeof data !== 'string' || !data) {
      return res.status(400).json({ error: 'Audio data is required.' });
    }

    const ai = getGeminiClient();
    const response = await callGeminiWithRetry(() =>
      ai.models.generateContent({
        model: 'gemini-3.5-transcribe',
        contents: [
          {
            inlineData: {
              mimeType: typeof mimeType === 'string' ? mimeType : 'audio/webm',
              data,
            },
          },
          {
            text: 'Accurately transcribe this spoken audio into clean text.',
          },
        ],
      })
    );

    res.json({ text: response.text || '' });
  } catch (error: any) {
    console.error('Transcription Error:', error);
    const status = toSafeApiStatus(error?.status);
    res.status(status).json({ error: extractErrorMessage(error, 'Audio transcription failed') });
  }
});

// Never fall back to SPA index.html for /api/* routes
app.all('/api/*', (_req, res) => {
  res.status(404).json({ error: 'API endpoint not found.' });
});

// Ensure Express middleware errors on /api/* (e.g., payload too large, invalid JSON) return JSON
app.use('/api', (err: any, _req: Request, res: Response, _next: NextFunction) => {
  console.error('API middleware error:', err);
  const status = toSafeApiStatus(err?.status || err?.statusCode || 500);
  res.status(status).json({ error: extractErrorMessage(err, 'Invalid API request') });
});

// Setup Vite middleware or static production build
async function startServer() {
  const isDev = process.env.NODE_ENV === 'development';
  const distDir = path.resolve(__dirname, 'dist');
  const distIndex = path.join(distDir, 'index.html');

  if (!isDev && fs.existsSync(distIndex)) {
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(distIndex);
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: process.env.DISABLE_HMR !== 'true' },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  const PORT = Number(process.env.SIMPLE_CHAT_PORT || 3000);
  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Simple Chat server running at http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start Simple Chat server:', err);
  process.exit(1);
});
