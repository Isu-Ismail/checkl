<!--
  The plain "paper" rendering of a checklist (no neo-brutalism): used by the print
  view and by the live preview in Settings. Mirrors pdf.ts, using the same numbers
  (exportStyle.ts): checkbox side and shape, step numbers, finished-task style,
  font size, line height, row spacing and ticks.
-->
<script lang="ts">
  import { formatStep, stepMap } from '$core/model/numbering';
  import { isSubtreeDone } from '$core/model/tree';
  import type { ChecklistDoc, Item } from '$core/model/types';
  import type { Settings } from '$core/state/ui.svelte';
  import { exportMetrics } from './exportStyle';

  let { doc, settings, pages = true }: { doc: ChecklistDoc; settings: Settings; pages?: boolean } = $props();

  const st = $derived(settings);
  const m = $derived(exportMetrics(st));
  const showTicks = $derived(st.exportTicks === 'show');
  const steps = $derived(st.numbering === 'none' ? new Map<string, string>() : stepMap(doc, false));
  const stepWidth = $derived(
    Math.max(1, ...[...steps.values()].map((v) => formatStep(v, st.numbering).length)) * 0.56 + 0.4,
  );

  const isDone = (item: Item) => showTicks && item.type === 'task' && item.checked;
  const stepOf = (item: Item) => formatStep(steps.get(item.id), st.numbering);
  const hidden = (item: Item) => st.doneStyle === 'hide' && isDone(item) && isSubtreeDone(item);
</script>

{#snippet items(list: Item[], depth: number)}
  {#each list as item (item.id)}
    {#if !hidden(item)}
      <div class="break-inside-avoid" style:padding-left={`${(depth - 1) * 16}pt`}>
        {#if item.type === 'heading'}
          <p class="font-bold" style:font-size={`${m.fontPt * 1.1}pt`} style:margin={`${m.rowGapPt * 2 + m.fontPt * 0.5}pt 0 ${m.rowGapPt}pt`}>
            {item.text}
          </p>
          {#if item.note}<p class="text-print-muted" style:font-size={`${m.fontPt * 0.86}pt`}>{item.note}</p>{/if}
        {:else}
          {@render task(item)}
        {/if}
      </div>
      {@render items(item.children, depth + 1)}
    {/if}
  {/each}
{/snippet}

{#snippet task(item: Item)}
  <div class={['flex items-start gap-[8pt]', st.checkSide === 'right' && 'flex-row-reverse']} style:padding={`${m.rowGapPt}pt 0`}>
    <span
      class={['relative inline-block flex-none border-[0.8pt] border-black', st.checkShape === 'round' && 'rounded-full']}
      style:width={`${m.boxPt}pt`}
      style:height={`${m.boxPt}pt`}
      style:margin-top={`${(m.fontPt * m.lineHeight - m.boxPt) / 2}pt`}
    >
      {#if isDone(item)}
        <svg class="absolute inset-0" viewBox="0 0 9 9" width="100%" height="100%" aria-hidden="true">
          <path d="M1.8 4.8 3.8 7 7.6 1.8" fill="none" stroke="currentColor" stroke-width="1.3" />
        </svg>
      {/if}
    </span>
    <div class="flex min-w-0 flex-1 gap-[4pt]">
      {#if stepOf(item)}<span class="flex-none text-print-muted" style:width={`${stepWidth}em`}>{stepOf(item)}</span>{/if}
      <div class="min-w-0 flex-1">
        <p class={[isDone(item) && st.doneStyle === 'strike' && 'line-through', isDone(item) && st.doneStyle === 'dim' && 'text-print-muted']}>{item.text}</p>
        {#if item.note}<p class="text-print-muted" style:font-size={`${m.fontPt * 0.86}pt`}>{item.note}</p>{/if}
      </div>
    </div>
  </div>
{/snippet}

<div class="bg-white font-[Helvetica,Arial,sans-serif] text-black" style:font-size={`${m.fontPt}pt`} style:line-height={m.lineHeight}>
  {#each doc.pages as page, i (page.id)}
    <section class={pages && i > 0 ? 'break-before-page' : ''}>
      {#if i === 0}
        <h1 class="mb-1 text-[18pt] leading-tight font-bold">{doc.title}</h1>
        {#if doc.description}<p class="mb-1.5 text-[10pt] text-print-muted">{doc.description}</p>{/if}
        <hr class="mt-1 mb-3 border-t-[0.6pt] border-black" />
      {/if}
      {#if page.title}<h2 class="mb-1.5 text-[13pt] leading-tight font-bold">{page.title}</h2>{/if}
      {@render items(page.items, 1)}
    </section>
  {/each}
</div>
