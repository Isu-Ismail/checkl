<script lang="ts">
  import Dialog from '$core/ui/Dialog.svelte';
  import Icon from '$core/ui/Icon.svelte';
  import { app } from '$core/state/store.svelte';
  import { copyText } from '$core/utils/files';
  import { buildPrompt, GEMINI_URL } from './geminiPrompt';

  let { open = $bindable(false), onimport }: { open?: boolean; onimport: () => void } = $props();

  let topic = $state('');
  let extra = $state('');
  const prompt = $derived(buildPrompt(topic, extra));

  async function copy() {
    if (!topic.trim()) {
      app.toast('Describe the checklist first.');
      return;
    }
    app.toast((await copyText(prompt)) ? 'Prompt copied. Paste it into Gemini.' : 'Could not copy. Open "Show prompt" and copy it by hand.', {
      tone: 'info',
    });
  }
</script>

<Dialog bind:open title="Make a checklist with AI">
  <ol class="m-0 grid gap-1 pl-5 text-sm text-ink-soft">
    <li>Describe the checklist and copy the prompt.</li>
    <li>Paste it into Gemini (or any AI chat).</li>
    <li>Copy the JSON it replies with, then click <b>Import JSON</b>.</li>
  </ol>

  <div>
    <label class="label" for="ai-topic">What checklist do you need?</label>
    <textarea
      id="ai-topic"
      class="field min-h-[90px]"
      placeholder="e.g. Moving to a new apartment: 1 month before, 1 week before, moving day"
      bind:value={topic}
    ></textarea>
  </div>

  <div>
    <label class="label" for="ai-extra">Extra requirements <span class="hint">(optional)</span></label>
    <textarea id="ai-extra" class="field min-h-[60px]" placeholder="e.g. Max 3 pages, include notes for tricky steps" bind:value={extra}></textarea>
  </div>

  <details class="rounded-soft-sm border-2 border-ink bg-surface-2 px-3 py-2">
    <summary class="cursor-pointer text-sm font-semibold">Show prompt</summary>
    <textarea class="field mt-2 min-h-[220px] font-mono text-xs" readonly value={prompt} aria-label="Generated prompt"></textarea>
  </details>

  {#snippet footer()}
    <a class="btn" href={GEMINI_URL} target="_blank" rel="noopener noreferrer"><Icon name="external" size={16} /> Open Gemini</a>
    <button class="btn btn-lemon" type="button" onclick={copy}><Icon name="copy" size={16} /> Copy prompt</button>
    <button
      class="btn btn-mint"
      type="button"
      onclick={() => {
        open = false;
        onimport();
      }}><Icon name="upload" size={16} /> Import JSON</button
    >
  {/snippet}
</Dialog>
