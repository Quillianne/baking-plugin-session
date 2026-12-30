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
    gap: 10px 16px;
    margin: 0;
    padding-top: 12px;
    border-top: 1px solid var(--line);
  }
  div {
    display: flex;
    flex-direction: column;
    justify-content: space-between;
  }
  dt {
    color: var(--soft);
    font-size: 12.5px;
    line-height: 1.3;
  }
  small {
    display: block;
    font-size: inherit;
    opacity: 0.8;
  }
  dd {
    margin: 0;
    font: 400 19px/1.4 var(--title);
    white-space: nowrap;
  }
  @media (max-width: 860px) {
    dl {
      grid-template-columns: repeat(3, minmax(0, 1fr));
    }
  }
</style>
