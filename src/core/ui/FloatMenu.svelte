<!--
  Small dropdown that floats above everything (HTML popover, top layer), so it is not
  clipped by a scrolling parent such as a wide table. Placed under its trigger, flipped
  above when there is no room. Closes on outside click, Escape (native light dismiss)
  and page scroll. The caller fills it with a snippet that receives `close()`.
-->
<script lang="ts">
  import type { Snippet } from 'svelte';
  import Icon, { type IconName } from './Icon.svelte';

  let {
    label,
    icon = 'dots',
    iconSize = 14,
    width = 240,
    triggerClass = 'icon-btn',
    trigger,
    children,
  }: {
    label: string;
    icon?: IconName;
    iconSize?: number;
    width?: number;
    triggerClass?: string;
    /** custom trigger content (default: the icon) */
    trigger?: Snippet;
    children: Snippet<[() => void]>;
  } = $props();

  const id = `fm-${Math.random().toString(36).slice(2, 10)}`;
  let button: HTMLButtonElement;
  let panel: HTMLDivElement;
  let open = $state(false);

  function place() {
    const r = button.getBoundingClientRect();
    const w = Math.min(width, innerWidth - 16);
    const left = Math.min(Math.max(8, r.left), innerWidth - w - 8);
    panel.style.width = `${w}px`;
    panel.style.left = `${left}px`;
    panel.style.top = `${r.bottom + 6}px`;
    const h = panel.offsetHeight;
    if (r.bottom + 6 + h > innerHeight - 8 && r.top - 6 - h > 8) panel.style.top = `${r.top - 6 - h}px`;
  }

  function onToggle(e: Event) {
    open = (e as ToggleEvent).newState === 'open';
    if (open) requestAnimationFrame(place);
  }

  const close = () => panel?.hidePopover();

  function onScroll(e: Event) {
    if (open && !panel.contains(e.target as Node)) close();
  }
</script>

<svelte:window onscrollcapture={onScroll} onresize={() => open && close()} />

<button bind:this={button} class={triggerClass} type="button" title={label} aria-label={label} popovertarget={id} aria-expanded={open}>
  {#if trigger}{@render trigger()}{:else}<Icon name={icon} size={iconSize} />{/if}
</button>
<div bind:this={panel} {id} popover="auto" class="float-menu" ontoggle={onToggle}>
  {#if open}{@render children(close)}{/if}
</div>
