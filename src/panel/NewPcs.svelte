<script lang="ts">
  import type { History } from "./history.svelte.ts";
  import { t } from "./language.ts";
  import Problem from "./Problem.svelte";

  const { history }: { history: History } = $props();

  let problem = $state<string>();
  const asked = $derived(history.pcs.filter(({ chosen }) => !chosen));

  async function choose(source: string, record: boolean, mine: boolean) {
    try {
      await history.call("configurePc", { source, record, mine });
      problem = undefined;
    } catch (error) {
      problem = error instanceof Error ? error.message : String(error);
    }
  }
</script>

{#each asked as { source, name } (source)}
  <section class="card">
    <h2>{t("newPc", { name: name || t("otherPc") })}</h2>
    <p class="soft">{t("newPcHelp")}</p>
    <div>
      <button class="plain main" onclick={() => choose(source, true, true)}>{t("newPcMine")}</button>
      <button class="plain" onclick={() => choose(source, true, false)}>{t("newPcKeep")}</button>
      <button class="plain" onclick={() => choose(source, false, false)}>{t("newPcIgnore")}</button>
    </div>
  </section>
{/each}
<Problem message={problem} />

<style>
  section {
    display: grid;
    gap: 6px;
    margin-bottom: 16px;
    padding: 20px;
  }
  div {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    margin-top: 8px;
  }
</style>
