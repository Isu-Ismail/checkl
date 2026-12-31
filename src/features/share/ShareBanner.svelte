<script lang="ts">
  import Icon from '$core/ui/Icon.svelte';
  import { app } from '$core/state/store.svelte';
</script>

{#if app.mode === 'shared'}
  <div class="card mx-auto flex w-full max-w-read flex-wrap items-center gap-3 bg-azure px-3 py-2.5 sm:px-4" role="status">
    <Icon name="link" size={20} />
    <p class="min-w-[200px] flex-1 text-sm font-medium">
      You opened a shared checklist. It is not saved yet. Save it to keep your changes and ticks.
    </p>
    <button class="btn btn-sm" type="button" onclick={() => app.discardShared()}>Close</button>
    <button class="btn btn-sm btn-lemon" type="button" onclick={() => app.saveShared()}>Save to my checklists</button>
  </div>
{/if}
