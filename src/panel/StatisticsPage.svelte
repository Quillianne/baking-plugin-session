<script lang="ts">
  import { arenaName, playlistName } from "../shared/names.ts";
  import Breakdown from "./Breakdown.svelte";
  import Chart from "./Chart.svelte";
  import Empty from "./Empty.svelte";
  import Filters, { everything, toFilter } from "./Filters.svelte";
  import { average, countMatches, whole, winRate } from "./format.ts";
  import { Asked, type History } from "./history.svelte.ts";
  import { say, t } from "./language.ts";
  import { toPeriods } from "./periods.ts";
  import Problem from "./Problem.svelte";
  import Tiles from "./Tiles.svelte";

  const { history }: { history: History } = $props();

  let chosen = $state(everything());
  const filter = $derived(toFilter(chosen));
  const filtered = $derived(Object.keys(filter).length > 0);

  const measures = ["score", "goals", "assists", "saves", "shots", "demos"] as const;
  let measure = $state<(typeof measures)[number]>("score");

  // All at once, so that the page never mixes two periods.
  const asked = new Asked(async () => {
    void history.revision;
    const same = { ...filter };
    const [{ numbers }, days, playlists, arenas] = await Promise.all([
      history.call("numbers", same),
      history.call("groups", { by: "day", filter: same }),
      history.call("groups", { by: "playlist", filter: same }),
      history.call("groups", { by: "arena", filter: same }),
    ]);
    return { numbers, ...toPeriods(days), playlists, arenas };
  });
  const steps = { day: "byDay", week: "byWeek", month: "byMonth" } as const;
</script>

<div class="stack">
  <Filters {history} bind:chosen />
  <Problem message={asked.error} />
  {#if asked.value && asked.value.numbers.matches === 0}
    {#if filtered}
      <Empty title={t("noMatchFound")}>
        <button class="plain" onclick={() => (chosen = everything())}>{t("clearFilters")}</button>
      </Empty>
    {:else}
      <Empty title={t("noMatch")} help={t("noMatchHelp")} />
    {/if}
  {:else if asked.value}
    {const { numbers, step, periods, playlists, arenas } = $derived(asked.value)}
    <section class="card record">
      <p><strong>{winRate(numbers)}</strong> <span class="soft">{t("winRate")}</span></p>
      <p><strong class="good">{whole(numbers.wins)}</strong> <span class="soft">{t("wins")}</span></p>
      <p><strong class="bad">{whole(numbers.losses)}</strong> <span class="soft">{t("losses")}</span></p>
      <p><strong>{whole(numbers.matches)}</strong> <span class="soft">{t("matches")}</span></p>
    </section>
    <Tiles {numbers} />

    <div class="charts">
      <section class="card">
        <header>
          <h2>{t("resultsOverTime")} <small class="soft">{t(steps[step])}</small></h2>
          <span class="legend soft">
            <span><i style:background="var(--good)"></i>{t("wins")}</span>
            <span><i style:background="var(--bad)"></i>{t("losses")}</span>
          </span>
        </header>
        <Chart
          title={t("resultsOverTime")}
          whole
          colors={{ up: "var(--good)", down: "var(--bad)" }}
          bars={periods.map(({ label, numbers }) => ({
            label,
            up: numbers.wins,
            down: numbers.losses,
            details: [
              { name: t("wins"), value: whole(numbers.wins), color: "var(--good)" },
              { name: t("losses"), value: whole(numbers.losses), color: "var(--bad)" },
            ],
          }))}
        />
      </section>
      <section class="card">
        <header>
          <h2>{t("overTime", { name: t(measure) })} <small class="soft">{t(steps[step])}</small></h2>
          <select aria-label={t("statistics")} bind:value={measure}>
            {#each measures as name (name)}<option value={name}>{t(name)}</option>{/each}
          </select>
        </header>
        <Chart
          title={t("overTime", { name: t(measure) })}
          colors={{ up: "var(--accent)" }}
          bars={periods.map(({ label, numbers }) => ({
            label,
            up: numbers[measure] / numbers.matches,
            details: [
              { name: t("perMatch"), value: average(numbers[measure], numbers.matches) },
              { name: "", value: countMatches(numbers.matches) },
            ],
          }))}
        />
      </section>
    </div>

    <Breakdown title={t("byMode")} first={t("mode")} groups={playlists} name={(key) => say(playlistName(key as number | null))} />
    <Breakdown title={t("byArena")} first={t("arena")} groups={arenas} name={(key) => arenaName(String(key), say)} />
  {/if}
</div>

<style>
  .record {
    display: flex;
    flex-wrap: wrap;
    gap: 16px 40px;
  }
  .record p {
    display: grid;
    gap: 4px;
  }
  .record strong {
    font: 700 48px/0.9 var(--title);
  }
  .charts {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(min(100%, 400px), 1fr));
    gap: 16px;
  }
  .charts .card {
    min-width: 0;
  }
  header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    min-height: 36px;
    margin-bottom: 12px;
  }
  h2 small {
    font: 400 14px/1 Barlow, system-ui, sans-serif;
  }
  .legend {
    display: flex;
    gap: 12px;
    font-size: 13px;
  }
  .legend i {
    display: inline-block;
    width: 10px;
    height: 10px;
    margin-right: 6px;
    border-radius: 3px;
  }
</style>
