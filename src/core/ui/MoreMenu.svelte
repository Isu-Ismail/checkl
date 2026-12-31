<!--
  Small "⋯" dropdown for the top bar on narrow screens. The caller fills it with a snippet
  that receives `close()`. Closes on outside click and Escape.
-->
<script lang="ts">
  import type { Snippet } from 'svelte';
  import Icon from './Icon.svelte';

  let { label = 'More', class: klass = '', children }: { label?: string; class?: string; children: Snippet<[() => void]> } = $props();

  let open = $state(false);
  let root: HTMLDivElement;
  const close = () => (open = false);

  function onWindowClick(e: MouseEvent) {
    if (open && !root.contains(e.target as Node)) close();
  }
  function onWindowKeydown(e: KeyboardEvent) {
    if (open && e.key === 'Escape') close();
  }
</script>

<svelte:window onclick={onWindowClick} onkeydown={onWindowKeydown} />

<div class={['relative flex-none', klass]} bind:this={root}>
  <button class="icon-btn size-9 shadow-brutal-sm" type="button" aria-label={label} title={label} aria-haspopup="true" aria-expanded={open} onclick={() => (open = !open)}>
    <Icon name="dots" size={18} />
  </button>
  {#if open}
    <div class="popover right-0 flex w-[min(260px,calc(100vw-24px))] flex-col gap-1 p-2">
      {@render children(close)}
    </div>
  {/if}
</div>
