<script lang="ts">
  import { app } from '../state/store.svelte';
  import Icon from './Icon.svelte';
</script>

<div class="pointer-events-none fixed right-4 bottom-4 left-4 z-50 flex flex-col items-end gap-2 print:hidden" aria-live="polite">
  {#each app.toasts as toast (toast.id)}
    <div
      class={[
        'card pointer-events-auto flex max-w-md items-center gap-3 px-4 py-2.5 text-sm font-medium',
        toast.tone === 'error' ? 'bg-error-wash' : 'bg-surface',
      ]}
      role={toast.tone === 'error' ? 'alert' : 'status'}
    >
      <span class="flex-1">{toast.message}</span>
      {#if toast.action}
        <button
          class="btn btn-sm btn-lemon"
          type="button"
          onclick={() => {
            toast.action?.();
            app.dismissToast(toast.id);
          }}>{toast.actionLabel ?? 'OK'}</button
        >
      {/if}
      <button class="icon-btn" type="button" aria-label="Dismiss" onclick={() => app.dismissToast(toast.id)}>
        <Icon name="x" size={14} />
      </button>
    </div>
  {/each}
</div>
