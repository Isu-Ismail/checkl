<!--
  Table checklist (DocV2) in both modes. Edit mode edits the structure; View mode shows
  the same tables with the structure fixed but cells still fillable.
  Phase 1 shows title, text/heading/banner blocks, checklist tables and page breaks.
  Other v2 blocks (fields, image, signature, split) are kept in the data and shown as a
  placeholder until their editors land. Plan: .knowledge/plans/table-editor.md.
-->
<script lang="ts">
  import Icon from '$core/ui/Icon.svelte';
  import FloatMenu from '$core/ui/FloatMenu.svelte';
  import TableBlock from './TableBlock.svelte';
  import { app } from '$core/state/store.svelte';
  import { newId } from '$core/model/types';
  import { createSimpleChecklist } from '$core/model/v2/factory';
  import { docProgressV2 } from '$core/model/v2/progress';
  import { toJsonV2, usedAssetIds } from '$core/model/v2/serialize';
  import { PALETTE, type Block, type TextBlock } from '$core/model/v2/types';
  import { assetBase64 } from '$core/assets/assetStore';
  import { downloadText, slugify } from '$core/utils/files';
  import { COLOR_CLASS, SWATCH_CLASS } from './tableView';
  import { hasKeyboard, isTyping } from '$core/ui/keyboard';
  import AssetImage from '$core/ui/AssetImage.svelte';
  import { SlotRow, isEmptyHf } from '$features/export';
  import PageSetupDialog from './PageSetupDialog.svelte';
  import { uploadImage } from './images';
  import type { HeaderFooter, ImageBlock, TitleBlock } from '$core/model/v2/types';

  let { editable, onpdf, onprint }: { editable: boolean; onpdf: () => void; onprint: () => void } = $props();

  const doc = $derived(app.table);
  const progress = $derived(docProgressV2(doc));
  const percent = $derived(progress.total ? Math.round((progress.done / progress.total) * 100) : 0);
  /** The title block is drawn by the header card, so the body skips it. */
  const body = $derived(doc.blocks.filter((b) => b.type !== 'title'));

  let setupOpen = $state(false);
  const titleBlock = $derived(doc.blocks.find((b): b is TitleBlock => b.type === 'title'));
  const logoId = $derived(titleBlock?.assetId && doc.assets[titleBlock.assetId] ? titleBlock.assetId : '');

  async function setLogo() {
    const id = await uploadImage();
    if (!id) return;
    app.actTable((d) => {
      const t = d.blocks.find((b): b is TitleBlock => b.type === 'title');
      if (t) t.assetId = id;
      else d.blocks.unshift({ id: newId(), type: 'title', showDescription: true, assetId: id });
    });
  }

  function removeLogo() {
    app.actTable((d) => {
      const t = d.blocks.find((b): b is TitleBlock => b.type === 'title');
      if (t) t.assetId = '';
    });
  }

  async function replaceImage(block: ImageBlock) {
    const id = await uploadImage();
    if (id) app.actTable(() => (block.assetId = id));
  }

  const IMG_ALIGN = { left: 'mr-auto', center: 'mx-auto', right: 'ml-auto' } as const;

  const PLACEHOLDER: Partial<Record<Block['type'], string>> = {
    fields: 'Info fields',
    signature: 'Signature lines',
    split: 'Two-column part',
  };

  function moveBlock(id: string, dir: -1 | 1) {
    app.actTable((d) => {
      const from = d.blocks.findIndex((b) => b.id === id);
      let to = from + dir;
      // step over the title block, which stays where it is
      while (to >= 0 && to < d.blocks.length && d.blocks[to].type === 'title') to += dir;
      if (from === -1 || to < 0 || to >= d.blocks.length) return;
      const [b] = d.blocks.splice(from, 1);
      d.blocks.splice(to, 0, b);
    });
  }

  function removeBlock(id: string, what: string) {
    app.actTable((d) => {
      d.blocks = d.blocks.filter((b) => b.id !== id);
    });
    app.toast(`${what} deleted.`, { actionLabel: 'Undo', action: () => app.undo() });
  }

  async function add(kind: 'table' | 'heading' | 'text' | 'pageBreak' | 'image') {
    if (kind === 'image') {
      const assetId = await uploadImage();
      if (assetId) app.actTable((d) => d.blocks.push({ id: newId(), type: 'image', assetId, width: 50, align: 'center' }));
      return;
    }
    const block: Block =
      kind === 'table'
        ? createSimpleChecklist()
        : kind === 'pageBreak'
          ? { id: newId(), type: 'pageBreak' }
          : { id: newId(), type: 'text', text: '', style: kind === 'heading' ? 'heading' : 'plain', color: 'none' };
    app.actTable((d) => d.blocks.push(block));
    if (block.type === 'checklist') void app.focusCell(block.rows[0].id, block.columns[0].id);
    else if (block.type === 'text') void focusText(block.id);
  }

  async function focusText(id: string) {
    await Promise.resolve();
    setTimeout(() => document.querySelector<HTMLElement>(`[data-block-text="${CSS.escape(id)}"]`)?.focus());
  }

  async function exportJson() {
    const assetData: Record<string, string> = {};
    for (const id of usedAssetIds(doc)) {
      const b64 = await assetBase64(id);
      if (b64) assetData[id] = b64;
    }
    downloadText(JSON.stringify(toJsonV2($state.snapshot(doc), { includeProgress: true, assetData }), null, 2), `${slugify(doc.title)}.json`);
  }

  const index = (id: string) => body.findIndex((b) => b.id === id);

  /** No cell focused: ↓ / Enter / PgUp / Home enter the first table, ↑ / PgDn / End the last row. */
  function onWindowKeydown(e: KeyboardEvent) {
    if (!hasKeyboard() || isTyping(e.target) || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
    const target = e.target as HTMLElement | null;
    if (target?.closest?.('button, a, [role="button"], [popover], dialog') || document.querySelector(':popover-open')) return;
    const first = ['ArrowDown', 'Enter', 'PageUp', 'Home'].includes(e.key);
    const last = ['ArrowUp', 'PageDown', 'End'].includes(e.key);
    if (!first && !last) return;
    const cells = document.querySelectorAll<HTMLElement>('[data-table-root] [data-cell]');
    const el = first ? cells[0] : cells[cells.length - 1];
    if (!el) return;
    e.preventDefault();
    el.focus();
  }
  const textClass = (b: TextBlock) =>
    b.style === 'heading' ? 'text-lg font-bold' : b.style === 'banner' ? 'font-semibold' : 'text-ink-soft';

  /** Attachment: grows a textarea with its content. */
  function autosize(node: HTMLTextAreaElement) {
    const fit = () => {
      node.style.height = 'auto';
      node.style.height = `${node.scrollHeight}px`;
    };
    fit();
    node.addEventListener('input', fit);
    return () => node.removeEventListener('input', fit);
  }
</script>

<svelte:window onkeydown={onWindowKeydown} />

<div class="mx-auto flex w-full max-w-read flex-col gap-4 sm:gap-5" data-table-root>
  <header class="card flex flex-col gap-2.5 p-3 shadow-brutal-lg sm:gap-3 sm:p-4 2xl:px-6">
    <div class="flex min-w-0 items-start gap-3">
      {#if logoId}
        <div class="group relative flex-none">
          <AssetImage assetId={logoId} alt="Logo" class="h-12 max-w-36 object-contain sm:h-14" />
          {#if editable}
            <div class="absolute -top-2 -right-2 flex gap-1 opacity-0 transition-opacity group-hover:opacity-100 group-focus-within:opacity-100 max-sm:opacity-100">
              <button class="icon-btn size-6" type="button" title="Change logo" aria-label="Change logo" onclick={setLogo}><Icon name="pencil" size={12} /></button>
              <button class="icon-btn icon-btn-danger size-6" type="button" title="Remove logo" aria-label="Remove logo" onclick={removeLogo}><Icon name="x" size={12} /></button>
            </div>
          {/if}
        </div>
      {/if}
      <div class="min-w-0 flex-1">
      {#if editable}
        <input class="inline-edit w-full px-1 py-0.5 text-xl leading-tight font-bold tracking-tight sm:text-2xl" type="text" bind:value={app.table.title} placeholder="Checklist title" aria-label="Checklist title" />
        <textarea class="inline-edit mt-0.5 w-full resize-none overflow-hidden px-1 py-0.5 text-sm text-ink-soft" rows="1" bind:value={app.table.description} placeholder="Add a short description (optional)" aria-label="Description" {@attach autosize}></textarea>
      {:else}
        <h1 class="text-xl leading-tight font-bold tracking-tight break-words sm:text-2xl">{doc.title || 'Untitled checklist'}</h1>
        {#if doc.description}<p class="mt-0.5 text-sm whitespace-pre-line text-ink-soft">{doc.description}</p>{/if}
      {/if}
      </div>
    </div>
    <div class="flex flex-wrap items-center justify-between gap-2">
      <div class="flex min-w-0 flex-[1_1_220px] items-center gap-2 sm:max-w-sm">
        <div class="progress-track h-3 min-w-16 flex-1" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow={percent} aria-label="Progress">
          <div class="progress-bar" style:width={`${percent}%`}></div>
        </div>
        <span class="chip" title={`${progress.done} of ${progress.total} rows done`}>{progress.done}/{progress.total}</span>
        <span class="chip bg-azure"><Icon name="table" size={12} /> Table</span>
      </div>
      <div class="flex flex-none flex-wrap gap-1.5">
        <button class="btn btn-sm btn-blush" type="button" title="Download PDF" aria-label="Download PDF" onclick={onpdf}>
          <Icon name="download" size={16} /><span class="max-md:hidden">PDF</span>
        </button>
        <button class="btn btn-sm btn-azure" type="button" title="Download JSON" aria-label="Download JSON" onclick={exportJson}>
          <Icon name="file" size={16} /><span class="max-md:hidden">JSON</span>
        </button>
        <button class="btn btn-sm" type="button" title="Print" aria-label="Print" onclick={onprint}>
          <Icon name="printer" size={16} /><span class="max-md:hidden">Print</span>
        </button>
        {#if editable}
          <button class="btn btn-sm btn-lemon" type="button" title="Paper, orientation, margins, header and footer" aria-label="Page setup" onclick={() => (setupOpen = true)}>
            <Icon name="page" size={16} /><span class="max-md:hidden">Page setup</span>
          </button>
          {#if !logoId}
            <button class="btn btn-sm" type="button" title="Add a logo next to the title" aria-label="Add logo" onclick={setLogo}>
              <Icon name="image" size={16} /><span class="max-lg:hidden">Logo</span>
            </button>
          {/if}
        {/if}
      </div>
    </div>
  </header>

  {#snippet strip(which: 'header' | 'footer', hf: HeaderFooter)}
    {#if !isEmptyHf(hf)}
      <div class="flex items-start gap-2 rounded-soft-sm border-2 border-dashed border-ink/40 bg-surface px-3 py-2 text-xs">
        <span class="menu-label flex-none p-0 pt-0.5">{which === 'header' ? 'Header' : 'Footer'}{hf.firstPageOnly ? ' · page 1' : ''}</span>
        <div class="min-w-0 flex-1"><SlotRow {hf} title={doc.title} /></div>
        {#if editable}
          <button class="icon-btn" type="button" title={`Edit ${which}`} aria-label={`Edit ${which}`} onclick={() => (setupOpen = true)}><Icon name="pencil" size={13} /></button>
        {/if}
      </div>
    {/if}
  {/snippet}

  {@render strip('header', doc.header)}

  {#each body as block (block.id)}
    {#if block.type === 'checklist'}
      <TableBlock
        table={block}
        {editable}
        canUp={index(block.id) > 0}
        canDown={index(block.id) < body.length - 1}
        onmove={(dir) => moveBlock(block.id, dir)}
        onremove={() => removeBlock(block.id, 'Table')}
      />
    {:else if block.type === 'text'}
      <div class={['group flex items-start gap-2', block.style === 'banner' && ['rounded-soft border-2 border-ink px-3 py-2', COLOR_CLASS[block.color] || 'bg-surface']]}>
        {#if editable}
          <textarea
            class={['inline-edit min-w-0 flex-1 resize-none overflow-hidden px-1 py-0.5', textClass(block)]}
            rows="1"
            bind:value={block.text}
            placeholder={block.style === 'heading' ? 'Heading' : 'Text'}
            aria-label={block.style === 'heading' ? 'Heading' : 'Text'}
            data-block-text={block.id}
            {@attach autosize}
          ></textarea>
          <FloatMenu label="Text options" width={240}>
            {#snippet children(close)}
              <p class="menu-label">Style</p>
              <div class="segmented flex">
                {#each [['heading', 'Heading'], ['plain', 'Text'], ['banner', 'Banner']] as [v, l] (v)}
                  <button type="button" class="flex-1 justify-center" aria-pressed={block.style === v} onclick={() => app.actTable(() => (block.style = v as TextBlock['style']))}>{l}</button>
                {/each}
              </div>
              {#if block.style === 'banner'}
                <p class="menu-label">Color</p>
                <div class="flex flex-wrap gap-1.5 px-1.5 pb-1">
                  {#each PALETTE as c (c)}
                    <button type="button" class={['size-7 rounded-full border-2 border-ink', SWATCH_CLASS[c], block.color === c && 'ring-3 ring-lilac']} aria-label={c === 'none' ? 'No color' : `Color ${c}`} aria-pressed={block.color === c} onclick={() => app.actTable(() => (block.color = c))}></button>
                  {/each}
                </div>
              {/if}
              <div class="flex gap-1">
                <button class="menu-item" type="button" disabled={index(block.id) === 0} onclick={() => { close(); moveBlock(block.id, -1); }}><Icon name="up" size={16} /> Up</button>
                <button class="menu-item" type="button" disabled={index(block.id) === body.length - 1} onclick={() => { close(); moveBlock(block.id, 1); }}><Icon name="down" size={16} /> Down</button>
              </div>
              <button class="menu-item hover:bg-error-wash!" type="button" onclick={() => { close(); removeBlock(block.id, 'Text'); }}><Icon name="trash" size={16} /> Delete</button>
            {/snippet}
          </FloatMenu>
        {:else if block.text}
          <p class={['px-1 py-0.5 whitespace-pre-line', textClass(block)]}>{block.text}</p>
        {/if}
      </div>
    {:else if block.type === 'image'}
      <figure class="group relative m-0 flex">
        <div class={['relative', IMG_ALIGN[block.align]]} style:width={`${block.width}%`}>
          <AssetImage assetId={block.assetId} alt="" class="block h-auto w-full rounded-soft-sm border-2 border-ink" />
          {#if editable}
            <div class="absolute top-1.5 right-1.5 opacity-0 transition-opacity group-hover:opacity-100 group-focus-within:opacity-100 max-sm:opacity-100">
              <FloatMenu label="Image options" width={240} triggerClass="icon-btn shadow-brutal-sm">
                {#snippet children(close)}
                  <p class="menu-label">Width</p>
                  <div class="segmented flex">
                    {#each [25, 50, 75, 100] as w (w)}
                      <button type="button" class="flex-1 justify-center" aria-pressed={block.width === w} onclick={() => app.actTable(() => (block.width = w as ImageBlock['width']))}>{w}%</button>
                    {/each}
                  </div>
                  <p class="menu-label">Align</p>
                  <div class="segmented flex">
                    {#each ['left', 'center', 'right'] as const as a (a)}
                      <button type="button" class="flex-1 justify-center capitalize" aria-pressed={block.align === a} onclick={() => app.actTable(() => (block.align = a))}>{a}</button>
                    {/each}
                  </div>
                  <button class="menu-item" type="button" onclick={() => { close(); void replaceImage(block); }}><Icon name="image" size={16} /> Replace image</button>
                  <div class="flex gap-1">
                    <button class="menu-item" type="button" disabled={index(block.id) === 0} onclick={() => { close(); moveBlock(block.id, -1); }}><Icon name="up" size={16} /> Up</button>
                    <button class="menu-item" type="button" disabled={index(block.id) === body.length - 1} onclick={() => { close(); moveBlock(block.id, 1); }}><Icon name="down" size={16} /> Down</button>
                  </div>
                  <button class="menu-item hover:bg-error-wash!" type="button" onclick={() => { close(); removeBlock(block.id, 'Image'); }}><Icon name="trash" size={16} /> Delete</button>
                {/snippet}
              </FloatMenu>
            </div>
          {/if}
        </div>
      </figure>
    {:else if block.type === 'pageBreak'}
      <div class="flex items-center gap-2.5 text-xs font-bold tracking-widest text-muted uppercase">
        <span class="h-0 flex-1 border-t-2 border-dashed border-ink/40"></span>
        <Icon name="scissors" size={14} /> page break
        <span class="h-0 flex-1 border-t-2 border-dashed border-ink/40"></span>
        {#if editable}
          <button class="icon-btn icon-btn-danger" type="button" title="Remove page break" aria-label="Remove page break" onclick={() => removeBlock(block.id, 'Page break')}><Icon name="x" size={14} /></button>
        {/if}
      </div>
    {:else}
      <div class="card flex items-center gap-2 border-dashed px-3 py-2.5 text-sm text-muted shadow-none">
        <Icon name="file" size={16} /> {PLACEHOLDER[block.type] ?? 'Block'}: kept in the file, not shown in this editor yet.
        {#if editable}
          <button class="icon-btn icon-btn-danger ml-auto" type="button" title="Delete" aria-label="Delete block" onclick={() => removeBlock(block.id, PLACEHOLDER[block.type] ?? 'Block')}><Icon name="trash" size={14} /></button>
        {/if}
      </div>
    {/if}
  {/each}

  {@render strip('footer', doc.footer)}

  {#if editable}
    <div class="flex flex-wrap gap-2">
      <button class="btn btn-lemon" type="button" onclick={() => add('table')}><Icon name="table" size={16} /> Add table</button>
      <button class="btn" type="button" onclick={() => add('heading')}><Icon name="heading" size={16} /> Heading</button>
      <button class="btn" type="button" onclick={() => add('text')}><Icon name="note" size={16} /> Text</button>
      <button class="btn" type="button" onclick={() => add('image')}><Icon name="image" size={16} /> Image</button>
      <button class="btn" type="button" onclick={() => add('pageBreak')}><Icon name="scissors" size={16} /> Page break</button>
    </div>
  {/if}
</div>

<PageSetupDialog bind:open={setupOpen} />
