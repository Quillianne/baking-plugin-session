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
    <header>
      <div class="score">
        <span class="blue">{t("blue")}</span>
        <strong class="blue">{match.score.blue}</strong>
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
    gap: 2px;
  }
  header p {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 8px;
  }
  .score {
    display: flex;
    margin-bottom: 8px;
    font: 400 15px/44px var(--title);
    text-transform: uppercase;
  }
  .score > * {
    padding: 0 12px;
  }
  .score strong {
    padding: 0 14px;
    font-size: 26px;
    font-weight: 400;
  }
  .score .blue {
    background: var(--blue);
    color: var(--paper);
  }
  .score .orange {
    background: var(--orange);
    color: var(--ink);
  }
  section {
    overflow-x: auto;
  }
  th.blue,
  th.orange {
    color: var(--text);
    font-size: 14px;
    font-weight: 600;
  }
  th.blue::before,
  th.orange::before,
  .dot {
    display: inline-block;
    width: 8px;
    height: 8px;
    margin-right: 7px;
    background: var(--blue);
    content: "";
  }
  th.orange::before,
  .dot.orange {
    background: var(--orange);
  }
  tbody + thead th {
    padding-top: 14px;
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
    color: var(--soft);
    font-size: 12px;
    font-weight: 400;
  }
  ol {
    margin: 4px 0 0;
    padding: 0;
    list-style: none;
  }
  li {
    display: flex;
    align-items: center;
    gap: 12px;
    padding: 4px 0;
  }
  .at {
    width: 44px;
    text-align: right;
  }
  li .dot {
    margin: 0;
  }
  .speed {
    margin-left: auto;
  }
  .actions {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 8px 16px;
  }
  .choice {
    display: flex;
  }
  .choice button {
    min-height: 30px;
    padding: 0 12px;
    border: 0;
    background: var(--button);
    font-size: 13px;
    font-weight: 600;
    cursor: pointer;
  }
  .choice button:hover {
    background: var(--button-hover);
  }
  .choice button:focus-visible {
    outline-offset: -3px;
  }
  .choice button[aria-pressed="true"] {
    background: var(--chosen);
    color: var(--on-chosen);
  }
  .actions .danger {
    margin-left: auto;
  }
</style>
