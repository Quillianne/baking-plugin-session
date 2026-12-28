<script lang="ts">
  import { t } from "./language.ts";

  const { message }: { message: string | undefined } = $props();
</script>

{#if message}<p class="bad" role="alert">{t("problem", { message })}</p>{/if}
