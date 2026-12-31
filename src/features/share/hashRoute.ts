import { app } from '$core/state/store.svelte';
import { formatIssue } from '$core/model/validate';
import { decodeToken, tokenFromHash } from './link';

async function readHash() {
  const token = tokenFromHash(location.hash);
  if (!token) return;
  const result = await decodeToken(token);
  if (!result.doc) {
    app.toast(`Could not open the shared checklist: ${result.errors.map(formatIssue).join('; ')}`, { tone: 'error' });
    app.clearHash();
    return;
  }
  app.openShared(result.doc);
}

/** Open `#c=...` share links on load and whenever the hash changes. */
export function startShareRoute(): void {
  addEventListener('hashchange', () => void readHash());
  void readHash();
}
