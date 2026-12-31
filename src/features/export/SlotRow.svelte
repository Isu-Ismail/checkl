<!--
  A header or footer as three slots (left / center / right). Plain look, used by print
  and by the table editor preview. Page numbers can't be known on screen or in browser
  print, so they show as "Page 1 of 1" in the preview and are left out of print (the
  PDF has real page numbers).
-->
<script lang="ts">
  import AssetImage from '$core/ui/AssetImage.svelte';
  import type { HeaderFooter } from '$core/model/v2/types';
  import { SLOTS, partText } from './slots';

  let { hf, title, print = false }: { hf: HeaderFooter; title: string; print?: boolean } = $props();
  const ALIGN = { left: 'items-start text-left', center: 'items-center text-center', right: 'items-end text-right' } as const;
</script>

<div class="grid grid-cols-3 items-start gap-[8pt]">
  {#each SLOTS as slot (slot)}
    <div class={['flex min-w-0 flex-col gap-[2pt]', ALIGN[slot]]}>
      {#each hf[slot] as part, i (i)}
        {#if part.type === 'image'}
          <AssetImage assetId={part.assetId} alt="" class="max-w-full object-contain" style={`height:${part.heightMm}mm`} />
        {:else if !(print && part.type === 'pageNumber')}
          <span class="break-words">{partText(part, title)}</span>
        {/if}
      {/each}
    </div>
  {/each}
</div>
