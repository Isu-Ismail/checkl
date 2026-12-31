<script lang="ts">
  import Dialog from '$core/ui/Dialog.svelte';
  import Icon from '$core/ui/Icon.svelte';
  import { app } from '$core/state/store.svelte';
  import { effectiveSettings, setDocSetting } from '$core/state/settings.svelte';
  import { downloadPdf, hasUnsupportedText, type PdfPageSize } from './pdf';
  import { downloadTablePdf, hasUnsupportedTextV2 } from './tablePdf';
  import type { PageSetup } from '$core/model/v2/types';

  let { open = $bindable(false), onprint }: { open?: boolean; onprint: () => void } = $props();

  let pageSize = $state<PdfPageSize>('A4');
  let busy = $state(false);
  const isTable = $derived(app.kind === 'table');

  // A table keeps its paper size and orientation in the doc (page setup).
  $effect(() => {
    if (open && isTable) pageSize = app.table.page.size;
  });
  function setOrientation(o: PageSetup['orientation']) {
    if (app.table.page.orientation !== o) app.actTable((d) => (d.page.orientation = o));
  }

  const unsupported = $derived(open && (isTable ? hasUnsupportedTextV2(app.table) : hasUnsupportedText(app.doc)));

  const summary = $derived.by(() => {
    const st = effectiveSettings();
    const numbering = { none: 'no step numbers', numbers: 'numbers 1. 2.', steps: 'steps 1.1' }[st.numbering];
    const done = { strike: 'done struck through', dim: 'done faded', hide: 'done hidden' }[st.doneStyle];
    return [
      `${st.checkShape} boxes on the ${st.checkSide}`,
      numbering,
      st.exportTicks === 'show' ? done : 'no ticks',
      `${st.fontSize}px text, line height ${st.lineHeight}, row spacing ${st.rowSpacing}px`,
    ].join(', ');
  });

  async function download() {
    busy = true;
    try {
      if (isTable) {
        if (app.table.page.size !== pageSize) app.actTable((d) => (d.page.size = pageSize));
        await downloadTablePdf($state.snapshot(app.table), { pageSize, style: effectiveSettings() });
      } else await downloadPdf($state.snapshot(app.doc), { pageSize, style: effectiveSettings() });
      open = false;
    } catch (err) {
      console.error(err);
      app.toast('Could not create the PDF. Try Print > Save as PDF instead.', { tone: 'error' });
    } finally {
      busy = false;
    }
  }
</script>

<Dialog bind:open title="Download PDF">
  <p class="text-sm text-ink-soft">
    {#if isTable}
      The PDF is a plain printable form: black text, thin table lines and simple boxes. Long tables continue on the next page with the
      header row repeated. Page breaks start a new page.
    {:else}
      The PDF is a plain printable document: black text and simple boxes. Every page in the editor starts a new PDF page.
    {/if}
  </p>

  <fieldset class="m-0 border-0 p-0">
    <legend class="label">Paper size</legend>
    <div class="flex gap-2">
      {#each [['A4', 'A4'], ['LETTER', 'US Letter']] as [value, text] (value)}
        <label class={['btn btn-sm', pageSize === value && 'btn-lemon']}>
          <input class="sr-only" type="radio" name="pdf-size" {value} bind:group={pageSize} />
          {text}
        </label>
      {/each}
    </div>
  </fieldset>

  {#if isTable}
    <div>
      <p class="label">Orientation</p>
      <div class="segmented" role="group" aria-label="Orientation">
        <button type="button" aria-pressed={app.table.page.orientation === 'portrait'} onclick={() => setOrientation('portrait')}>Portrait</button>
        <button type="button" aria-pressed={app.table.page.orientation === 'landscape'} onclick={() => setOrientation('landscape')}>Landscape (wide tables)</button>
      </div>
    </div>
  {/if}

  <div>
    <p class="label">{isTable ? 'Answers' : 'Boxes'}</p>
    <div class="segmented" role="group" aria-label="Boxes">
      <button type="button" aria-pressed={effectiveSettings().exportTicks === 'show'} onclick={() => setDocSetting('exportTicks', 'show')}>{isTable ? 'Show my answers' : 'Show my ticks'}</button>
      <button type="button" aria-pressed={effectiveSettings().exportTicks === 'blank'} onclick={() => setDocSetting('exportTicks', 'blank')}>{isTable ? 'Blank form' : 'Blank boxes'}</button>
    </div>
  </div>

  <p class="rounded-soft-sm border-2 border-dashed border-ink/40 px-3 py-2 text-xs text-ink-soft">
    Uses your display settings: {summary}. Change them with the gear icon in the top bar. Print uses the same settings.
  </p>

  {#if unsupported}
    <p class="rounded-soft-sm border-2 border-ink bg-warn-wash px-3 py-2 text-sm">
      Some characters (emoji or non-Latin scripts) cannot be drawn in this PDF and will be replaced. Use <b>Print</b> and choose "Save as
      PDF" to keep them.
    </p>
  {/if}

  {#snippet footer()}
    <button
      class="btn"
      type="button"
      onclick={() => {
        open = false;
        onprint();
      }}><Icon name="printer" size={16} /> Print instead</button
    >
    <button class="btn btn-blush" type="button" disabled={busy} onclick={download}>
      <Icon name="download" size={16} />
      {busy ? 'Creating…' : 'Download PDF'}
    </button>
  {/snippet}
</Dialog>
