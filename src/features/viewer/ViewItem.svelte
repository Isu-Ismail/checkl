<script lang="ts">
  import ViewItem from './ViewItem.svelte';
  import Icon from '$core/ui/Icon.svelte';
  import type { Item } from '$core/model/types';
  import { jump } from './jump.svelte';
  import { nav } from './keyboardNav.svelte';
  import { effectiveSettings } from '$core/state/settings.svelte';
  import { formatStep } from '$core/model/numbering';
  import { isSubtreeDone } from '$core/model/tree';
  import { useSteps } from '$core/ui/stepContext';

  let { item }: { item: Item } = $props();

  const isDone = $derived(item.type === 'task' && item.checked);
  const steps = useSteps();
  const stepNo = $derived(formatStep(steps().get(item.id), effectiveSettings().numbering));
  const doneClass = $derived(effectiveSettings().doneStyle === 'dim' ? 'done-dim' : 'done-strike');

  /** Settings -> Done items -> Hide: drop a finished task, unless something under it is still open. */
  const hidden = $derived(effectiveSettings().doneStyle === 'hide' && isDone && isSubtreeDone(item));
  /** Rows the editor left empty are not shown when reading. */
  const children = $derived(item.children.filter((c) => c.text.trim() || c.children.length));
</script>

{#if !hidden}
<li class="list-none scroll-mt-32" data-view-item={item.id}>
  <div class={['rounded-[10px] transition-[background-color,box-shadow] duration-500', jump.highlightId === item.id && 'bg-lemon-wash shadow-[0_0_0_3px_var(--color-lemon)]']}>
  {#if item.type === 'heading'}
    <div class="view-heading mt-[0.4em] flex items-center gap-2 first:mt-0">
      <span class="grid size-6 flex-none place-items-center rounded-md border-2 border-ink bg-lemon" aria-hidden="true">
        <Icon name="heading" size={14} stroke={2.6} />
      </span>
      <h4 class="text-[1.05em] font-bold tracking-tight">{item.text}</h4>
    </div>
  {:else}
    <label
      class={['item-row flex cursor-pointer items-start gap-3 rounded-[10px] px-1.5 transition-colors hover:bg-surface-2', nav.cursorId === item.id && 'kb-cursor']}
      data-view-task={item.id}
      data-done={isDone}
    >
      <span class="check item-check mt-[calc((1lh-24px)/2)]">
        <input type="checkbox" bind:checked={item.checked} aria-label={`Done: ${item.text}`} onchange={() => (nav.cursorId = item.id)} />
        <span class="check-box" aria-hidden="true">
          <svg viewBox="0 0 24 24" width="16" height="16">
            <path d="M20 6 9 17l-5-5" fill="none" stroke="currentColor" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round" />
          </svg>
        </span>
      </span>
      <span class="min-w-0 flex-1">
        <span class={['flex items-baseline gap-2', isDone && doneClass]}>{#if stepNo}<span class="step-no">{stepNo}</span>{/if}<span class="min-w-0">{item.text}</span></span>
        {#if item.note}<span class="mt-0.5 block border-l-[3px] border-lilac pl-2 text-[0.88em] text-ink-soft">{item.note}</span>{/if}
      </span>
    </label>
  {/if}

  </div>

  {#if children.length > 0}
    <ul class="m-0 ml-[17px] border-l-2 border-dashed border-ink/25 p-0 pl-[18px]">
      {#each children as child (child.id)}
        <ViewItem item={child} />
      {/each}
    </ul>
  {/if}
</li>
{/if}
