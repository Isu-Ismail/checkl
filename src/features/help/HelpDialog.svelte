<!-- Keyboard shortcuts. Opened with the "?" button or the "?" key (desktop only). -->
<script lang="ts">
  import Dialog from '$core/ui/Dialog.svelte';

  let { open = $bindable(false) }: { open?: boolean } = $props();

  const isMac = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform);
  const mod = isMac ? '⌘' : 'Ctrl';

  const groups: { title: string; rows: [string[], string][] }[] = [
    {
      title: 'View mode',
      rows: [
        [['↑', '↓'], 'Move to the previous / next task'],
        [[mod, '↑ / ↓'], 'Jump to the previous / next unfinished task'],
        [[mod, 'Enter'], 'Go to the first unfinished task (press again to clear)'],
        [['Enter'], 'Select the first task when nothing is selected'],
        [['PgUp', 'Home'], 'First task (top)'],
        [['PgDn', 'End'], 'Last task (bottom)'],
        [['Space'], 'Tick or untick the selected task (Enter works too)'],
        [['E'], 'Edit the selected task (opens Edit mode)'],
        [['Esc'], 'Clear the selection and the search'],
        [['/'], 'Search; Enter on a result selects it'],
        [['←', '→'], 'Previous / next page (side-by-side pages)'],
      ],
    },
    {
      title: 'Edit mode',
      rows: [
        [['↓', 'Enter'], 'Start editing at the first line (when no line is focused)'],
        [['↑'], 'Start editing at the last line (when no line is focused)'],
        [['PgUp', 'Home'], 'Go to the first line'],
        [['PgDn', 'End'], 'Go to the last line (in a line: PgUp / PgDn)'],
        [['Enter'], 'New line below'],
        [['Tab'], 'Indent'],
        [['Shift', 'Tab'], 'Outdent'],
        [['Alt', '↑ / ↓'], 'Move the line up / down'],
        [['↑', '↓'], 'Go to the previous / next line'],
        [[mod, 'Enter'], 'Tick or untick the line'],
        [['Backspace'], 'Delete an empty line'],
        [['Esc'], 'Stop editing the line'],
      ],
    },
    {
      title: 'Tables (Edit mode)',
      rows: [
        [['Enter'], 'New row below (in the row text)'],
        [['Shift', 'Enter'], 'New sub-row'],
        [[mod, 'Shift', 'Enter'], 'New row above'],
        [['Tab'], 'Make it a sub-row of the row above (in the row text; elsewhere: next cell)'],
        [['Shift', 'Tab'], 'Move it out one level (in the row text)'],
        [[mod, '] / ['], 'Indent / outdent from any cell'],
        [['Alt', '↑ / ↓'], 'Move the row up / down'],
        [['Alt', '← / →'], 'Outdent / indent'],
        [[mod, 'D'], 'Duplicate the row with its sub-rows'],
        [[mod, 'Shift', '1 / 2 / 3'], 'Make it a task / section / note row'],
        [[mod, 'Shift', 'Backspace'], 'Delete the row (Backspace on an empty row too)'],
      ],
    },
    {
      title: 'Tables (both modes)',
      rows: [
        [[mod, 'Enter'], 'Mark the row done / not done'],
        [['↑', '↓'], 'Same column in the row above / below'],
        [['←', '→'], 'Previous / next cell (at the edge of the text)'],
        [['Enter'], 'Next row down (in an answer cell)'],
        [['PgUp', 'PgDn'], 'First / last row'],
        [['Esc'], 'Leave the cell'],
      ],
    },
    {
      title: 'Anywhere',
      rows: [
        [[mod, 'Z'], 'Undo (Edit mode)'],
        [[mod, 'Shift', 'Z'], 'Redo (Edit mode)'],
        [['?'], 'Show this help'],
      ],
    },
  ];
</script>

<Dialog bind:open title="Keyboard shortcuts">
  {#each groups as group (group.title)}
    <section>
      <h3 class="mb-2 text-sm font-bold">{group.title}</h3>
      <dl class="m-0 grid gap-1.5">
        {#each group.rows as [keys, what] (what)}
          <div class="flex items-center justify-between gap-4 border-b border-dashed border-ink/20 pb-1.5">
            <dt class="order-last flex flex-none gap-1">
              {#each keys as key (key)}<kbd class="kbd">{key}</kbd>{/each}
            </dt>
            <dd class="m-0 text-sm text-ink-soft">{what}</dd>
          </div>
        {/each}
      </dl>
    </section>
  {/each}
</Dialog>
