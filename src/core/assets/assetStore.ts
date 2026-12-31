/**
 * Image assets (logos, pictures) for v2 checklists, stored in IndexedDB ("assets").
 * The doc keeps only metadata (DocV2.assets); bytes live here, shared by id.
 *
 * - `addAsset(file)`        shrink (image.ts) + store, returns metadata
 * - `addAssetFromBase64()`  JSON import / AI & MCP tools (bytes, never URLs)
 * - `assetUrl(id)`          object URL for <img>, cached
 * - `assetBase64(id)`       for JSON export
 * - `collectUnused(used)`   delete assets no doc references (run occasionally)
 */
import { newId } from '../model/types';
import type { AssetMeta } from '../model/v2/types';
import { dbDelete, dbGet, dbKeys, dbPut, type AssetRecord } from '../state/db';
import { shrinkImage, MAX_INPUT_BYTES } from './image';

const urls = new Map<string, string>();

function toMeta(r: AssetRecord): AssetMeta {
  return { id: r.id, mime: r.mime as AssetMeta['mime'], w: r.w, h: r.h, name: r.name };
}

export async function addAsset(file: Blob, name = ''): Promise<AssetMeta> {
  if (file.size > MAX_INPUT_BYTES) throw new Error(`Image is larger than ${MAX_INPUT_BYTES / 1024 / 1024} MB.`);
  const shrunk = await shrinkImage(file);
  const rec: AssetRecord = { id: newId(), name, ...shrunk };
  await dbPut('assets', rec.id, rec);
  return toMeta(rec);
}

export function base64ToBlob(b64: string, mime: string): Blob {
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new Blob([bytes], { type: mime });
}

export async function blobToBase64(blob: Blob): Promise<string> {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(bin);
}

/** Store bytes that came from JSON (import) under the given id, keeping metadata. */
export async function putAssetData(meta: AssetMeta, b64: string): Promise<void> {
  await dbPut('assets', meta.id, { ...meta, blob: base64ToBlob(b64, meta.mime) } satisfies AssetRecord);
}

/** Bytes from an AI/MCP tool: shrunk like an upload, new id. */
export async function addAssetFromBase64(b64: string, mime: string, name = ''): Promise<AssetMeta> {
  return addAsset(base64ToBlob(b64, mime), name);
}

export async function getAssetRecord(id: string): Promise<AssetRecord | undefined> {
  return dbGet<AssetRecord>('assets', id);
}

export async function assetUrl(id: string): Promise<string | null> {
  const cached = urls.get(id);
  if (cached) return cached;
  const rec = await getAssetRecord(id);
  if (!rec) return null;
  const url = URL.createObjectURL(rec.blob);
  urls.set(id, url);
  return url;
}

export async function assetBase64(id: string): Promise<string | null> {
  const rec = await getAssetRecord(id);
  return rec ? blobToBase64(rec.blob) : null;
}

/** Delete assets that no doc uses. Returns the removed ids. */
export async function collectUnused(used: Set<string>): Promise<string[]> {
  const removed: string[] = [];
  for (const id of await dbKeys('assets')) {
    if (used.has(id)) continue;
    await dbDelete('assets', id);
    const url = urls.get(id);
    if (url) URL.revokeObjectURL(url);
    urls.delete(id);
    removed.push(id);
  }
  return removed;
}

/**
 * Data URL for the PDF (pdfmake draws only PNG and JPEG). WebP assets are converted to
 * PNG through a canvas. Browser only.
 */
export async function assetPdfDataUrl(id: string): Promise<string | null> {
  const rec = await getAssetRecord(id);
  if (!rec) return null;
  if (rec.mime === 'image/png' || rec.mime === 'image/jpeg') return `data:${rec.mime};base64,${await blobToBase64(rec.blob)}`;
  const bmp = await createImageBitmap(rec.blob);
  const canvas = document.createElement('canvas');
  canvas.width = bmp.width;
  canvas.height = bmp.height;
  canvas.getContext('2d')!.drawImage(bmp, 0, 0);
  bmp.close();
  return canvas.toDataURL('image/png');
}

/** Ask the user for an image file, shrink and store it. Null when cancelled. Browser only. */
export function pickImage(): Promise<AssetMeta | null> {
  return new Promise((resolve, reject) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'image/png,image/jpeg,image/webp,image/svg+xml';
    input.addEventListener('change', () => {
      const file = input.files?.[0];
      if (!file) return resolve(null);
      addAsset(file, file.name).then(resolve, reject);
    });
    input.addEventListener('cancel', () => resolve(null));
    input.click();
  });
}
