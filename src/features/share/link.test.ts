import { describe, expect, it } from 'vitest';
import { validateDoc } from '$core/model/validate';
import { buildShareUrl, decodeToken, encodeDoc, fromBase64Url, toBase64Url, tokenFromHash } from './link';

const doc = validateDoc({
  version: 1,
  title: 'Ünïcode ✓ list',
  pages: [{ title: 'P', items: [{ text: 'a', checked: true, children: [{ text: 'b' }] }] }],
}).doc!;

describe('share link', () => {
  it('base64url round-trips bytes', () => {
    const bytes = new Uint8Array([0, 250, 251, 252, 253, 254, 255, 62, 63]);
    expect(fromBase64Url(toBase64Url(bytes))).toEqual(bytes);
  });

  it('encodes and decodes a doc', async () => {
    const token = await encodeDoc(doc, true);
    const url = buildShareUrl(token, 'https://example.com/app/');
    expect(tokenFromHash(new URL(url).hash)).toBe(token);
    const back = await decodeToken(token);
    expect(back.doc!.title).toBe(doc.title);
    expect(back.doc!.pages[0].items[0].checked).toBe(true);
  });

  it('can drop progress', async () => {
    const back = await decodeToken(await encodeDoc(doc, false));
    expect(back.doc!.pages[0].items[0].checked).toBe(false);
  });

  it('reports damaged tokens', async () => {
    const r = await decodeToken('not-a-real-token');
    expect(r.doc).toBeNull();
  });
});

describe('share link with settings', () => {
  it('carries the checklist settings', async () => {
    const d = validateDoc({ version: 1, title: 'S', settings: { checkShape: 'round', rowSpacing: 2 }, pages: [{ items: [{ text: 'a' }] }] }).doc!;
    const back = await decodeToken(await encodeDoc(d, false));
    expect(back.doc!.settings).toEqual({ checkShape: 'round', rowSpacing: 2 });
  });
});
