<!-- Compact export row: icon + label on wide screens, icon only on phones. -->
<script lang="ts">
  import Icon from '$core/ui/Icon.svelte';
  import { app } from '$core/state/store.svelte';
  import { stringifyDoc } from '$core/model/serialize';
  import { downloadText, slugify } from '$core/utils/files';

  let { onpdf, onshare, onprint }: { onpdf: () => void; onshare: () => void; onprint: () => void } = $props();

  function exportJson() {
    downloadText(stringifyDoc(app.doc), `${slugify(app.doc.title)}.json`);
  }
</script>

<div class="flex flex-none flex-wrap gap-1.5">
  <button class="btn btn-sm btn-blush" type="button" title="Download PDF" aria-label="Download PDF" onclick={onpdf}>
    <Icon name="download" size={16} /><span class="max-md:hidden">PDF</span>
  </button>
  <button class="btn btn-sm btn-azure" type="button" title="Download JSON" aria-label="Download JSON" onclick={exportJson}>
    <Icon name="file" size={16} /><span class="max-md:hidden">JSON</span>
  </button>
  <button class="btn btn-sm btn-mint" type="button" title="Share link" aria-label="Share link" onclick={onshare}>
    <Icon name="link" size={16} /><span class="max-md:hidden">Share</span>
  </button>
  <button class="btn btn-sm" type="button" title="Print" aria-label="Print" onclick={onprint}>
    <Icon name="printer" size={16} /><span class="max-md:hidden">Print</span>
  </button>
</div>
