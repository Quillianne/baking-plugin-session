<script lang="ts">
  import { playlistName } from "../shared/names.ts";
  import Breakdown from "./Breakdown.svelte";
  import Dialog from "./Dialog.svelte";
  import Empty from "./Empty.svelte";
  import { countMatches, day, time, winRate } from "./format.ts";
  import { Asked, type History } from "./history.svelte.ts";
  import { say, t } from "./language.ts";
  import MatchRow from "./MatchRow.svelte";
  import MissingReplays from "./MissingReplays.svelte";
  import Problem from "./Problem.svelte";
  import Tiles from "./Tiles.svelte";

  const { history, open }: { history: History; open: (id: number) => void } = $props();

  let asking = $state(false);
  const current = $derived(history.current);
  const today = $derived(
    current?.session && new Date(current.session.startedAt).toDateString() === new Date().toDateString(),
  );

  // Watched and offline matches too, which `recent` leaves out.
  const matches = new Asked(async () => {
    void history.revision;
    const session = history.current?.session;
    return session ? (await history.call("matches", { session: session.id, limit: 200 })).matches : [];
  });
</script>

{#if current && !current.session}
  <Empty title={t("noSession")} help={t("noSessionHelp")} />
{:else if current?.session}
  {const { numbers, streak, playlists } = $derived(current)}
  {const session = $derived(current.session)}
  <div class="stack">
    <section class="top">
      <div class="record">
        <p><strong class="good">{numbers.wins}</strong> <span>{t("wins")}</span></p>
        <p><strong class="bad">{numbers.losses}</strong> <span>{t("losses")}</span></p>
        <p><strong>{winRate(numbers)}</strong> <span>{t("winRate")}</span></p>
      </div>
      <div class="about">
        <button class="plain" onclick={() => (asking = true)}>{t("newSession")}</button>
        <p class="soft">
          {t("since", {
            time: today ? time(session.startedAt) : `${day(session.startedAt)}, ${time(session.startedAt)}`,
          })} · {countMatches(numbers.matches)}
        </p>
        {#if streak && streak.count > 1}
          <p class={streak.result === "win" ? "good" : "bad"}>
            {t(streak.result === "win" ? "winStreak" : "lossStreak", { n: streak.count })}
          </p>
        {/if}
      </div>
    </section>
    <Tiles {numbers} />
    {#if playlists.length > 1}
      <Breakdown
        title={t("byMode")}
        first={t("mode")}
        groups={playlists.map(({ playlist, numbers }) => ({ key: playlist, numbers }))}
        name={(key) => say(playlistName(key as number | null))}
      />
    {/if}
    <MissingReplays {history} {open} />
    <Problem message={matches.error} />
    {#if matches.value?.length}
      <section>
        {#each matches.value as match (match.id)}<MatchRow {match} {open} />{/each}
      </section>
    {/if}
  </div>
{/if}

{#if asking}
  <Dialog
    title={t("newSessionAsk")}
    help={t("newSessionHelp")}
    action={t("begin")}
    confirm={() => void history.call("startSession", null)}
    close={() => (asking = false)}
  />
{/if}

<style>
  .top {
    display: flex;
    flex-wrap: wrap;
    align-items: flex-start;
    justify-content: space-between;
    gap: 12px 32px;
  }
  .record {
    display: flex;
    gap: 28px;
  }
  .record p {
    display: grid;
  }
  .record strong {
    font: 400 40px/1.2 var(--title);
  }
  .record span {
    color: var(--soft);
  }
  .about {
    display: grid;
    justify-items: end;
    gap: 2px;
    text-align: right;
  }
  .about button {
    margin-bottom: 6px;
  }
  @media (max-width: 600px) {
    .about {
      justify-items: start;
      text-align: left;
    }
  }
</style>
