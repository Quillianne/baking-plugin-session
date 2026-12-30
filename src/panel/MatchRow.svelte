<script lang="ts">
  import type { MatchSummary } from "../../contract/index.d.ts";
  import { arenaName, playlistName } from "../shared/names.ts";
  import Badge from "./Badge.svelte";
  import { time } from "./format.ts";
  import { say, some, t } from "./language.ts";

  const { match, open }: { match: MatchSummary; open: (id: number) => void } = $props();

  /** The player's goals come first. */
  const score = $derived(
    match.team === 1 ? [match.score.orange, match.score.blue] : [match.score.blue, match.score.orange],
  );
  const notes = $derived([
    ...(match.pc === null ? [] : [match.pc]),
    ...(match.replay === null ? [] : [t("fromReplay")]),
    ...(match.team === null ? [t("watched")] : []),
    ...(match.overtime ? [t("overtime")] : []),
    ...(match.ending === "finished" ? [] : [t(match.ending)]),
    ...(match.me?.mvp ? [t("mvps")] : []),
    ...(match.team !== null && !match.counted ? [t("notCounted")] : []),
  ]);
</script>

<button onclick={() => open(match.id)}>
  <Badge {match} />
  <span class="score">{score[0]} – {score[1]}</span>
  <span class="where">
    <span class="mode">{say(playlistName(match.playlist))}</span>
    <span class="soft">{arenaName(match.arena, say)}</span>
  </span>
  <span class="notes">
    {#each notes as note (note)}<span>{note}</span>{/each}
  </span>
  <span class="me soft">
    {#if match.me}
      {#each ["goals", "assists", "saves"] as const as name (name)}
        <span><b>{match.me[name]}</b> {some(match.me[name], name)}</span>
      {/each}
    {/if}
  </span>
  <span class="soft">{time(match.startedAt)}</span>
</button>

<style>
  button {
    display: flex;
    align-items: center;
    gap: 16px;
    width: 100%;
    min-height: 56px;
    padding: 6px 12px;
    border: 0;
    border-radius: 8px;
    background: none;
    text-align: left;
    white-space: nowrap;
    cursor: pointer;
  }
  button:hover {
    background: var(--raised);
  }
  .score {
    width: 56px;
    font: 700 22px/1 var(--title);
  }
  .where {
    display: grid;
    flex: 1 1 140px;
    min-width: 0;
    line-height: 1.35;
  }
  .where span {
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .where .soft {
    font-size: 13px;
  }
  .mode {
    font-weight: 500;
  }
  .notes {
    display: flex;
    gap: 6px;
  }
  .notes span {
    padding: 1px 8px;
    border-radius: 99px;
    background: var(--raised);
    color: var(--soft);
    font-size: 13px;
  }
  button:hover .notes span {
    background: var(--ground);
  }
  .me {
    display: flex;
    gap: 14px;
    font-size: 13px;
  }
  .me b {
    color: var(--text);
    font-size: 15px;
    font-weight: 600;
  }
  @media (max-width: 820px) {
    .me {
      display: none;
    }
  }
  @media (max-width: 560px) {
    .notes {
      display: none;
    }
  }
</style>
