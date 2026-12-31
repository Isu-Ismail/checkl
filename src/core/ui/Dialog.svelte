<script lang="ts">
  import type { Snippet } from 'svelte';
  import Icon from './Icon.svelte';

  let {
    open = $bindable(false),
    title,
    children,
    footer,
    wide = false,
  }: { open?: boolean; title: string; children: Snippet; footer?: Snippet; wide?: boolean } = $props();

  let dialog: HTMLDialogElement;

  $effect(() => {
    if (open && !dialog.open) dialog.showModal();
    else if (!open && dialog.open) dialog.close();
  });

  function onBackdrop(e: MouseEvent) {
    if (e.target === dialog) open = false;
  }
</script>

<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_noninteractive_element_interactions -->
<dialog bind:this={dialog} class={['dialog', wide && 'dialog-wide']} aria-label={title} onclose={() => (open = false)} onclick={onBackdrop}>
  {#if open}
    <div class="flex max-h-[calc(100dvh-36px)] flex-col">
      <header class="flex items-center justify-between gap-3 border-b-2 border-ink bg-lemon px-5 py-3.5">
        <h2 class="text-lg font-bold">{title}</h2>
        <button class="icon-btn icon-btn-danger" type="button" aria-label="Close" onclick={() => (open = false)}>
          <Icon name="x" size={16} />
        </button>
      </header>
      <div class="flex flex-col gap-4 overflow-auto px-5 py-4">
        {@render children()}
      </div>
      {#if footer}
        <footer class="flex flex-wrap justify-end gap-2 border-t-2 border-ink px-5 py-3.5">
          {@render footer()}
        </footer>
      {/if}
    </div>
  {/if}
</dialog>
