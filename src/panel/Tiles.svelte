<script lang="ts">
  import type { Numbers } from "../../contract/index.d.ts";
  import { average, duration, share, speed, whole } from "./format.ts";
  import { t } from "./language.ts";

  const { numbers }: { numbers: Numbers } = $props();

  const averages = ["score", "goals", "assists", "saves", "shots", "demos"] as const;
  const totals = $derived([
    [t("shooting"), share(numbers.goals, numbers.shots)],
    [t("goalDifference"), `${whole(numbers.goalsFor)} – ${whole(numbers.goalsAgainst)}`],
    [t("mvps"), whole(numbers.mvps)],
    [t("overtimes"), whole(numbers.overtimes)],
    [t("fastestGoal"), numbers.fastestGoal === null ? "–" : speed(numbers.fastestGoal)],
    [t("time"), duration(numbers.seconds)],
  ]);
</script>

<dl>
  {#each averages as name (name)}
    <div>
      <dt>{t(name)} <small>{t("perMatch")}</small></dt>
      <dd>{average(numbers[name], numbers.matches)}</dd>
    </div>
  {/each}
  {#each totals as [name, value] (name)}
    <div>
      <dt>{name}</dt>
      <dd>{value}</dd>
    </div>
  {/each}
</dl>

<style>
  dl {
    display: grid;
    grid-template-columns: repeat(6, minmax(0, 1fr));
    gap: 1px;
    margin: 0;
    border: 1px solid var(--line);
    border-radius: 12px;
    background: var(--line);
    overflow: hidden;
  }
  div {
    display: flex;
    flex-direction: column;
    justify-content: space-between;
    gap: 6px;
    padding: 14px 16px;
    background: var(--surface);
  }
  dt {
    color: var(--soft);
    font-size: 13px;
    line-height: 1.3;
  }
  small {
    display: block;
    font-size: inherit;
    opacity: 0.8;
  }
  dd {
    margin: 0;
    font: 600 26px/1 var(--title);
    white-space: nowrap;
  }
  @media (max-width: 860px) {
    dl {
      grid-template-columns: repeat(3, minmax(0, 1fr));
    }
  }
</style>
