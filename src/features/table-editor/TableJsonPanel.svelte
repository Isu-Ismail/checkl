<!--
  JSON panel for a table checklist (format v2). Same behavior as the list JSON panel:
  follows the doc, and valid edits replace it (one undo step). Image bytes are not shown
  here (only their size and type), so editing the JSON keeps the stored images.
-->
<script lang="ts">
  import Icon from '$core/ui/Icon.svelte';
  import { app } from '$core/state/store.svelte';
  import { formatIssue, type Issue } from '$core/model/validate';
  import { extractJson } from '$core/model/extract';
  import { validateDocV2 } from '$core/model/v2/validate';
  import { toJsonV2 } from '$core/model/v2/serialize';
  import type { DocV2 } from '$core/model/v2/types';
  import { copyText } from '$core/utils/files';

  let { oncollapse }: { oncollapse?: () => void } = $props();

  const PARSE_DELAY = 300;

  /** toJsonV2 plus asset metadata (no bytes) so asset references survive an edit here. */
  function panelText(d: DocV2): string {
    const json = toJsonV2(d) as Record<string, unknown>;
    const metas = Object.values(d.assets);
    if (!metas.length) return JSON.stringify(json, null, 2);
    const { blocks, ...rest } = json;
    const assets = Object.fromEntries(metas.map((a) => [a.id, { mime: a.mime, w: a.w, h: a.h, ...(a.name ? { name: a.name } : {}) }]));
    return JSON.stringify({ ...rest, assets, blocks }, null, 2);
  }

  const canonical = $derived(panelText(app.table));
  let text = $state('');
  let focused = $state(false);
  let errors = $state<Issue[]>([]);
  let warnings = $state<Issue[]>([]);
  let timer: ReturnType<typeof setTimeout> | undefined;

  $effect(() => {
    const next = canonical;
    if (!focused) text = next;
  });

  function onInput() {
    clearTimeout(timer);
    timer = setTimeout(apply, PARSE_DELAY);
  }

  function apply() {
    clearTimeout(timer);
    if (text === canonical) {
      errors = [];
      warnings = [];
      return;
    }
    let value: unknown;
    try {
      value = JSON.parse(extractJson(text));
    } catch (e) {
      errors = [{ path: '', message: `not valid JSON (${(e as Error).message})` }];
      warnings = [];
      return;
    }
    if (typeof value === 'object' && value !== null && Number((value as { version?: unknown }).version) !== 2) {
      errors = [{ path: 'version', message: 'a table checklist must stay "version": 2' }];
      warnings = [];
      return;
    }
    const result = validateDocV2(value);
    errors = result.errors;
    warnings = result.warnings;
    if (result.doc && panelText(result.doc) !== canonical) app.replaceTable(result.doc);
  }

  function onBlur() {
    apply();
    focused = false;
    if (errors.length === 0) {
      text = canonical;
      warnings = [];
    }
  }

  async function copy() {
    app.toast((await copyText(canonical)) ? 'JSON copied.' : 'Could not copy. Select the text and copy it by hand.');
  }
</script>

<section class="flex h-full flex-col gap-2.5" aria-label="JSON">
  <div class="flex items-center justify-between gap-2">
    <h2 class="text-base font-bold">JSON <span class="chip ml-1 bg-azure">v2 table</span></h2>
    <div class="flex items-center gap-2">
      {#if errors.length > 0}
        <span class="chip bg-error-wash">{errors.length} error{errors.length === 1 ? '' : 's'}</span>
      {:else}
        <span class="chip bg-mint"><Icon name="check" size={12} stroke={3} /> in sync</span>
      {/if}
      <button class="icon-btn" type="button" title="Copy JSON" aria-label="Copy JSON" onclick={copy}><Icon name="copy" size={15} /></button>
      {#if oncollapse}
        <button class="icon-btn" type="button" title="Collapse JSON panel" aria-label="Collapse JSON panel" onclick={oncollapse}><Icon name="panelClose" size={16} /></button>
      {/if}
    </div>
  </div>

  <textarea
    class="field min-h-[260px] flex-1 resize-none font-mono text-[0.78rem] leading-relaxed"
    spellcheck="false"
    aria-label="Checklist JSON"
    bind:value={text}
    oninput={onInput}
    onfocus={() => (focused = true)}
    onblur={onBlur}
  ></textarea>

  {#if errors.length > 0}
    <ul class="issues issues-error">
      {#each errors.slice(0, 20) as issue, i (i)}<li><code class="font-mono text-xs">{formatIssue(issue)}</code></li>{/each}
    </ul>
    <p class="hint">The checklist keeps its last valid state until the JSON is fixed.</p>
  {:else if warnings.length > 0}
    <ul class="issues issues-warn">
      {#each warnings.slice(0, 10) as issue, i (i)}<li><code class="font-mono text-xs">{formatIssue(issue)}</code></li>{/each}
    </ul>
  {:else}
    <p class="hint">Edit the table or this JSON. Both stay in sync.</p>
  {/if}
</section>
