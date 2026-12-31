<script lang="ts">
  let {
    checked = $bindable(false),
    label,
  }: { checked?: boolean; label: string } = $props();
</script>

<label class="check item-check">
  <input type="checkbox" bind:checked aria-label={label} />
  <span class="check-box" aria-hidden="true">
    <svg viewBox="0 0 24 24" width="16" height="16">
      <path d="M20 6 9 17l-5-5" fill="none" stroke="currentColor" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round" />
    </svg>
  </span>
</label>
