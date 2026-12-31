<script lang="ts">
  import DocHeader from './DocHeader.svelte';
  import PageCard from './PageCard.svelte';
  import Icon from '$core/ui/Icon.svelte';
  import PageLayout from '$core/ui/PageLayout.svelte';
  import { app } from '$core/state/store.svelte';
  import { ui } from '$core/state/ui.svelte';
  import { effectiveSettings } from '$core/state/settings.svelte';
  import { stepMap } from '$core/model/numbering';
  import { provideSteps } from '$core/ui/stepContext';
  import { onEditKeydown } from './keyboardEdit';

  let { onpdf, onshare, onprint }: { onpdf: () => void; onshare: () => void; onprint: () => void } = $props();
  /** Side-by-side sheets use the full width; the list and vertical sheets stay a reading width. */
  const wide = $derived(ui.layout === 'pages' && ui.direction === 'horizontal');

  // Step numbers (Settings -> Numbering), computed only when shown.
  const steps = $derived(effectiveSettings().numbering === 'none' ? new Map<string, string>() : stepMap(app.doc));
  provideSteps(() => steps);
</script>

<svelte:window onkeydown={onEditKeydown} />

<div class={['mx-auto flex w-full flex-col gap-4 sm:gap-5', wide ? 'max-w-none' : 'max-w-read']}>
  <DocHeader {onpdf} {onshare} {onprint} />

  <PageLayout pages={app.doc.pages}>
    {#snippet page(p, i)}
      <PageCard page={p} index={i} count={app.doc.pages.length} flat={ui.layout === 'pages'} />
    {/snippet}
    {#snippet between()}
      <div class="flex items-center gap-2.5 text-xs font-bold tracking-widest text-muted uppercase" aria-hidden="true">
        <span class="h-0 flex-1 border-t-2 border-dashed border-ink/40"></span>
        <Icon name="scissors" size={14} /> page break
        <span class="h-0 flex-1 border-t-2 border-dashed border-ink/40"></span>
      </div>
    {/snippet}
  </PageLayout>

  <div class="flex flex-wrap gap-2">
    <button class="btn btn-lemon" type="button" onclick={() => app.addPage()}>
      <Icon name="page" size={16} /> Add page
    </button>
    <button class="btn" type="button" title="Make a copy of this checklist as a table, to add columns like Yes/No/N/A, status or dates" onclick={() => app.copyAsTable()}>
      <Icon name="table" size={16} /> Copy as table
    </button>
  </div>
</div>
