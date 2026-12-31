/**
 * Shrink an uploaded image before storing it: max 1600 px on the long side, re-encoded
 * (WebP, falling back to PNG for images with transparency where WebP isn't supported,
 * else JPEG). Re-encoding through a canvas also drops metadata (EXIF, GPS). SVG is
 * rasterized the same way, so no script inside it is ever kept.
 * Browser only (createImageBitmap / OffscreenCanvas or <canvas>).
 */

export const MAX_SIDE = 1600;
export const MAX_INPUT_BYTES = 4 * 1024 * 1024;
export const MAX_STORED_BYTES = 2 * 1024 * 1024;
export const ACCEPTED_TYPES = ['image/png', 'image/jpeg', 'image/webp', 'image/svg+xml'];

export interface ShrunkImage {
  blob: Blob;
  mime: 'image/png' | 'image/jpeg' | 'image/webp';
  w: number;
  h: number;
}

/** Target size keeping the aspect ratio. Exported for tests. */
export function fitSize(w: number, h: number, max = MAX_SIDE): { w: number; h: number } {
  const scale = Math.min(1, max / Math.max(w, h));
  return { w: Math.max(1, Math.round(w * scale)), h: Math.max(1, Math.round(h * scale)) };
}

async function decode(file: Blob): Promise<{ source: CanvasImageSource; w: number; h: number; close: () => void }> {
  if (file.type !== 'image/svg+xml' && typeof createImageBitmap === 'function') {
    const bmp = await createImageBitmap(file);
    return { source: bmp, w: bmp.width, h: bmp.height, close: () => bmp.close() };
  }
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    return { source: img, w: img.naturalWidth || 800, h: img.naturalHeight || 600, close: () => {} };
  } finally {
    URL.revokeObjectURL(url);
  }
}

function toBlob(canvas: HTMLCanvasElement, mime: string, quality: number): Promise<Blob | null> {
  return new Promise((resolve) => canvas.toBlob(resolve, mime, quality));
}

export async function shrinkImage(file: Blob): Promise<ShrunkImage> {
  if (!ACCEPTED_TYPES.includes(file.type)) throw new Error('Use a PNG, JPEG, WebP or SVG image.');
  const { source, w, h, close } = await decode(file);
  const size = fitSize(w, h);
  const canvas = document.createElement('canvas');
  canvas.width = size.w;
  canvas.height = size.h;
  canvas.getContext('2d')!.drawImage(source, 0, 0, size.w, size.h);
  close();

  for (const [mime, quality] of [
    ['image/webp', 0.85],
    ['image/webp', 0.7],
    ['image/png', 1],
    ['image/jpeg', 0.8],
  ] as const) {
    const blob = await toBlob(canvas, mime, quality);
    // Browsers without WebP encoding silently return PNG; accept whatever type came back.
    if (blob && blob.size <= MAX_STORED_BYTES) {
      const type = (['image/webp', 'image/png', 'image/jpeg'].includes(blob.type) ? blob.type : mime) as ShrunkImage['mime'];
      return { blob, mime: type, ...size };
    }
  }
  throw new Error('This image is too detailed to store. Try a smaller one.');
}
