<!--
  Small read-only rendering of a checklist with the real View-mode rows, for the
  live preview in Settings. Uses the given display settings, not the page's.
-->
<script lang="ts">
  import ViewPage from './ViewPage.svelte';
  import { stepMap } from '$core/model/numbering';
  import { provideSteps } from '$core/ui/stepContext';
  import { settingsAttrs } from '$core/ui/settingsStyle';
  import type { ChecklistDoc } from '$core/model/types';
  import type { Settings } from '$core/state/ui.svelte';

  let { doc, settings }: { doc: ChecklistDoc; settings: Settings } = $props();

  const steps = $derived(settings.numbering === 'none' ? new Map<string, string>() : stepMap(doc, false));
  provideSteps(() => steps);
</script>

<div {...settingsAttrs(settings)} class="pointer-events-none flex flex-col gap-3" inert>
  {#each doc.pages as page, i (page.id)}
    <ViewPage {page} index={i} />
  {/each}
</div>
