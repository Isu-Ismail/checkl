<script lang="ts">
  import ViewItem from './ViewItem.svelte';
  import { progressOf } from '$core/model/tree';
  import type { Page } from '$core/model/types';

  let { page, index, flat = false }: { page: Page; index: number; flat?: boolean } = $props();

  const items = $derived(page.items.filter((i) => i.text.trim() || i.children.length));
  const progress = $derived(progressOf(page.items));
  const accents = ['bg-azure', 'bg-blush', 'bg-mint', 'bg-lilac', 'bg-lemon'];
</script>

<section class={['px-3 pt-3 pb-3 sm:px-5 sm:pt-4 sm:pb-4 2xl:px-7', !flat && 'card']} aria-label={`Page ${index + 1}`}>
  <header class="mb-2 flex items-center gap-2.5 border-b-2 border-ink pb-2.5">
    <span class={['badge', accents[index % accents.length]]}>Page {index + 1}</span>
    <h3 class="min-w-0 flex-1 truncate text-lg font-bold">{page.title}</h3>
    {#if progress.total > 0}
      <span class="chip">{progress.done}/{progress.total}</span>
    {/if}
  </header>

  {#if items.length > 0}
    <ul class="item-body m-0 p-0">
      {#each items as item (item.id)}
        <ViewItem {item} />
      {/each}
    </ul>
  {:else}
    <p class="px-1.5 py-3 text-sm text-muted">Nothing on this page.</p>
  {/if}
</section>
