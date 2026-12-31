<script lang="ts">
  import Icon from '$core/ui/Icon.svelte';
  import { app } from '$core/state/store.svelte';
  import { stringifyDoc } from '$core/model/serialize';
  import { parseChecklistText, formatIssue, type Issue } from '$core/model/validate';
  import { copyText } from '$core/utils/files';

  let { oncollapse }: { oncollapse?: () => void } = $props();

  const PARSE_DELAY = 300;

  const canonical = $derived(stringifyDoc(app.doc));
  let text = $state('');
  let focused = $state(false);
  let errors = $state<Issue[]>([]);
  let warnings = $state<Issue[]>([]);
  let timer: ReturnType<typeof setTimeout> | undefined;

  // Tree -> JSON: follow the doc, except while the user is typing here.
  $effect(() => {
    const next = canonical;
    if (!focused) text = next;
  });

  // JSON -> tree: parse after a short pause; only valid JSON replaces the doc.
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
    const result = parseChecklistText(text);
    errors = result.errors;
    warnings = result.warnings;
    if (result.doc && stringifyDoc(result.doc) !== canonical) app.replaceDoc(result.doc);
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
    <h2 class="text-base font-bold">JSON</h2>
    <div class="flex items-center gap-2">
      {#if errors.length > 0}
        <span class="chip bg-error-wash">{errors.length} error{errors.length === 1 ? '' : 's'}</span>
      {:else}
        <span class="chip bg-mint"><Icon name="check" size={12} stroke={3} /> in sync</span>
      {/if}
      <button class="icon-btn" type="button" title="Copy JSON" aria-label="Copy JSON" onclick={copy}>
        <Icon name="copy" size={15} />
      </button>
      {#if oncollapse}
        <button class="icon-btn" type="button" title="Collapse JSON panel" aria-label="Collapse JSON panel" onclick={oncollapse}>
          <Icon name="panelClose" size={16} />
        </button>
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
    <p class="hint">Edit the tree or this JSON. Both stay in sync.</p>
  {/if}
</section>
