<script lang="ts">
  import { arenaName } from "../shared/names.ts";
  import { day, time } from "./format.ts";
  import { Asked, type History } from "./history.svelte.ts";
  import { say, t } from "./language.ts";
  import Problem from "./Problem.svelte";

  const { history }: { history: History } = $props();

  let problem = $state<string>();
  /** One at a time: an answer can settle others. */
  const asked = new Asked(async () => {
    void history.revision;
    const [doubt] = await history.call("doubts", null);
    const match = doubt && (await history.call("match", { id: doubt.match }));
    return match ? { doubt, match } : null;
  });

  const when = (at: number) => `${day(at)}, ${time(at)}`;

  async function answer(match: number, name: string, yes: boolean) {
    try {
      await history.call("settleDoubt", { match, name, yes });
      problem = undefined;
    } catch (error) {
      problem = error instanceof Error ? error.message : String(error);
    }
  }
</script>

{#if asked.value}
  {const { doubt, match } = $derived(asked.value)}
  <section class="card" aria-label={t("doubt")}>
    <div>
      <h2>{t("doubt")}</h2>
      <p class="soft">
        {t("doubtHelp", {
          replay: when(doubt.startedAt),
          match: when(match.startedAt),
          score: `${match.score.blue} – ${match.score.orange}`,
          arena: arenaName(match.arena, say),
        })}
      </p>
      <Problem message={problem} />
    </div>
    <div class="buttons">
      <button class="plain" onclick={() => void answer(match.id, doubt.name, false)}>{t("doubtNo")}</button>
      <button class="plain main" onclick={() => void answer(match.id, doubt.name, true)}>{t("doubtYes")}</button>
    </div>
  </section>
{/if}

<style>
  section {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 16px;
    margin-bottom: 16px;
  }
  div:first-child {
    flex: 1 1 320px;
    display: grid;
    gap: 4px;
  }
  .buttons {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
  }
</style>
