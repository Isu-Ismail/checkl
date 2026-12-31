<!--
  Print layout: hidden on screen, shown only when printing (browser Print > Save as PDF).
  Renders the plain PaperDoc with the current display settings.
-->
<script lang="ts">
  import { app } from '$core/state/store.svelte';
  import { effectiveSettings } from '$core/state/settings.svelte';
  import PaperDoc from './PaperDoc.svelte';
  import TablePaper from './TablePaper.svelte';
</script>

<div class="hidden print:block">
  {#if app.kind === 'table'}
    <TablePaper doc={app.table} settings={effectiveSettings()} />
  {:else}
    <PaperDoc doc={app.doc} settings={effectiveSettings()} />
  {/if}
</div>
