<!--
  Read-only view of the open checklist. No editing controls: only searching, ticking boxes,
  exporting and switching pages. Text, structure and pages change only in Edit mode.
-->
<script lang="ts">
  import ViewPage from './ViewPage.svelte';
  import SearchBox from './SearchBox.svelte';
  import PageLayout from '$core/ui/PageLayout.svelte';
  import ProgressBar from '$core/ui/ProgressBar.svelte';
  import { app } from '$core/state/store.svelte';
  import { ui } from '$core/state/ui.svelte';
  import { effectiveSettings } from '$core/state/settings.svelte';
  import { stepMap } from '$core/model/numbering';
  import { provideSteps } from '$core/ui/stepContext';
  import { ExportButtons } from '$features/export';
  import { nav } from './keyboardNav.svelte';

  let { onpdf, onshare, onprint }: { onpdf: () => void; onshare: () => void; onprint: () => void } = $props();
  /** Side-by-side sheets use the full width; the list and vertical sheets stay a reading width. */
  const wide = $derived(ui.layout === 'pages' && ui.direction === 'horizontal');

  // Step numbers (Settings -> Numbering), computed only when shown.
  const steps = $derived(effectiveSettings().numbering === 'none' ? new Map<string, string>() : stepMap(app.doc));
  provideSteps(() => steps);

  // Drop the keyboard selection when another checklist opens or View mode is left.
  $effect(() => {
    void app.currentId;
    nav.clear();
    return () => nav.clear();
  });
</script>

<svelte:window onkeydown={nav.onKeydown} />

<div class={['mx-auto flex w-full flex-col gap-4 sm:gap-5', wide ? 'max-w-none' : 'max-w-read']}>
  <!-- Compact title card: title + progress, then search + export -->
  <header class="card relative z-10 flex flex-col gap-2.5 p-3 shadow-brutal-lg sm:gap-3 sm:p-4 2xl:px-6">
    <div class="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
      <div class="min-w-0 flex-[1_1_240px]">
        <h1 class="text-xl leading-tight font-bold tracking-tight break-words sm:text-2xl">{app.doc.title || 'Untitled checklist'}</h1>
        {#if app.doc.description}
          <p class="mt-0.5 line-clamp-2 text-sm text-ink-soft" title={app.doc.description}>{app.doc.description}</p>
        {/if}
      </div>
      <div class="w-full sm:w-auto sm:min-w-64"><ProgressBar doc={app.doc} /></div>
    </div>
    <div class="flex flex-wrap items-center gap-2">
      <div class="min-w-0 flex-[1_1_220px]"><SearchBox /></div>
      <ExportButtons {onpdf} {onshare} {onprint} />
    </div>
  </header>

  <PageLayout pages={app.doc.pages}>
    {#snippet page(p, i)}
      <ViewPage page={p} index={i} flat={ui.layout === 'pages'} />
    {/snippet}
  </PageLayout>
</div>
