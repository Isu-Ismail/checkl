<script lang="ts">
  import Dialog from '$core/ui/Dialog.svelte';
  import Icon from '$core/ui/Icon.svelte';
  import { app } from '$core/state/store.svelte';
  import { formatIssue } from '$core/model/validate';
  import { parseImport } from '$core/model/v2/importAny';
  import { tablesOf } from '$core/model/v2/progress';
  import { putAssetData } from '$core/assets/assetStore';
  import { countItems, progressOf } from '$core/model/tree';
  import type { Row } from '$core/model/v2/types';

  let { open = $bindable(false) }: { open?: boolean } = $props();

  let text = $state('');
  let fileInput: HTMLInputElement;

  const result = $derived(text.trim() ? parseImport(text) : null);
  const countRows = (rows: Row[]): number => rows.reduce((n, r) => n + 1 + countRows(r.children), 0);
  const summary = $derived.by(() => {
    if (!result?.doc) return null;
    if (result.kind === 'table') {
      const tables = tablesOf(result.doc);
      const rows = tables.reduce((n, t) => n + countRows(t.rows), 0);
      return `${tables.length} table${tables.length === 1 ? '' : 's'} · ${rows} rows · opens as a table checklist`;
    }
    const all = result.doc.pages.flatMap((p) => p.items);
    const pages = result.doc.pages.length;
    return `${pages} page${pages === 1 ? '' : 's'} · ${countItems(all)} lines (${progressOf(all).total} tasks)`;
  });

  async function onFile(e: Event) {
    const file = (e.currentTarget as HTMLInputElement).files?.[0];
    if (!file) return;
    text = await file.text();
    (e.currentTarget as HTMLInputElement).value = '';
  }

  function doImport() {
    if (!result?.doc) return;
    // Image bytes go to IndexedDB under their ids; the doc keeps only metadata.
    for (const a of result.assets) void putAssetData(a, a.data).catch(() => app.toast(`Could not store the image "${a.name || a.id}".`, { tone: 'error' }));
    app.importDoc(result.doc);
    text = '';
    open = false;
  }
</script>

<Dialog bind:open title="Import checklist JSON">
  <div>
    <label class="label" for="import-text">Paste the AI reply or JSON</label>
    <textarea
      id="import-text"
      class="field min-h-[200px] font-mono text-xs"
      spellcheck="false"
      placeholder={'{ "version": 1, "title": "...", "pages": [ ... ] }\n\nCode fences and text around the JSON are fine.'}
      bind:value={text}
    ></textarea>
  </div>

  <div class="flex flex-wrap items-center gap-2">
    <input bind:this={fileInput} class="sr-only" type="file" accept=".json,application/json,text/plain" onchange={onFile} />
    <button class="btn btn-sm" type="button" onclick={() => fileInput.click()}><Icon name="file" size={15} /> Open .json file</button>
    <span class="hint">Nothing is uploaded. The file is read in your browser.</span>
  </div>

  {#if result && result.errors.length > 0}
    <ul class="issues issues-error">
      {#each result.errors.slice(0, 20) as issue, i (i)}<li><code class="font-mono text-xs">{formatIssue(issue)}</code></li>{/each}
    </ul>
  {/if}

  {#if summary}
    <div class="rounded-soft-sm border-2 border-ink bg-mint px-3 py-2.5 text-sm">
      <b>{result?.doc?.title}</b> · {summary}
    </div>
  {/if}

  {#if result && result.warnings.length > 0}
    <details>
      <summary class="cursor-pointer text-sm font-semibold">{result.warnings.length} fixed automatically</summary>
      <ul class="issues issues-warn mt-2">
        {#each result.warnings.slice(0, 30) as issue, i (i)}<li><code class="font-mono text-xs">{formatIssue(issue)}</code></li>{/each}
      </ul>
    </details>
  {/if}

  {#snippet footer()}
    <button class="btn" type="button" onclick={() => (open = false)}>Cancel</button>
    <button class="btn btn-mint" type="button" disabled={!result?.doc} onclick={doImport}><Icon name="upload" size={16} /> Import as new checklist</button>
  {/snippet}
</Dialog>
