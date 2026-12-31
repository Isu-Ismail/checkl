/**
 * Share links without a backend: the checklist JSON is deflate-compressed,
 * base64url-encoded and placed in the URL hash (#c=...). The hash is never sent
 * to the server, so the static host never sees checklist content.
 */
import type { ChecklistDoc } from '$core/model/types';
import { toExportJson } from '$core/model/serialize';
import { validateDoc, type ValidateResult } from '$core/model/validate';

export const HASH_KEY = 'c';

/** Links longer than this can be cut off by some chat apps and email clients. */
export const LONG_URL_WARNING = 8000;

async function pipe(bytes: Uint8Array, stream: CompressionStream | DecompressionStream): Promise<Uint8Array> {
  const out = new Blob([bytes as BlobPart]).stream().pipeThrough(stream);
  return new Uint8Array(await new Response(out).arrayBuffer());
}

export function toBase64Url(bytes: Uint8Array): string {
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function fromBase64Url(text: string): Uint8Array {
  const b64 = text.replace(/-/g, '+').replace(/_/g, '/');
  const padded = b64 + '='.repeat((4 - (b64.length % 4)) % 4);
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

export function shareSupported(): boolean {
  return typeof CompressionStream !== 'undefined' && typeof DecompressionStream !== 'undefined';
}

export async function encodeDoc(doc: ChecklistDoc, includeProgress: boolean): Promise<string> {
  const json = JSON.stringify(toExportJson(doc, { includeProgress }));
  const compressed = await pipe(new TextEncoder().encode(json), new CompressionStream('deflate-raw'));
  return toBase64Url(compressed);
}

export async function decodeToken(token: string): Promise<ValidateResult> {
  try {
    const bytes = await pipe(fromBase64Url(token), new DecompressionStream('deflate-raw'));
    return validateDoc(JSON.parse(new TextDecoder().decode(bytes)));
  } catch {
    return {
      doc: null,
      errors: [{ path: '', message: 'this share link is damaged or incomplete' }],
      warnings: [],
    };
  }
}

export function buildShareUrl(token: string, base: string = location.href): string {
  const url = new URL(base);
  url.hash = `${HASH_KEY}=${token}`;
  return url.toString();
}

/** Read the share token from a hash like "#c=abc". */
export function tokenFromHash(hash: string): string | null {
  const params = new URLSearchParams(hash.replace(/^#/, ''));
  const token = params.get(HASH_KEY);
  return token && token.length > 0 ? token : null;
}
