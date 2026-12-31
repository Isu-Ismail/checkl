<script lang="ts">
  import { docProgress } from '../model/tree';
  import type { ChecklistDoc } from '../model/types';

  let { doc }: { doc: ChecklistDoc } = $props();

  const progress = $derived(docProgress(doc));
  const percent = $derived(progress.total ? Math.round((progress.done / progress.total) * 100) : 0);
</script>

<div class="flex items-center gap-2">
  <div class="progress-track h-3 min-w-16 flex-1" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow={percent} aria-label="Progress">
    <div class="progress-bar" style:width={`${percent}%`}></div>
  </div>
  <span class="chip" title={`${progress.done} of ${progress.total} tasks done`}>{progress.done}/{progress.total}</span>
  <span class="chip" title="Pages">{doc.pages.length} {doc.pages.length === 1 ? 'page' : 'pages'}</span>
</div>
