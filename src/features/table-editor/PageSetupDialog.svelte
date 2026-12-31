<!-- Page setup of a table checklist: paper, orientation, margins, header and footer. -->
<script lang="ts">
  import Dialog from '$core/ui/Dialog.svelte';
  import { app } from '$core/state/store.svelte';
  import type { PageSetup } from '$core/model/v2/types';
  import SlotEditor from './SlotEditor.svelte';

  let { open = $bindable(false) }: { open?: boolean } = $props();

  function set<K extends keyof PageSetup>(key: K, value: PageSetup[K]) {
    if (app.table.page[key] !== value) app.actTable((d) => (d.page[key] = value));
  }

  const SIZES: [PageSetup['size'], string][] = [['A4', 'A4'], ['LETTER', 'US Letter']];
  const ORIENT: [PageSetup['orientation'], string][] = [['portrait', 'Portrait'], ['landscape', 'Landscape']];
  const MARGINS: [PageSetup['margins'], string][] = [['narrow', 'Narrow'], ['normal', 'Normal'], ['wide', 'Wide']];
</script>

<Dialog bind:open title="Page setup" wide>
  <div class="flex flex-wrap gap-x-6 gap-y-3">
    {#each [['Paper', 'size', SIZES], ['Orientation', 'orientation', ORIENT], ['Margins', 'margins', MARGINS]] as const as [title, key, options] (key)}
      <div>
        <p class="label">{title}</p>
        <div class="segmented" role="group" aria-label={title}>
          {#each options as [value, text] (value)}
            <button type="button" aria-pressed={app.table.page[key] === value} onclick={() => set(key, value as never)}>{text}</button>
          {/each}
        </div>
      </div>
    {/each}
  </div>

  <SlotEditor hf={app.table.header} label="Header" />
  <SlotEditor hf={app.table.footer} label="Footer" />

  <p class="hint">
    The header and footer repeat on every page of the PDF and of print (unless "First page only"). Page numbers are filled in in the
    PDF. Without a footer, the PDF shows plain page numbers.
  </p>

  {#snippet footer()}
    <button class="btn btn-mint" type="button" onclick={() => (open = false)}>Done</button>
  {/snippet}
</Dialog>
