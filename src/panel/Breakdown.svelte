<script lang="ts">
  import type { Group } from "../../contract/index.d.ts";
  import { average, whole, winRate } from "./format.ts";
  import { t } from "./language.ts";

  interface Props {
    title: string;
    first: string;
    groups: Group[];
    name: (key: Group["key"]) => string;
  }
  const { title, first, groups, name }: Props = $props();
  const columns = ["score", "goals", "assists", "saves"] as const;
</script>

<section class="card">
  <h2>{title}</h2>
  <table>
    <thead>
      <tr>
        <th scope="col">{first}</th>
        <th scope="col">{t("matches")}</th>
        <th scope="col">{t("winLetter")} – {t("lossLetter")}</th>
        <th scope="col">{t("winRate")}</th>
        {#each columns as column (column)}<th scope="col">{t("overTime", { name: t(column) })}</th>{/each}
      </tr>
    </thead>
    <tbody>
      {#each groups as { key, numbers } (key)}
        <tr>
          <td>{name(key)}</td>
          <td>{whole(numbers.matches)}</td>
          <td>{t("recordOf", { wins: numbers.wins, losses: numbers.losses })}</td>
          <td>{winRate(numbers)}</td>
          {#each columns as column (column)}<td>{average(numbers[column], numbers.matches)}</td>{/each}
        </tr>
      {/each}
    </tbody>
  </table>
</section>

<style>
  section {
    overflow-x: auto;
  }
  h2 {
    margin-bottom: 4px;
  }
</style>
