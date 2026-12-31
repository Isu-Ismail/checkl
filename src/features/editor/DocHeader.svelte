<!-- Compact title card in Edit mode: editable title/description + progress, then export. -->
<script lang="ts">
  import { app } from '$core/state/store.svelte';
  import ProgressBar from '$core/ui/ProgressBar.svelte';
  import { ExportButtons } from '$features/export';

  let { onpdf, onshare, onprint }: { onpdf: () => void; onshare: () => void; onprint: () => void } = $props();

  /** Attachment: grows the textarea with its content. Re-runs when the description changes. */
  function autosize(node: HTMLTextAreaElement) {
    void app.doc.description;
    node.style.height = 'auto';
    node.style.height = `${node.scrollHeight}px`;
  }
</script>

<header class="card flex flex-col gap-2.5 p-3 shadow-brutal-lg sm:gap-3 sm:p-4 2xl:px-6">
  <div class="min-w-0">
    <input
      class="inline-edit w-full px-1 py-0.5 text-xl leading-tight font-bold tracking-tight sm:text-2xl"
      type="text"
      bind:value={app.doc.title}
      placeholder="Checklist title"
      aria-label="Checklist title"
    />
    <textarea
      class="inline-edit mt-0.5 w-full resize-none overflow-hidden px-1 py-0.5 text-sm text-ink-soft"
      rows="1"
      bind:value={app.doc.description}
      placeholder="Add a short description (optional)"
      aria-label="Description"
      {@attach autosize}
    ></textarea>
  </div>
  <div class="flex flex-wrap items-center justify-between gap-2">
    <div class="min-w-0 flex-[1_1_220px] sm:max-w-sm"><ProgressBar doc={app.doc} /></div>
    <ExportButtons {onpdf} {onshare} {onprint} />
  </div>
</header>
