<!-- An image from the asset store (IndexedDB) by id. Shows nothing while loading or when missing. -->
<script lang="ts">
  import { assetUrl } from '../assets/assetStore';

  let { assetId, alt = '', class: klass = '', style = '' }: { assetId: string; alt?: string; class?: string; style?: string } = $props();

  let src = $state<string | null>(null);
  $effect(() => {
    const id = assetId;
    let live = true;
    src = null;
    if (id) void assetUrl(id).then((u) => live && (src = u)).catch(() => {});
    return () => (live = false);
  });
</script>

{#if src}<img {src} {alt} class={klass} {style} />{/if}
