<script lang="ts">
  import type { Snippet } from "svelte";

  const { title, help, children }: { title: string; help?: string; children?: Snippet } = $props();
</script>

<div class="card">
  <h2>{title}</h2>
  {#if help}<p class="soft">{help}</p>{/if}
  {@render children?.()}
</div>

<style>
  div {
    display: grid;
    justify-items: center;
    gap: 8px;
    padding: 48px 24px;
    text-align: center;
  }
  p {
    max-width: 48ch;
  }
</style>
