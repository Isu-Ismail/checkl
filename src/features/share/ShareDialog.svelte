<script lang="ts">
  import Dialog from '$core/ui/Dialog.svelte';
  import Icon from '$core/ui/Icon.svelte';
  import { app } from '$core/state/store.svelte';
  import { copyText } from '$core/utils/files';
  import { buildShareUrl, encodeDoc, LONG_URL_WARNING, shareSupported } from './link';

  let { open = $bindable(false) }: { open?: boolean } = $props();

  let includeProgress = $state(false);
  let url = $state('');
  let failed = $state(false);

  // Rebuild the link whenever the dialog is open and the doc or option changes.
  $effect(() => {
    if (!open) return;
    const doc = $state.snapshot(app.doc);
    const progress = includeProgress;
    if (!shareSupported()) {
      failed = true;
      return;
    }
    let cancelled = false;
    encodeDoc(doc, progress)
      .then((token) => {
        if (!cancelled) {
          url = buildShareUrl(token);
          failed = false;
        }
      })
      .catch(() => {
        if (!cancelled) failed = true;
      });
    return () => {
      cancelled = true;
    };
  });

  async function copy() {
    app.toast((await copyText(url)) ? 'Link copied.' : 'Could not copy. Select the link and copy it by hand.');
  }
</script>

<Dialog bind:open title="Share link">
  <p class="text-sm text-ink-soft">
    The whole checklist is packed into the link itself. Nothing is uploaded: anyone who opens the link gets their own copy.
  </p>

  {#if failed}
    <p class="rounded-soft-sm border-2 border-ink bg-error-wash px-3 py-2 text-sm">
      This browser cannot create share links. Use the JSON export instead.
    </p>
  {:else}
    <input class="field font-mono text-xs" readonly value={url} aria-label="Share link" onfocus={(e) => e.currentTarget.select()} />
    <p class="hint">{url.length.toLocaleString()} characters</p>
    {#if url.length > LONG_URL_WARNING}
      <p class="rounded-soft-sm border-2 border-ink bg-warn-wash px-3 py-2 text-sm">
        This link is very long. Some chat apps and email clients cut long links. Send the JSON file instead if it breaks.
      </p>
    {/if}
  {/if}

  <label class="flex items-center gap-2.5 text-sm font-semibold">
    <span class="check">
      <input type="checkbox" bind:checked={includeProgress} />
      <span class="check-box" aria-hidden="true">
        <svg viewBox="0 0 24 24" width="16" height="16"><path d="M20 6 9 17l-5-5" fill="none" stroke="currentColor" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round" /></svg>
      </span>
    </span>
    Include my ticks <span class="hint font-normal">(off = share a blank template)</span>
  </label>

  {#snippet footer()}
    <button class="btn btn-mint" type="button" disabled={failed || !url} onclick={copy}><Icon name="copy" size={16} /> Copy link</button>
  {/snippet}
</Dialog>
