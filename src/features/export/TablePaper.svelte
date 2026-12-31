<!--
  Plain paper rendering of a table checklist (format v2) for print. Mirrors tablePdf.ts:
  both draw from tableExport.ts (same rows, numbers, answers, widths). The table header
  row repeats on every printed page (<thead>), rows are not split, page breaks start a
  new page, and a landscape doc prints on landscape pages. The header and footer repeat
  on every printed page through an outer <thead>/<tfoot> (browsers repeat those); "First
  page only" puts them at the top/bottom once instead. Page numbers are PDF only.
-->
<script lang="ts">
  import type { DocV2 } from '$core/model/v2/types';
  import type { Settings } from '$core/state/ui.svelte';
  import { exportMetrics } from './exportStyle';
  import { paperBlocks, paperTable, type PaperCell, type PaperTable } from './tableExport';
  import AssetImage from '$core/ui/AssetImage.svelte';
  import SlotRow from './SlotRow.svelte';
  import { isEmptyHf } from './slots';
  import type { TitleBlock } from '$core/model/v2/types';

  let { doc, settings }: { doc: DocV2; settings: Settings } = $props();

  const m = $derived(exportMetrics(settings));
  const blocks = $derived(paperBlocks(doc));
  const titleBlock = $derived(doc.blocks.find((b): b is TitleBlock => b.type === 'title'));
  const showDescription = $derived(titleBlock?.showDescription ?? true);
  const logo = $derived(titleBlock?.assetId && doc.assets[titleBlock.assetId] ? titleBlock.assetId : '');
  const repeatHeader = $derived(!isEmptyHf(doc.header) && !doc.header.firstPageOnly);
  const repeatFooter = $derived(!isEmptyHf(doc.footer) && !doc.footer.firstPageOnly);
  const IMG_ALIGN = { left: 'mr-auto', center: 'mx-auto', right: 'ml-auto' } as const;
  const doneClass = $derived(settings.doneStyle === 'dim' ? 'text-print-muted' : 'line-through');
  const pad = $derived(`${m.rowGapPt + 1}pt 4pt`);

  const tables = $derived(new Map(blocks.flatMap((b) => (b.type === 'checklist' ? [[b.id, paperTable(b, settings)] as const] : []))));

  /** Blocks right after a page break start a new page. */
  const breakBefore = $derived(new Set(blocks.flatMap((b, i) => (b.type === 'pageBreak' && blocks[i + 1] ? [blocks[i + 1].id] : []))));
</script>

{#snippet box(checked: boolean, round: boolean, size: number)}
  <span
    class={['relative inline-block flex-none border-[0.8pt] border-black align-middle', round && 'rounded-full']}
    style:width={`${size}pt`}
    style:height={`${size}pt`}
  >
    {#if checked}
      <svg class="absolute inset-0" viewBox="0 0 9 9" width="100%" height="100%" aria-hidden="true">
        <path d="M1.8 4.8 3.8 7 7.6 1.8" fill="none" stroke="currentColor" stroke-width="1.3" />
      </svg>
    {/if}
  </span>
{/snippet}

{#snippet cell(c: PaperCell, done: boolean)}
  {#if c.type === 'main'}
    <div style:padding-left={`${(c.depth - 1) * 12}pt`}>
      {#if c.step}<span class="text-print-muted">{c.step}&nbsp;&nbsp;</span>{/if}<span class={[done && doneClass]}>{c.text}</span>
      {#if c.note}<p class="text-print-muted" style:font-size={`${m.fontPt * 0.86}pt`}>{c.note}</p>{/if}
    </div>
  {:else if c.type === 'check'}
    <div class="text-center">{@render box(c.checked, c.round, m.boxPt)}</div>
  {:else if c.type === 'choices'}
    <div class="flex flex-wrap gap-x-[6pt] gap-y-[2pt]" style:font-size={`${m.fontPt * 0.86}pt`}>
      {#each c.options as o (o)}
        <span class="inline-flex items-center gap-[3pt] whitespace-nowrap">{@render box(c.selected === o, c.round, m.boxPt * 0.9)} {o}</span>
      {/each}
    </div>
  {:else}
    <div class={[c.align === 'right' && 'text-right']}>{c.text}</div>
  {/if}
{/snippet}

<article
  class={['bg-white text-black', doc.page.orientation === 'landscape' && 'print-landscape']}
  style:font-size={`${m.fontPt}pt`}
  style:line-height={m.lineHeight}
>
<table class="w-full border-collapse">
  {#if repeatHeader}
    <thead><tr><td class="p-0 pb-[10pt]" style:font-size={`${m.fontPt * 0.86}pt`}><SlotRow hf={doc.header} title={doc.title} print /></td></tr></thead>
  {/if}
  {#if repeatFooter}
    <tfoot><tr><td class="p-0 pt-[10pt]" style:font-size={`${m.fontPt * 0.86}pt`}><SlotRow hf={doc.footer} title={doc.title} print /></td></tr></tfoot>
  {/if}
  <tbody><tr><td class="p-0">
  {#if !isEmptyHf(doc.header) && doc.header.firstPageOnly}
    <div class="pb-[10pt]" style:font-size={`${m.fontPt * 0.86}pt`}><SlotRow hf={doc.header} title={doc.title} print /></div>
  {/if}
  <div class="flex items-start gap-[12pt]">
    {#if logo}<AssetImage assetId={logo} alt="" class="max-w-[130pt] flex-none object-contain" style="max-height:46pt" />{/if}
    <div class="min-w-0 flex-1">
      <h1 class="font-bold" style:font-size="18pt">{doc.title}</h1>
      {#if doc.description && showDescription}<p class="mt-[4pt] whitespace-pre-line text-print-muted" style:font-size="10pt">{doc.description}</p>{/if}
    </div>
  </div>
  <hr class="mt-[6pt] mb-[10pt] border-0 border-t-[0.6pt] border-black" />

  {#each blocks as b (b.id)}
    <div class={[breakBefore.has(b.id) && 'break-before-page']}>
      {#if b.type === 'text' && b.text.trim()}
        {#if b.style === 'heading'}
          <h2 class="mt-[6pt] mb-[4pt] font-bold" style:font-size={`${m.fontPt * 1.25}pt`}>{b.text}</h2>
        {:else if b.style === 'banner'}
          <p class="mt-[2pt] mb-[8pt] border-[0.8pt] border-black px-[6pt] py-[5pt] font-bold whitespace-pre-line">{b.text}</p>
        {:else}
          <p class="mb-[6pt] whitespace-pre-line">{b.text}</p>
        {/if}
      {:else if b.type === 'checklist'}
        {@render table(tables.get(b.id)!)}
      {:else if b.type === 'image'}
        <div class="mt-[2pt] mb-[10pt] flex break-inside-avoid">
          <div class={IMG_ALIGN[b.align]} style:width={`${b.width}%`}><AssetImage assetId={b.assetId} alt="" class="block h-auto w-full" /></div>
        </div>
      {:else if b.type === 'fields' && b.fields.length}
        <div class="mt-[2pt] mb-[10pt] grid border-[0.6pt] border-black" style:grid-template-columns={`repeat(${b.perRow}, 1fr)`}>
          {#each b.fields as f, i (i)}
            <div class="border-[0.3pt] border-black px-[4pt] py-[6pt]"><b>{f.label}:</b> {f.value}</div>
          {/each}
        </div>
      {:else if b.type === 'signature'}
        <div class="mt-[6pt] mb-[10pt] flex gap-[16pt]">
          {#each b.labels as l, i (i)}
            <div class="flex-1 border-t-[0.6pt] border-black pt-[3pt] text-print-muted" style:margin-top="26pt" style:font-size={`${m.fontPt * 0.86}pt`}>{l}</div>
          {/each}
        </div>
      {/if}
    </div>
  {/each}
  {#if !isEmptyHf(doc.footer) && doc.footer.firstPageOnly}
    <div class="pt-[10pt]" style:font-size={`${m.fontPt * 0.86}pt`}><SlotRow hf={doc.footer} title={doc.title} print /></div>
  {/if}
  </td></tr></tbody>
</table>
</article>

{#snippet table(t: PaperTable)}
  <table class="paper-table mt-[2pt] mb-[10pt]">
    <colgroup>
      {#each t.columns as c (c.id)}<col style:width={c.width > 0 ? `${c.width}%` : c.kind === 'check' ? '28pt' : undefined} />{/each}
    </colgroup>
    <thead>
      <tr>
        {#each t.columns as c (c.id)}<th class={[c.center && 'text-center']} style:padding={pad} style:font-size={`${m.fontPt * 0.86}pt`}>{c.label}</th>{/each}
      </tr>
    </thead>
    <tbody>
      {#each t.lines as line (line.id)}
        <tr>
          {#if line.kind === 'task'}
            {#each line.cells as c, i (i)}<td style:padding={pad}>{@render cell(c, line.done)}</td>{/each}
          {:else}
            <td
              colspan={t.columns.length}
              class={line.kind === 'section' ? 'paper-section' : 'text-print-muted italic'}
              style:padding={pad}
              style:padding-left={`${(line.depth - 1) * 12 + 4}pt`}
            >{line.text}</td>
          {/if}
        </tr>
      {/each}
    </tbody>
  </table>
{/snippet}
