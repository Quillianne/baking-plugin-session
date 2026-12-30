<script lang="ts">
  import { Asked, type History } from "./history.svelte.ts";
  import { t } from "./language.ts";
  import MatchRow from "./MatchRow.svelte";
  import { missingReplays } from "./missing.ts";

  const { history, open }: { history: History; open: (id: number) => void } = $props();

  /** The user may be saving them in the game. */
  const LOOK_EVERY = 15_000;

  let looks = $state(0);
  $effect(() => {
    const timer = setInterval(() => looks++, LOOK_EVERY);
    return () => clearInterval(timer);
  });

  // Without an answer, there is nothing to remind of.
  const missing = new Asked(async () => {
    void history.revision;
    void looks;
    return missingReplays(history);
  });
  const count = $derived(missing.value?.length ?? 0);
</script>

{#if count > 0}
  <details class="card">
    <summary>{count === 1 ? t("missingOne") : t("missingSome", { n: count })}</summary>
    <p class="soft">{t("missingHelp")}</p>
    {#each missing.value as match (match.id)}<MatchRow {match} {open} />{/each}
  </details>
{/if}

<style>
  summary {
    cursor: pointer;
    font-weight: 600;
  }
  p {
    margin: 4px 0 8px;
  }
</style>
