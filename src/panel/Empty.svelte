<script lang="ts">
  import type { Snippet } from "svelte";

  const { title, help, children }: { title: string; help?: string; children?: Snippet } = $props();
</script>

<div>
  <h2>{title}</h2>
  {#if help}<p class="soft">{help}</p>{/if}
  {@render children?.()}
</div>

<style>
  div {
    display: grid;
    justify-items: start;
    gap: 2px;
  }
  div :global(button) {
    margin-top: 8px;
  }
  p {
    max-width: 60ch;
  }
</style>
