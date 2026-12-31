<script lang="ts">
  import ItemNode from './ItemNode.svelte';
  import Checkbox from './Checkbox.svelte';
  import Icon from '$core/ui/Icon.svelte';
  import { app } from '$core/state/store.svelte';
  import { MAX_DEPTH, type Item } from '$core/model/types';
  import { effectiveSettings } from '$core/state/settings.svelte';
  import { formatStep } from '$core/model/numbering';
  import { useSteps } from '$core/ui/stepContext';

  let {
    item,
    depth = 1,
    index,
    siblingCount,
    pageIndex,
    pageCount,
  }: {
    item: Item;
    depth?: number;
    index: number;
    siblingCount: number;
    pageIndex: number;
    pageCount: number;
  } = $props();

  let noteOpen = $state(false);
  const showNote = $derived(noteOpen || item.note !== '');
  const isTop = $derived(depth === 1);
  const isHeading = $derived(item.type === 'heading');
  const isDone = $derived(item.type === 'task' && item.checked);
  const steps = useSteps();
  const stepNo = $derived(formatStep(steps().get(item.id), effectiveSettings().numbering));
  // 'hide' only applies in View mode; the editor shows finished rows struck through.
  const doneClass = $derived(effectiveSettings().doneStyle === 'dim' ? 'done-dim' : 'done-strike');
  const canSplit = $derived(isTop && index > 0);
  const canUp = $derived(index > 0 || (isTop && pageIndex > 0));
  const canDown = $derived(index < siblingCount - 1 || (isTop && pageIndex < pageCount - 1));
  const label = $derived(item.text || 'empty item');

  function onKeydown(e: KeyboardEvent) {
    const mod = e.ctrlKey || e.metaKey;
    if (e.key === 'Enter' && mod) {
      e.preventDefault();
      app.toggleChecked(item.id);
    } else if (e.key === 'Enter' && !e.shiftKey && !e.altKey) {
      e.preventDefault();
      app.addAfter(item.id);
    } else if (e.key === 'Tab') {
      e.preventDefault();
      if (e.shiftKey) app.outdent(item.id);
      else app.indent(item.id);
    } else if (e.key === 'ArrowUp' && e.altKey) {
      e.preventDefault();
      app.moveUp(item.id);
    } else if (e.key === 'ArrowDown' && e.altKey) {
      e.preventDefault();
      app.moveDown(item.id);
    } else if (e.key === 'PageUp' || (e.key === 'Home' && mod)) {
      e.preventDefault();
      app.focusEdge('first');
    } else if (e.key === 'PageDown' || (e.key === 'End' && mod)) {
      e.preventDefault();
      app.focusEdge('last');
    } else if (e.key === 'ArrowUp' && !e.shiftKey) {
      e.preventDefault();
      app.focusSibling(item.id, -1);
    } else if (e.key === 'ArrowDown' && !e.shiftKey) {
      e.preventDefault();
      app.focusSibling(item.id, 1);
    } else if (e.key === 'Backspace' && item.text === '' && item.children.length === 0) {
      e.preventDefault();
      app.removeItem(item.id);
    } else if (e.key === 'Escape') {
      (e.currentTarget as HTMLInputElement).blur();
    }
  }

  function openNote() {
    noteOpen = true;
    void app.focusNote(item.id);
  }

  function onNoteKeydown(e: KeyboardEvent) {
    if (e.key === 'Enter' || e.key === 'Escape') {
      e.preventDefault();
      void app.focusItem(item.id);
    }
  }
</script>

<li class="list-none">
  <div
    class="item-row edit-row group relative flex min-h-9 items-center gap-2.5 rounded-[10px] border-2 border-transparent px-1.5 transition-colors hover:border-ink hover:bg-surface-2 focus-within:border-ink focus-within:bg-surface-2 @max-2xl:flex-wrap"
  >
    {#if item.type === 'task'}
      <Checkbox bind:checked={item.checked} label={`Done: ${label}`} />
    {:else}
      <span class="item-check grid size-6 flex-none place-items-center rounded-md border-2 border-ink bg-lemon" title="Heading (no checkbox)">
        <Icon name="heading" size={14} stroke={2.6} />
      </span>
    {/if}

    {#if stepNo}<span class="step-no">{stepNo}</span>{/if}
    <input
      class={[
        'inline-edit flex-1 px-0.5 py-0.5',
        isHeading && 'text-[1.08em] font-bold tracking-tight',
        isDone && doneClass,
      ]}
      type="text"
      bind:value={item.text}
      data-item-input={item.id}
      placeholder={isHeading ? 'Heading' : 'Write a task'}
      aria-label={isHeading ? 'Heading text' : 'Task text'}
      onkeydown={onKeydown}
    />

    <!-- mousedown preventDefault keeps focus in the text input, so this toolbar
         (shown on hover / focus-within) does not vanish before the click lands. -->
    <!-- svelte-ignore a11y_interactive_supports_focus -->
    <div
      class="item-actions hidden flex-none gap-1 group-hover:flex group-focus-within:flex @max-2xl:w-full @max-2xl:flex-wrap @max-2xl:pb-1 @max-2xl:pl-[34px]"
      role="toolbar"
      aria-label="Item actions"
      onmousedown={(e) => e.preventDefault()}
    >
      <button class="icon-btn" type="button" title="Add line below (Enter)" aria-label="Add line below" onclick={() => app.addAfter(item.id)}>
        <Icon name="plus" size={16} />
      </button>
      <button class="icon-btn" type="button" title="Add sub-item" aria-label="Add sub-item" disabled={depth >= MAX_DEPTH} onclick={() => app.addChild(item.id)}>
        <Icon name="child" size={16} />
      </button>
      <button class="icon-btn" type="button" title="Move up (Alt+Up)" aria-label="Move up" disabled={!canUp} onclick={() => app.moveUp(item.id)}>
        <Icon name="up" size={16} />
      </button>
      <button class="icon-btn" type="button" title="Move down (Alt+Down)" aria-label="Move down" disabled={!canDown} onclick={() => app.moveDown(item.id)}>
        <Icon name="down" size={16} />
      </button>
      <button class="icon-btn" type="button" title="Outdent (Shift+Tab)" aria-label="Outdent" disabled={isTop} onclick={() => app.outdent(item.id)}>
        <Icon name="outdent" size={16} />
      </button>
      <button class="icon-btn" type="button" title="Indent (Tab)" aria-label="Indent" disabled={index === 0} onclick={() => app.indent(item.id)}>
        <Icon name="indent" size={16} />
      </button>
      <button class="icon-btn" type="button" title="Add a note" aria-label="Add a note" onclick={openNote}>
        <Icon name="note" size={16} />
      </button>
      <button
        class="icon-btn"
        type="button"
        title={isHeading ? 'Turn into task' : 'Turn into heading'}
        aria-label={isHeading ? 'Turn into task' : 'Turn into heading'}
        onclick={() => app.toggleHeading(item.id)}
      >
        <Icon name={isHeading ? 'check' : 'heading'} size={16} />
      </button>
      {#if canSplit}
        <button class="icon-btn" type="button" title="Start a new page here" aria-label="Start a new page here" onclick={() => app.splitPageAt(item.id)}>
          <Icon name="scissors" size={16} />
        </button>
      {/if}
      <button class="icon-btn icon-btn-danger" type="button" title="Delete" aria-label="Delete" onclick={() => app.removeItem(item.id)}>
        <Icon name="trash" size={16} />
      </button>
    </div>
  </div>

  {#if showNote}
    <input
      class="item-note inline-edit -mt-1 mb-1 ml-11 block w-[calc(100%-44px)] rounded-none border-l-[3px]! border-solid! border-lilac! px-2 py-[3px] text-[0.88em] text-ink-soft"
      type="text"
      bind:value={item.note}
      data-note-input={item.id}
      placeholder="Note"
      aria-label="Note"
      onkeydown={onNoteKeydown}
      onblur={() => (noteOpen = false)}
    />
  {/if}

  {#if item.children.length > 0}
    <ul class="m-0 ml-[17px] border-l-2 border-dashed border-ink/25 p-0 pl-[22px] @max-2xl:ml-2.5 @max-2xl:pl-3">
      {#each item.children as child, i (child.id)}
        <ItemNode item={child} depth={depth + 1} index={i} siblingCount={item.children.length} {pageIndex} {pageCount} />
      {/each}
    </ul>
  {/if}
</li>
