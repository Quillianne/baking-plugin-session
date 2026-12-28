<script lang="ts">
  import type { MatchSummary } from "../../contract/index.d.ts";
  import { t } from "./language.ts";

  const { match }: { match: Pick<MatchSummary, "result" | "team"> } = $props();
  const name = $derived(match.result ? t(match.result) : match.team === null ? t("watched") : t("none"));
</script>

<span class={match.result} title={name}>
  <span aria-hidden="true">
    {match.result === "win" ? t("winLetter") : match.result === "loss" ? t("lossLetter") : "–"}
  </span>
  <span class="visually-hidden">{name}</span>
</span>

<style>
  span:first-child:not(span span) {
    display: inline-grid;
    place-items: center;
    flex: none;
    width: 28px;
    height: 28px;
    border-radius: 6px;
    background: var(--raised);
    color: var(--soft);
    font: 700 17px/1 var(--title);
  }
  .win:not(span span) {
    background: color-mix(in srgb, var(--good) 20%, transparent);
    color: var(--good);
  }
  .loss:not(span span) {
    background: color-mix(in srgb, var(--bad) 18%, transparent);
    color: var(--bad);
  }
</style>
