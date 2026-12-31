/** Upload an image into the open table doc's assets. Returns the asset id, or null. */
import { app } from '$core/state/store.svelte';
import { pickImage } from '$core/assets/assetStore';

export async function uploadImage(): Promise<string | null> {
  try {
    const meta = await pickImage();
    if (!meta) return null;
    app.table.assets[meta.id] = meta;
    return meta.id;
  } catch (err) {
    app.toast(err instanceof Error ? err.message : 'Could not add the image.', { tone: 'error' });
    return null;
  }
}
