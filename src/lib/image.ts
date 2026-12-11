/**
 * Design photo ko PHONE par hi chhota karna.
 *
 * Firebase Cloud Storage paid (Blaze) plan maangta hai, isliye photo
 * base64 bana ke Firestore ke alag doc mein rakhte hain. Uske liye photo
 * ka chhota hona zaruri hai:
 *   - lambi side max 400px
 *   - JPEG quality ~0.7
 *   - 80 KB se kam (warna quality girate jao)
 */

export const MAX_SIDE = 400;
export const MAX_BYTES = 80 * 1024;
const QUALITIES = [0.7, 0.6, 0.5, 0.4, 0.3];

export interface CompressedPhoto {
  b64: string; // "data:image/jpeg;base64,..."
  w: number;
  h: number;
  bytes: number;
}

function loadImage(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('bad-image'));
    };
    img.src = url;
  });
}

/** base64 string ke asli bytes (data: prefix hata ke) */
export function b64Bytes(dataUrl: string): number {
  const i = dataUrl.indexOf(',');
  const raw = i >= 0 ? dataUrl.slice(i + 1) : dataUrl;
  const padding = raw.endsWith('==') ? 2 : raw.endsWith('=') ? 1 : 0;
  return Math.floor((raw.length * 3) / 4) - padding;
}

export async function compressPhoto(file: File): Promise<CompressedPhoto> {
  const img = await loadImage(file);

  const scale = Math.min(1, MAX_SIDE / Math.max(img.naturalWidth, img.naturalHeight));
  const w = Math.max(1, Math.round(img.naturalWidth * scale));
  const h = Math.max(1, Math.round(img.naturalHeight * scale));

  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('no-canvas');
  ctx.drawImage(img, 0, 0, w, h);

  let out = '';
  let bytes = Number.MAX_SAFE_INTEGER;
  for (const q of QUALITIES) {
    out = canvas.toDataURL('image/jpeg', q);
    bytes = b64Bytes(out);
    if (bytes <= MAX_BYTES) break;
  }

  if (bytes > MAX_BYTES) {
    // Aakhri koshish: aur chhoti karo (300px)
    const c2 = document.createElement('canvas');
    const s2 = Math.min(1, 300 / Math.max(w, h));
    c2.width = Math.max(1, Math.round(w * s2));
    c2.height = Math.max(1, Math.round(h * s2));
    const x2 = c2.getContext('2d');
    if (x2) {
      x2.drawImage(canvas, 0, 0, c2.width, c2.height);
      out = c2.toDataURL('image/jpeg', 0.5);
      bytes = b64Bytes(out);
      if (bytes <= MAX_BYTES) {
        return { b64: out, w: c2.width, h: c2.height, bytes };
      }
    }
    throw new Error('too-big');
  }

  return { b64: out, w, h, bytes };
}
