<!--
  Page layout used by both View and Edit mode (driven by `ui.layout` / `ui.direction`):
  - 'scroll':              pages as cards in one continuous list
  - 'pages' + vertical:    PDF-viewer style paper sheets, top to bottom (sheets grow with content)
  - 'pages' + horizontal:  sheets side by side. Sideways trackpad/Shift+wheel scrolls the strip
                           (native scroll), Left/Right arrow keys and the side buttons move one sheet.
                           Sheets grow with their content; the normal wheel still scrolls the page.
-->
<script lang="ts" generics="T extends { id: string }">
  import type { Snippet } from 'svelte';
  import Icon from './Icon.svelte';
  import { ui } from '../state/ui.svelte';
  import { scrollSheets } from './scroll';

  let { pages, page, between }: { pages: T[]; page: Snippet<[T, number]>; between?: Snippet<[number]> } = $props();

  let strip = $state<HTMLDivElement>();

  function onKeydown(e: KeyboardEvent) {
    if (ui.layout !== 'pages' || ui.direction !== 'horizontal' || !strip) return;
    const target = e.target as HTMLElement | null;
    if (target?.closest('input, textarea, select, [contenteditable], dialog')) return;
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
      e.preventDefault();
      scrollSheets(strip, e.key === 'ArrowLeft' ? -1 : 1);
    }
  }
</script>

<svelte:window onkeydown={onKeydown} />

{#if ui.layout === 'scroll'}
  <div class="flex flex-col gap-5">
    {#each pages as p, i (p.id)}
      {#if i > 0}{@render between?.(i)}{/if}
      {@render page(p, i)}
    {/each}
  </div>
{:else if ui.direction === 'vertical'}
  <div class="flex flex-col items-center gap-3">
    {#each pages as p, i (p.id)}
      <div class="sheet w-full" data-sheet>
        {@render page(p, i)}
      </div>
      <p class="mb-3 text-xs font-bold text-muted">Page {i + 1} of {pages.length}</p>
    {/each}
  </div>
{:else}
  <div class="relative">
    <div class="overflow-x-auto overflow-y-hidden overscroll-x-contain pb-4" bind:this={strip} data-sheet-strip>
      <div class="flex w-max items-start gap-6 px-1 py-1">
        {#each pages as p, i (p.id)}
          <div class="flex flex-none flex-col items-center gap-2">
            <div class="sheet w-sheet max-w-[86vw]" data-sheet>
              {@render page(p, i)}
            </div>
            <p class="text-xs font-bold text-muted">Page {i + 1} of {pages.length}</p>
          </div>
        {/each}
      </div>
    </div>
    {#if pages.length > 1}
      <button class="icon-btn absolute top-1/2 -left-3 size-10 -translate-y-1/2 shadow-brutal-sm" type="button" aria-label="Previous page" onclick={() => strip && scrollSheets(strip, -1)}>
        <Icon name="chevronLeft" size={20} />
      </button>
      <button class="icon-btn absolute top-1/2 -right-3 size-10 -translate-y-1/2 shadow-brutal-sm" type="button" aria-label="Next page" onclick={() => strip && scrollSheets(strip, 1)}>
        <Icon name="chevronRight" size={20} />
      </button>
    {/if}
  </div>
{/if}
