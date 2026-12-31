<!-- Edit one header or footer: three slots (left / center / right), each a list of parts. -->
<script lang="ts">
  import Icon from '$core/ui/Icon.svelte';
  import FloatMenu from '$core/ui/FloatMenu.svelte';
  import AssetImage from '$core/ui/AssetImage.svelte';
  import { app } from '$core/state/store.svelte';
  import type { HeaderFooter, SlotPart } from '$core/model/v2/types';
  import { SLOTS, type SlotName } from '$features/export';
  import { uploadImage } from './images';

  let { hf, label }: { hf: HeaderFooter; label: string } = $props();

  const MAX_PARTS = 4;
  const HEIGHTS = [6, 8, 10, 12, 15, 20, 25];
  const NAMES: Record<SlotName, string> = { left: 'Left', center: 'Center', right: 'Right' };
  const PART_NAMES: Record<SlotPart['type'], string> = { text: 'Text', image: 'Logo', pageNumber: 'Page number', date: 'Today’s date', title: 'Checklist title', field: 'Fill-in field' };

  async function add(slot: SlotName, type: SlotPart['type']) {
    let part: SlotPart;
    if (type === 'image') {
      const assetId = await uploadImage();
      if (!assetId) return;
      part = { type: 'image', assetId, heightMm: 12 };
    } else if (type === 'text') part = { type: 'text', text: '' };
    else if (type === 'field') part = { type: 'field', label: 'Inspector' };
    else part = { type } as SlotPart;
    app.actTable(() => hf[slot].push(part));
  }

  function remove(slot: SlotName, i: number) {
    app.actTable(() => hf[slot].splice(i, 1));
  }
</script>

<section class="flex flex-col gap-2">
  <div class="flex items-center justify-between gap-2">
    <h3 class="text-sm font-bold">{label}</h3>
    <label class="flex items-center gap-2 text-xs font-semibold">
      <input type="checkbox" bind:checked={hf.firstPageOnly} /> First page only
    </label>
  </div>
  <div class="grid gap-2 sm:grid-cols-3">
    {#each SLOTS as slot (slot)}
      <div class="flex flex-col gap-1.5 rounded-soft-sm border-2 border-dashed border-ink/40 p-2">
        <p class="menu-label p-0">{NAMES[slot]}</p>
        {#each hf[slot] as part, i (i)}
          <div class="flex items-center gap-1.5">
            {#if part.type === 'text'}
              <input class="field min-w-0 flex-1 px-2 py-1 text-sm" type="text" bind:value={part.text} placeholder="Text" aria-label={`${label} ${NAMES[slot]} text`} />
            {:else if part.type === 'field'}
              <input class="field min-w-0 flex-1 px-2 py-1 text-sm" type="text" bind:value={part.label} placeholder="Field name" aria-label={`${label} ${NAMES[slot]} field name`} />
            {:else if part.type === 'image'}
              <div class="flex min-w-0 flex-1 items-center gap-1.5">
                <AssetImage assetId={part.assetId} alt="Logo" class="h-8 max-w-20 object-contain" />
                <select class="field w-auto px-1.5 py-1 text-xs" aria-label="Logo height" value={part.heightMm} onchange={(e) => app.actTable(() => (part.heightMm = Number(e.currentTarget.value)))}>
                  {#each HEIGHTS as h (h)}<option value={h}>{h} mm</option>{/each}
                </select>
              </div>
            {:else}
              <span class="chip min-w-0 flex-1 justify-center">{PART_NAMES[part.type]}</span>
            {/if}
            <button class="icon-btn icon-btn-danger" type="button" title="Remove" aria-label={`Remove ${PART_NAMES[part.type]}`} onclick={() => remove(slot, i)}><Icon name="x" size={12} /></button>
          </div>
        {/each}
        {#if hf[slot].length < MAX_PARTS}
          <FloatMenu label={`Add to ${label.toLowerCase()} ${NAMES[slot].toLowerCase()}`} icon="plus" width={200} triggerClass="btn btn-sm btn-ghost self-start" >
            {#snippet trigger()}<Icon name="plus" size={14} /> Add{/snippet}
            {#snippet children(close)}
              {#each Object.entries(PART_NAMES) as [type, name] (type)}
                <button class="menu-item min-h-9" type="button" onclick={() => { close(); void add(slot, type as SlotPart['type']); }}>{name}</button>
              {/each}
            {/snippet}
          </FloatMenu>
        {/if}
      </div>
    {/each}
  </div>
</section>
