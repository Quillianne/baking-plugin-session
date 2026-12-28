<script lang="ts">
  import Empty from "./Empty.svelte";
  import { shortDay } from "./format.ts";
  import { Asked, type History } from "./history.svelte.ts";
  import { t } from "./language.ts";
  import Problem from "./Problem.svelte";

  interface Props {
    history: History;
    showPlayer: (id: string, name: string) => void;
  }
  const { history, showPlayer }: Props = $props();

  const PAGE = 100;
  let search = $state("");
  let pages = $state(1);

  const found = new Asked(async () => {
    void history.revision;
    const asked = { search, limit: PAGE };
    const turns = Array.from({ length: pages }, (_, page) =>
      history.call("players", { ...asked, offset: page * PAGE }),
    );
    const all = await Promise.all(turns);
    return { search: asked.search, players: all.flatMap(({ players }) => players), more: all.at(-1)?.more };
  });
</script>

<div class="stack">
  <input type="search" aria-label={t("search")} placeholder={t("search")} bind:value={search} oninput={() => (pages = 1)} />
  <Problem message={found.error} />
  {#if found.value?.players.length}
    <div class="card">
      <table>
        <thead>
          <tr>
            <th>{t("player")}</th>
            {#each ["together", "against"] as const as side (side)}
              <th>{t(side)}</th>
              <th>{t("winLetter")} – {t("lossLetter")}</th>
            {/each}
            <th>{t("lastSeen")}</th>
          </tr>
        </thead>
        <tbody>
          {#each found.value.players as player (player.id)}
            <tr>
              <td><button onclick={() => showPlayer(player.id, player.name)}>{player.name}</button></td>
              {#each [player.together, player.against] as side, index (index)}
                <td class={{ soft: side.matches === 0 }}>{side.matches || "–"}</td>
                <td class={{ soft: side.matches === 0 }}>
                  {side.matches ? t("recordOf", { wins: side.wins, losses: side.losses }) : "–"}
                </td>
              {/each}
              <td class="soft">{shortDay(player.lastSeenAt)}</td>
            </tr>
          {/each}
        </tbody>
      </table>
    </div>
    {#if found.value.more}
      <button class="plain" onclick={() => pages++}>{t("more")}</button>
    {/if}
  {:else if found.value}
    {#if found.value.search.trim()}
      <Empty title={t("noPlayerFound")} />
    {:else}
      <Empty title={t("noPlayer")} help={t("noPlayerHelp")} />
    {/if}
  {/if}
</div>

<style>
  input {
    width: min(100%, 320px);
  }
  .card {
    padding: 12px 20px;
    overflow-x: auto;
  }
  td button {
    max-width: 32ch;
    padding: 0;
    border: 0;
    background: none;
    font-weight: 500;
    overflow: hidden;
    text-overflow: ellipsis;
    cursor: pointer;
  }
  td button:hover {
    text-decoration: underline;
  }
  .stack > button {
    justify-self: center;
  }
</style>
