<!--
  Display settings with a live, side-by-side preview: controls on the left, the same
  sample checklist on the right as it looks on screen (View mode rows) and on paper
  (the PDF / print renderer). Every change applies right away to View, Edit, PDF and print.
-->
<script lang="ts">
  import Dialog from '$core/ui/Dialog.svelte';
  import Icon from '$core/ui/Icon.svelte';
  import { RANGES, type Settings } from '$core/state/ui.svelte';
  import { app } from '$core/state/store.svelte';
  import { clearDocSettings, effectiveSettings, isDocSetting, setDocSetting, useDocSettingsAsDefault } from '$core/state/settings.svelte';
  import { validateDoc } from '$core/model/validate';
  import { PreviewList } from '$features/viewer';
  import { PaperDoc } from '$features/export';

  let { open = $bindable(false) }: { open?: boolean } = $props();

  type ChoiceRow = {
    [K in keyof Settings]: Settings[K] extends string ? { key: K; label: string; hint?: string; options: { value: Settings[K]; label: string }[] } : never;
  }[keyof Settings];
  type SliderRow = { key: 'fontSize' | 'lineHeight' | 'rowSpacing'; label: string; unit: string };

  const choices: ChoiceRow[] = [
    { key: 'checkSide', label: 'Checkbox side', options: [{ value: 'left', label: 'Left' }, { value: 'right', label: 'Right' }] },
    { key: 'checkShape', label: 'Checkbox shape', options: [{ value: 'square', label: 'Square' }, { value: 'round', label: 'Round' }] },
    {
      key: 'numbering',
      label: 'Step numbers',
      hint: 'Restart at each heading',
      options: [
        { value: 'none', label: 'None' },
        { value: 'numbers', label: '1. 2.' },
        { value: 'steps', label: '1.1 1.2' },
      ],
    },
    {
      key: 'doneStyle',
      label: 'Finished tasks',
      hint: 'Edit mode always shows them',
      options: [
        { value: 'strike', label: 'Strike' },
        { value: 'dim', label: 'Fade' },
        { value: 'hide', label: 'Hide' },
      ],
    },
    {
      key: 'exportTicks',
      label: 'PDF and print boxes',
      hint: 'Blank = empty boxes to tick by hand',
      options: [
        { value: 'show', label: 'Show ticks' },
        { value: 'blank', label: 'Blank' },
      ],
    },
  ];

  const sliders: SliderRow[] = [
    { key: 'fontSize', label: 'Font size', unit: 'px' },
    { key: 'lineHeight', label: 'Line height', unit: '' },
    { key: 'rowSpacing', label: 'Row spacing', unit: 'px' },
  ];

  const sample = validateDoc({
    version: 1,
    title: 'Preview',
    pages: [
      {
        title: 'Packing',
        items: [
          { text: 'Documents', type: 'heading' },
          { text: 'Passport', checked: true, children: [{ text: 'Check the expiry date' }, { text: 'Make a copy', note: 'Keep it in a different bag' }] },
          { text: 'Tickets and booking emails' },
          { text: 'Clothes', type: 'heading' },
          { text: 'A long task that wraps onto a second line so you can see the line height clearly' },
          { text: 'Rain jacket', checked: true },
        ],
      },
    ],
  }).doc!;

  let preview = $state<'both' | 'screen' | 'paper'>('both');

  const st = $derived(effectiveSettings());
  const openDoc = $derived(app.kind === 'table' ? app.table : app.doc);
  const hasOwn = $derived(Object.keys(openDoc.settings ?? {}).length > 0);

  function pick(key: ChoiceRow['key'], value: string) {
    setDocSetting(key, value as never);
  }

  function slide(key: SliderRow['key'], e: Event) {
    setDocSetting(key, Number((e.currentTarget as HTMLInputElement).value));
  }

  const fmt = (key: SliderRow['key']) => (key === 'lineHeight' ? st.lineHeight.toFixed(2) : String(st[key]));
</script>

<Dialog bind:open title="Settings" wide>
  <div class="grid gap-5 lg:grid-cols-[minmax(300px,380px)_1fr]">
    <!-- Controls -->
    <div class="flex flex-col gap-3">
      <p class="rounded-soft-sm border-2 border-ink bg-lemon-wash px-3 py-2 text-sm">
        Saved with <b>{openDoc.title || 'this checklist'}</b> (also in its JSON and share links). Applies to View, Edit, PDF and
        print. <span class="chip bg-azure px-1.5 py-0">own</span> = set by this checklist; the rest follow your defaults.
      </p>

      <section class="flex flex-col gap-3 rounded-soft-sm border-2 border-ink p-3">
        <h3 class="text-sm font-bold">Text and spacing</h3>
        {#each sliders as row (row.key)}
          <label class="flex flex-col gap-1">
            <span class="flex items-center justify-between text-sm font-semibold">
              <span class="flex items-center gap-1.5">{row.label}{#if isDocSetting(row.key)}<span class="chip bg-azure px-1.5 py-0">own</span>{/if}</span>
              <span class="chip font-mono">{fmt(row.key)}{row.unit}</span>
            </span>
            <input
              class="range"
              type="range"
              min={RANGES[row.key].min}
              max={RANGES[row.key].max}
              step={RANGES[row.key].step}
              value={st[row.key]}
              oninput={(e) => slide(row.key, e)}
            />
          </label>
        {/each}
      </section>

      {#each choices as row (row.key)}
        <div class="flex flex-wrap items-center justify-between gap-x-3 gap-y-1.5">
          <div class="min-w-0">
            <p class="flex items-center gap-1.5 text-sm font-semibold">
              {row.label}{#if isDocSetting(row.key)}<span class="chip bg-azure px-1.5 py-0">own</span>{/if}
            </p>
            {#if row.hint}<p class="hint text-xs">{row.hint}</p>{/if}
          </div>
          <div class="segmented" role="group" aria-label={row.label}>
            {#each row.options as option (option.value)}
              <button type="button" aria-pressed={st[row.key] === option.value} onclick={() => pick(row.key, option.value)}>{option.label}</button>
            {/each}
          </div>
        </div>
      {/each}
    </div>

    <!-- Live preview -->
    <div class="flex min-w-0 flex-col gap-2">
      <div class="flex items-center justify-between gap-2">
        <h3 class="text-sm font-bold">Live preview</h3>
        <div class="segmented" role="group" aria-label="Preview">
          <button type="button" aria-pressed={preview === 'both'} onclick={() => (preview = 'both')}>Both</button>
          <button type="button" aria-pressed={preview === 'screen'} onclick={() => (preview = 'screen')}>Screen</button>
          <button type="button" aria-pressed={preview === 'paper'} onclick={() => (preview = 'paper')}>PDF / print</button>
        </div>
      </div>
      <div class={['grid items-start gap-3', preview === 'both' && 'xl:grid-cols-2']}>
        {#if preview !== 'paper'}
          <div class="min-w-0 rounded-soft-sm border-2 border-dashed border-ink/40 bg-cream p-3">
            <p class="menu-label px-0 pt-0">Screen</p>
            <PreviewList doc={sample} settings={st} />
          </div>
        {/if}
        {#if preview !== 'screen'}
          <div class="min-w-0 rounded-soft-sm border-2 border-dashed border-ink/40 bg-cream p-3">
            <p class="menu-label px-0 pt-0">PDF / print</p>
            <div class="sheet aspect-auto px-[7%] py-[6%]">
              <PaperDoc doc={sample} settings={st} pages={false} />
            </div>
          </div>
        {/if}
      </div>
    </div>
  </div>

  {#snippet footer()}
    <button class="btn" type="button" title="Save these settings as the default for checklists without their own" onclick={useDocSettingsAsDefault}>
      <Icon name="check" size={16} /> Use as my default
    </button>
    <button class="btn" type="button" title="Remove this checklist's own settings" disabled={!hasOwn} onclick={clearDocSettings}>
      <Icon name="undo" size={16} /> Reset to my defaults
    </button>
    <button class="btn btn-lemon" type="button" onclick={() => (open = false)}>Done</button>
  {/snippet}
</Dialog>
