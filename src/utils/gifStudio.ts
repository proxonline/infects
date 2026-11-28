// Zero-dependency GIF89a animated image studio + curated Sticker Packs

export interface GifPreset {
  id: string;
  title: string;
  caption: string;
  emoji: string;
  bg1: string;
  bg2: string;
  accent: string;
  category: 'reactions' | 'greetings' | 'celebrate' | 'mood';
}

export const GIF_PRESETS: GifPreset[] = [
  { id: 'celebrate', title: 'Cheers & Celebrate', caption: 'CHEERS!', emoji: '🥂', bg1: '#1A1610', bg2: '#3B2D18', accent: '#E4C284', category: 'celebrate' },
  { id: 'applause', title: 'Bravo Applause', caption: 'BRAVO!', emoji: '👏', bg1: '#151922', bg2: '#2B3548', accent: '#93C5FD', category: 'celebrate' },
  { id: 'fire', title: 'Pure Fire', caption: 'ON FIRE', emoji: '🔥', bg1: '#23110D', bg2: '#512013', accent: '#FDBA74', category: 'reactions' },
  { id: 'mindblown', title: 'Mind Blown', caption: 'WOAH!', emoji: '🤯', bg1: '#1B1325', bg2: '#3B2254', accent: '#D8B4FE', category: 'reactions' },
  { id: 'laughing', title: 'Cracking Up', caption: 'HAHAHA', emoji: '😂', bg1: '#1F1B10', bg2: '#463A17', accent: '#FDE047', category: 'reactions' },
  { id: 'love', title: 'Sending Love', caption: 'LOVE THIS', emoji: '❤️', bg1: '#261018', bg2: '#551D2F', accent: '#FDA4AF', category: 'mood' },
  { id: 'crown', title: 'Royal Move', caption: 'ICONIC', emoji: '👑', bg1: '#18150E', bg2: '#3B3017', accent: '#C5A46D', category: 'celebrate' },
  { id: 'hundred', title: 'One Hundred', caption: '100%', emoji: '💯', bg1: '#141B19', bg2: '#1E3C34', accent: '#6EE7B7', category: 'reactions' },
  { id: 'gm', title: 'Good Morning', caption: 'MORNING!', emoji: '☀️', bg1: '#1E1A12', bg2: '#4C3B1A', accent: '#FCD34D', category: 'greetings' },
  { id: 'gn', title: 'Good Night', caption: 'NIGHT ✨', emoji: '🌙', bg1: '#0D1321', bg2: '#1D2D44', accent: '#BFDBFE', category: 'greetings' },
  { id: 'omw', title: 'On My Way', caption: 'ON MY WAY', emoji: '⚡', bg1: '#111A22', bg2: '#1C364A', accent: '#7DD3FC', category: 'greetings' },
  { id: 'coffee', title: 'Coffee Break', caption: 'COFFEE?', emoji: '☕', bg1: '#1D1510', bg2: '#3E2A1E', accent: '#E6CCB2', category: 'mood' },
  { id: 'thinking', title: 'Deep Thought', caption: 'HMMM...', emoji: '🤔', bg1: '#181A1F', bg2: '#2D323E', accent: '#CBD5E1', category: 'mood' },
  { id: 'yes', title: 'Count Me In', caption: 'YES!!', emoji: '✅', bg1: '#0F1F18', bg2: '#1A402E', accent: '#86EFAC', category: 'reactions' },
  { id: 'party', title: 'Party Time', caption: 'PARTY!', emoji: '🎉', bg1: '#221428', bg2: '#482256', accent: '#F0ABFC', category: 'celebrate' },
  { id: 'peace', title: 'Take Care', caption: 'PEACE 🕊️', emoji: '🕊️', bg1: '#141C24', bg2: '#243647', accent: '#E0F2FE', category: 'greetings' },
];

export interface StickerItem {
  id: string;
  label: string;
  pack: 'atelier' | 'expressive' | 'celebrate' | 'everyday';
  emoji: string;
  subtitle: string;
  accent: string;
  bg: string;
}

export const STICKER_PACKS: { id: StickerItem['pack']; label: string }[] = [
  { id: 'atelier', label: 'Atelier Luxe' },
  { id: 'expressive', label: 'Expressive' },
  { id: 'celebrate', label: 'Celebrations' },
  { id: 'everyday', label: 'Everyday' },
];

export const STICKERS: StickerItem[] = [
  { id: 'lux-cheers', label: 'Grand Cheers', pack: 'atelier', emoji: '🥂', subtitle: 'CHEERS', accent: '#C5A46D', bg: '#1D1912' },
  { id: 'lux-crown', label: 'Royalty', pack: 'atelier', emoji: '👑', subtitle: 'FIRST CLASS', accent: '#E6C78B', bg: '#201B13' },
  { id: 'lux-diamond', label: 'Brilliant', pack: 'atelier', emoji: '💎', subtitle: 'PURE GEM', accent: '#93C5FD', bg: '#111A24' },
  { id: 'lux-espresso', label: 'Espresso', pack: 'atelier', emoji: '☕', subtitle: 'CAFE TIME', accent: '#D4A373', bg: '#1F1610' },
  { id: 'lux-dove', label: 'Serenity', pack: 'atelier', emoji: '🕊️', subtitle: 'PEACE', accent: '#E2E8F0', bg: '#161C22' },
  { id: 'lux-spark', label: 'Refined', pack: 'atelier', emoji: '✨', subtitle: 'EXQUISITE', accent: '#FDE68A', bg: '#1E1B12' },
  { id: 'lux-note', label: 'Private Note', pack: 'atelier', emoji: '✉️', subtitle: 'FOR YOU', accent: '#C5A46D', bg: '#1B1712' },
  { id: 'lux-key', label: 'Encrypted', pack: 'atelier', emoji: '🔐', subtitle: 'PRIVATE', accent: '#86EFAC', bg: '#101D17' },

  { id: 'exp-love', label: 'Adore', pack: 'expressive', emoji: '🥰', subtitle: 'SO SWEET', accent: '#FDA4AF', bg: '#27131A' },
  { id: 'exp-lol', label: 'Laughing', pack: 'expressive', emoji: '🤣', subtitle: 'TOO FUNNY', accent: '#FDE047', bg: '#241F0F' },
  { id: 'exp-wow', label: 'Amazed', pack: 'expressive', emoji: '🤩', subtitle: 'AMAZING', accent: '#FCD34D', bg: '#221B0E' },
  { id: 'exp-mind', label: 'Mind Blown', pack: 'expressive', emoji: '🤯', subtitle: 'UNREAL', accent: '#D8B4FE', bg: '#1F1329' },
  { id: 'exp-cool', label: 'Effortless', pack: 'expressive', emoji: '😎', subtitle: 'SMOOTH', accent: '#7DD3FC', bg: '#101B24' },
  { id: 'exp-hug', label: 'Warm Hug', pack: 'expressive', emoji: '🫂', subtitle: 'SENDING HUGS', accent: '#FDBA74', bg: '#241710' },
  { id: 'exp-pray', label: 'Grateful', pack: 'expressive', emoji: '🙏', subtitle: 'THANK YOU', accent: '#C5A46D', bg: '#1D1812' },
  { id: 'exp-clap', label: 'Standing Ovation', pack: 'expressive', emoji: '👏', subtitle: 'WELL DONE', accent: '#93C5FD', bg: '#131A26' },

  { id: 'cel-party', label: 'Confetti', pack: 'celebrate', emoji: '🎉', subtitle: 'CONGRATS!', accent: '#F0ABFC', bg: '#24122B' },
  { id: 'cel-cake', label: 'Birthday', pack: 'celebrate', emoji: '🎂', subtitle: 'HAPPY BDAY', accent: '#FDA4AF', bg: '#27141C' },
  { id: 'cel-trophy', label: 'Champion', pack: 'celebrate', emoji: '🏆', subtitle: 'VICTORY', accent: '#FACC15', bg: '#231D0E' },
  { id: 'cel-rocket', label: 'Launch', pack: 'celebrate', emoji: '🚀', subtitle: 'LIFTOFF!', accent: '#7DD3FC', bg: '#101A26' },
  { id: 'cel-star', label: 'Superstar', pack: 'celebrate', emoji: '🌟', subtitle: 'SHINING', accent: '#FDE047', bg: '#231E0E' },
  { id: 'cel-gift', label: 'Surprise', pack: 'celebrate', emoji: '🎁', subtitle: 'GIFTED', accent: '#FCA5A5', bg: '#261313' },

  { id: 'day-ok', label: 'Approved', pack: 'everyday', emoji: '👌', subtitle: 'PERFECT', accent: '#86EFAC', bg: '#112119' },
  { id: 'day-thumb', label: 'Thumbs Up', pack: 'everyday', emoji: '👍', subtitle: 'GOT IT', accent: '#93C5FD', bg: '#121B26' },
  { id: 'day-call', label: 'Call Me', pack: 'everyday', emoji: '🤙', subtitle: 'RING ME', accent: '#C5A46D', bg: '#1D1811' },
  { id: 'day-clock', label: 'Soon', pack: 'everyday', emoji: '⏱️', subtitle: '5 MINS', accent: '#CBD5E1', bg: '#181B20' },
  { id: 'day-home', label: 'Home Safe', pack: 'everyday', emoji: '🏡', subtitle: 'MADE IT', accent: '#86EFAC', bg: '#121F17' },
  { id: 'day-moon', label: 'Goodnight', pack: 'everyday', emoji: '🌙', subtitle: 'SLEEP WELL', accent: '#BFDBFE', bg: '#0E1523' },
];

export function getStickerById(id?: string): StickerItem | null {
  if (!id) return null;
  return STICKERS.find((s) => s.id === id) || null;
}

// Minimal, valid GIF89a LZW encoder (supports up to 256-color quantized frames with looping)
function quantizeRgbToPalette(rgba: Uint8ClampedArray): { palette: number[]; indices: Uint8Array } {
  // 6x6x6 web-safe cube (216 colors) padded to 256 entries -> fast, zero artifacts
  const palette: number[] = [];
  for (let r = 0; r < 6; r++) {
    for (let g = 0; g < 6; g++) {
      for (let b = 0; b < 6; b++) {
        palette.push(r * 51, g * 51, b * 51);
      }
    }
  }
  while (palette.length < 256 * 3) palette.push(0);

  const pixelCount = rgba.length / 4;
  const indices = new Uint8Array(pixelCount);
  for (let i = 0; i < pixelCount; i++) {
    const o = i * 4;
    const r = Math.round(rgba[o] / 51);
    const g = Math.round(rgba[o + 1] / 51);
    const b = Math.round(rgba[o + 2] / 51);
    indices[i] = r * 36 + g * 6 + b;
  }
  return { palette, indices };
}

function lzwEncodeGif(indices: Uint8Array, minCodeSize = 8): Uint8Array {
  const clearCode = 1 << minCodeSize;
  const eoiCode = clearCode + 1;
  let codeSize = minCodeSize + 1;
  let nextCode = eoiCode + 1;

  const out: number[] = [];
  let bitBuf = 0;
  let bitCount = 0;

  const writeCode = (code: number) => {
    bitBuf |= code << bitCount;
    bitCount += codeSize;
    while (bitCount >= 8) {
      out.push(bitBuf & 0xff);
      bitBuf >>= 8;
      bitCount -= 8;
    }
  };

  let dict = new Map<number, number>();
  const resetDict = () => {
    dict = new Map<number, number>();
    codeSize = minCodeSize + 1;
    nextCode = eoiCode + 1;
  };

  writeCode(clearCode);
  let prefix = indices[0];
  for (let i = 1; i < indices.length; i++) {
    const k = indices[i];
    const key = (prefix << 8) | k;
    const found = dict.get(key);
    if (found !== undefined) {
      prefix = found;
    } else {
      writeCode(prefix);
      if (nextCode < 4096) {
        dict.set(key, nextCode++);
        if (nextCode > 1 << codeSize && codeSize < 12) {
          codeSize++;
        }
      } else {
        writeCode(clearCode);
        resetDict();
      }
      prefix = k;
    }
  }
  writeCode(prefix);
  writeCode(eoiCode);
  if (bitCount > 0) out.push(bitBuf & 0xff);

  return new Uint8Array(out);
}

function encodeGifFrames(frames: ImageData[], delayCs = 12): Blob {
  const width = frames[0].width;
  const height = frames[0].height;
  const bytes: number[] = [];

  const pushStr = (s: string) => {
    for (let i = 0; i < s.length; i++) bytes.push(s.charCodeAt(i));
  };
  const pushU16 = (v: number) => {
    bytes.push(v & 0xff, (v >> 8) & 0xff);
  };

  // Header
  pushStr('GIF89a');
  // Logical Screen Descriptor (no global palette, 8-bit)
  pushU16(width);
  pushU16(height);
  bytes.push(0x70, 0x00, 0x00);

  // NETSCAPE2.0 loop extension (infinite loop)
  bytes.push(0x21, 0xff, 0x0b);
  pushStr('NETSCAPE2.0');
  bytes.push(0x03, 0x01, 0x00, 0x00, 0x00);

  for (const frame of frames) {
    const { palette, indices } = quantizeRgbToPalette(frame.data);
    // Graphic Control Extension
    bytes.push(0x21, 0xf9, 0x04, 0x04);
    pushU16(delayCs);
    bytes.push(0x00, 0x00);

    // Image Descriptor + Local Color Table (256 colors)
    bytes.push(0x2c);
    pushU16(0);
    pushU16(0);
    pushU16(width);
    pushU16(height);
    bytes.push(0x87); // Local color table flag + size 7 (256 entries)
    for (let i = 0; i < palette.length; i++) bytes.push(palette[i]);

    // LZW Image Data
    bytes.push(8); // LZW min code size
    const compressed = lzwEncodeGif(indices, 8);
    let offset = 0;
    while (offset < compressed.length) {
      const chunkLen = Math.min(255, compressed.length - offset);
      bytes.push(chunkLen);
      for (let i = 0; i < chunkLen; i++) bytes.push(compressed[offset + i]);
      offset += chunkLen;
    }
    bytes.push(0x00); // Block terminator
  }

  bytes.push(0x3b); // Trailer
  return new Blob([new Uint8Array(bytes)], { type: 'image/gif' });
}

export async function generateAnimatedGifBlob(params: {
  caption: string;
  emoji?: string;
  bg1?: string;
  bg2?: string;
  accent?: string;
}): Promise<Blob> {
  const width = 280;
  const height = 180;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas unavailable for GIF creation.');

  const bg1 = params.bg1 || '#191611';
  const bg2 = params.bg2 || '#382C18';
  const accent = params.accent || '#C5A46D';
  const label = (params.caption || 'SIMPLE CHAT').toUpperCase().slice(0, 22);
  const emoji = params.emoji || '✨';

  const frameCount = 10;
  const frames: ImageData[] = [];

  for (let f = 0; f < frameCount; f++) {
    const phase = (f / frameCount) * Math.PI * 2;
    const grad = ctx.createLinearGradient(0, 0, width, height);
    grad.addColorStop(0, bg1);
    grad.addColorStop(1, bg2);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, width, height);

    // Subtle animated shimmer border
    ctx.strokeStyle = accent;
    ctx.globalAlpha = 0.35 + 0.35 * Math.sin(phase);
    ctx.lineWidth = 3;
    ctx.strokeRect(8, 8, width - 16, height - 16);

    // Floating sparkle dots
    for (let s = 0; s < 6; s++) {
      const sx = 24 + ((s * 43 + f * 11) % (width - 48));
      const sy = 22 + ((s * 29 + Math.round(Math.sin(phase + s) * 14) + height) % (height - 44));
      ctx.globalAlpha = 0.25 + 0.45 * Math.abs(Math.cos(phase + s));
      ctx.fillStyle = accent;
      ctx.beginPath();
      ctx.arc(sx, sy, 2.5, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.globalAlpha = 1;
    // Bouncing emoji
    const bounceY = Math.sin(phase) * 7;
    ctx.font = '46px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(emoji, width / 2, 68 + bounceY);

    // Crisp editorial caption
    ctx.fillStyle = '#F5F0E7';
    ctx.font = 'bold 20px Georgia, serif';
    ctx.fillText(label, width / 2, 134);

    frames.push(ctx.getImageData(0, 0, width, height));
  }

  return encodeGifFrames(frames, 11);
}
