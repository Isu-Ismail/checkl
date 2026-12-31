<script lang="ts">
  import ItemNode from './ItemNode.svelte';
  import Icon from '$core/ui/Icon.svelte';
  import { app } from '$core/state/store.svelte';
  import { progressOf } from '$core/model/tree';
  import type { Page } from '$core/model/types';

  let { page, index, count, flat = false }: { page: Page; index: number; count: number; flat?: boolean } = $props();

  const progress = $derived(progressOf(page.items));
  const accents = ['bg-azure', 'bg-blush', 'bg-mint', 'bg-lilac', 'bg-lemon'];
</script>

<section class={['@container px-3 pt-3 pb-2.5 sm:px-4 sm:pt-3.5 2xl:px-6', !flat && 'card']} aria-label={`Page ${index + 1}`}>
  <header class="mb-1.5 flex items-center gap-2.5 border-b-2 border-ink pb-2.5 @max-xl:flex-wrap">
    <span class={['badge', accents[index % accents.length]]}>Page {index + 1}</span>
    <input
      class="inline-edit flex-1 px-1 py-1.5 text-lg font-bold @max-xl:basis-3/5"
      type="text"
      bind:value={page.title}
      placeholder="Page title (optional)"
      aria-label={`Page ${index + 1} title`}
    />
    {#if progress.total > 0}
      <span class="chip" title="Done / total tasks on this page">{progress.done}/{progress.total}</span>
    {/if}
    <div class="flex gap-1">
      <button class="icon-btn" type="button" title="Move page up" aria-label="Move page up" disabled={index === 0} onclick={() => app.movePage(page.id, -1)}>
        <Icon name="up" size={16} />
      </button>
      <button class="icon-btn" type="button" title="Move page down" aria-label="Move page down" disabled={index === count - 1} onclick={() => app.movePage(page.id, 1)}>
        <Icon name="down" size={16} />
      </button>
      <button
        class="icon-btn"
        type="button"
        title="Merge into previous page (remove this page break)"
        aria-label="Merge into previous page"
        disabled={index === 0}
        onclick={() => app.mergeWithPrevious(page.id)}
      >
        <Icon name="merge" size={16} />
      </button>
      <button class="icon-btn icon-btn-danger" type="button" title="Delete page" aria-label="Delete page" onclick={() => app.removePage(page.id)}>
        <Icon name="trash" size={16} />
      </button>
    </div>
  </header>

  {#if page.items.length > 0}
    <ul class="item-body m-0 p-0">
      {#each page.items as item, i (item.id)}
        <ItemNode {item} index={i} siblingCount={page.items.length} pageIndex={index} pageCount={count} />
      {/each}
    </ul>
  {:else}
    <p class="px-1.5 py-3 text-sm text-muted">This page is empty.</p>
  {/if}

  <button class="btn btn-sm btn-ghost mt-1.5" type="button" onclick={() => app.addToPage(page.id)}>
    <Icon name="plus" size={16} /> Add item
  </button>
</section>
