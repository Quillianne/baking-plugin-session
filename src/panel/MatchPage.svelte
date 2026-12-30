<script lang="ts">
  import type { MatchPlayer, Result } from "../../contract/index.d.ts";
  import { arenaName, playlistName } from "../shared/names.ts";
  import Badge from "./Badge.svelte";
  import Dialog from "./Dialog.svelte";
  import { clock, day, speed, time } from "./format.ts";
  import { Asked, type History } from "./history.svelte.ts";
  import { say, t } from "./language.ts";
  import Problem from "./Problem.svelte";
  import ReplayCard from "./ReplayCard.svelte";

  interface Props {
    history: History;
    id: number;
    close: () => void;
    showPlayer: (id: string, name: string) => void;
  }
  const { history, id, close, showPlayer }: Props = $props();

  let deleting = $state(false);
  let problem = $state<string>();
  const asked = new Asked(async () => {
    void history.revision;
    return history.call("match", { id });
  });
  const match = $derived(asked.value);

  const columns = ["score", "goals", "assists", "saves", "shots", "demos"] as const;
  const sides = [
    { team: 0, name: "blue" },
    { team: 1, name: "orange" },
  ] as const;
  const results = [
    { value: "win", name: "win" },
    { value: "loss", name: "loss" },
    { value: null, name: "none" },
  ] as const;

  const teamOf = (players: MatchPlayer[], team: number) =>
    players.filter((player) => player.team === team).sort((a, b) => b.score - a.score);

  /** The game names them in its language, which a replay does not do. */
  function nameOf({ stat, label, count }: MatchPlayer["actions"][number]): string {
    const name = match?.replay != null && stat === "EpicSave" ? t("epicSave") : label;
    return count > 1 ? `${name} ×${count}` : name;
  }

  async function change(action: Promise<null>) {
    try {
      await action;
      problem = undefined;
    } catch (error) {
      problem = error instanceof Error ? error.message : String(error);
    }
  }
  const setResult = (result: Result | null) => change(history.call("setResult", { id, result }));
  const remove = () => change(history.call("deleteMatch", { id }).then((done) => (close(), done)));
</script>

<div class="stack">
  <button class="plain back" onclick={close}>← {t("back")}</button>
  <Problem message={asked.error ?? problem} />

  {#if match === null}
    <p class="soft">{t("gone")}</p>
  {:else if match}
    <header class="card">
      <div class="score">
        <span class="blue">{t("blue")}</span>
        <strong class="blue">{match.score.blue}</strong>
        <span class="soft">–</span>
        <strong class="orange">{match.score.orange}</strong>
        <span class="orange">{t("orange")}</span>
      </div>
      <p>
        <Badge {match} />
        {say(playlistName(match.playlist))} · {arenaName(match.arena, say)}
      </p>
      <p class="soft">
        {day(match.startedAt)}, {time(match.startedAt)} · {clock(match.seconds)}
        {#if match.overtime}· {t("overtime")}{/if}
        {#if match.ending !== "finished"}· {t(match.ending)}{/if}
        {#if match.replay !== null}· {t("fromReplay")}{/if}
        {#if match.team !== null && !match.counted}· {t("notCounted")}{/if}
      </p>
      {#if !match.complete}<p class="soft">{t("incomplete")}</p>{/if}
    </header>

    <ReplayCard {history} {match} />

    <section class="card">
      <table>
        {#each sides as { team, name } (team)}
          <thead>
            <tr>
              <th scope="col" class={name}>{t(name)}</th>
              {#each columns as column (column)}<th scope="col">{t(column)}</th>{/each}
            </tr>
          </thead>
          <tbody>
            {#each teamOf(match.players, team) as player, index (index)}
              <tr class={{ me: player.me }}>
                <td>
                  <div class="player">
                    {#if player.id && !player.me}
                      <button onclick={() => showPlayer(player.id ?? "", player.name)}>{player.name}</button>
                    {:else}
                      <span class="name">{player.name}</span>
                    {/if}
                    {#if player.me}<span class="tag">{t("you")}</span>{/if}
                    {#if !player.id}<span class="tag">{t("bot")}</span>{/if}
                    {#if player.left}<span class="tag">{t("leftMatch")}</span>{/if}
                  </div>
                  {#if player.actions.length > 0}
                    <small class="soft">
                      {player.actions.map(nameOf).join(", ")}
                    </small>
                  {/if}
                </td>
                {#each columns as column (column)}<td>{column === "demos" && !match.complete ? "–" : player[column]}</td>{/each}
              </tr>
            {/each}
          </tbody>
        {/each}
      </table>
    </section>

    <section class="card">
      <h2>{t("goalsOfMatch")}</h2>
      {#if match.partial}<p class="soft">{t("partial")}</p>{/if}
      <ol>
        {#each match.goals as goal, index (index)}
          <li>
            <span class="soft at">{match.complete ? clock(goal.clock, goal.overtime) : "–"}</span>
            <span class="dot {goal.team === 0 ? 'blue' : 'orange'}" title={t(goal.team === 0 ? "blue" : "orange")}></span>
            <span><b>{goal.scorer ?? t("unknownScorer")}</b></span>
            {#if goal.assister}<span class="soft">{t("assistBy", { name: goal.assister })}</span>{/if}
            <span class="soft speed">{goal.speed > 0 ? speed(goal.speed) : "–"}</span>
          </li>
        {:else}
          <li class="soft">{t("noGoal")}</li>
        {/each}
      </ol>
    </section>

    <section class="card actions">
      {#if match.team !== null}
        <div>
          <h2>{t("correct")}</h2>
          <p class="soft">{t("correctHelp")}</p>
        </div>
        <div class="choice" role="group" aria-label={t("correct")}>
          {#each results as { value, name } (name)}
            <button aria-pressed={match.result === value} onclick={() => void setResult(value)}>{t(name)}</button>
          {/each}
        </div>
      {/if}
      <button class="plain danger" onclick={() => (deleting = true)}>{t("delete")}</button>
    </section>
  {/if}
</div>

{#if deleting}
  <Dialog
    title={t("deleteAsk")}
    help={t("deleteHelp")}
    action={t("deleteShort")}
    danger
    confirm={() => void remove()}
    close={() => (deleting = false)}
  />
{/if}

<style>
  .back {
    justify-self: start;
  }
  header {
    display: grid;
    justify-items: center;
    gap: 6px;
    text-align: center;
  }
  header p {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: center;
    gap: 8px;
  }
  .score {
    display: grid;
    grid-template-columns: 1fr auto auto auto 1fr;
    align-items: center;
    gap: 16px;
    font: 600 21px/1 var(--title);
  }
  .score span:first-child {
    text-align: right;
  }
  .score strong {
    font-size: 64px;
    line-height: 0.9;
  }
  .blue {
    color: var(--blue);
  }
  .orange {
    color: var(--orange);
  }
  section {
    overflow-x: auto;
  }
  th.blue,
  th.orange {
    font: 600 18px/1 var(--title);
  }
  tbody + thead th {
    padding-top: 24px;
  }
  td:first-child {
    width: 40%;
    max-width: 280px;
  }
  td small {
    white-space: normal;
  }
  .me td {
    font-weight: 600;
  }
  .player {
    display: flex;
    align-items: center;
    gap: 8px;
  }
  .player button,
  .name {
    min-width: 0;
    padding: 0;
    border: 0;
    background: none;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .player button {
    cursor: pointer;
  }
  .player button:hover {
    text-decoration: underline;
  }
  .tag {
    padding: 0 7px;
    border-radius: 99px;
    background: var(--raised);
    color: var(--soft);
    font-size: 13px;
    font-weight: 400;
  }
  ol {
    margin: 8px 0 0;
    padding: 0;
    list-style: none;
  }
  li {
    display: flex;
    align-items: center;
    gap: 12px;
    padding: 6px 0;
  }
  .at {
    width: 44px;
    text-align: right;
  }
  .dot {
    width: 10px;
    height: 10px;
    border-radius: 50%;
    background: currentColor;
  }
  .speed {
    margin-left: auto;
  }
  .actions {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 16px;
  }
  .choice {
    display: flex;
    border: 1px solid var(--line);
    border-radius: 8px;
    overflow: hidden;
  }
  .choice button {
    min-height: 34px;
    padding: 0 14px;
    border: 0;
    background: none;
    cursor: pointer;
  }
  .choice button + button {
    border-left: 1px solid var(--line);
  }
  .choice button:focus-visible {
    outline-offset: -3px;
  }
  .choice button[aria-pressed="true"] {
    background: var(--raised);
    font-weight: 600;
  }
  .actions .danger {
    margin-left: auto;
  }
</style>
