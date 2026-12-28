<script lang="ts">
  import { untrack } from "svelte";
  import type { MatchSummary, Session } from "../../contract/index.d.ts";
  import Empty from "./Empty.svelte";
  import Filters, { everything, toFilter } from "./Filters.svelte";
  import { day, time } from "./format.ts";
  import { Asked, type History } from "./history.svelte.ts";
  import { t } from "./language.ts";
  import MatchRow from "./MatchRow.svelte";
  import Problem from "./Problem.svelte";

  interface Props {
    history: History;
    open: (id: number) => void;
    player: { id: string; name: string } | undefined;
  }
  let { history, open, player = $bindable() }: Props = $props();

  const PAGE = 50;
  let chosen = $state(everything());
  let pages = $state(1);
  const filter = $derived({ ...toFilter(chosen), ...(player && { player: player.id }) });
  const filtered = $derived(Object.keys(filter).length > 0);

  // Other matches: back to the first page.
  $effect(() => {
    void filter;
    untrack(() => (pages = 1));
  });

  const found = new Asked(async () => {
    void history.revision;
    const asked = { ...filter };
    const wanted = pages;
    const matches: MatchSummary[] = [];
    let more = true;
    for (let page = 0; more && page < wanted; page++) {
      const next = await history.call("matches", { ...asked, limit: PAGE, before: matches.at(-1)?.id });
      matches.push(...next.matches);
      more = next.more;
    }
    // Each session with the matches that fit, under its own title.
    const groups = Map.groupBy(matches, ({ session }) => session);
    const sessions = await Promise.all(
      [...groups.keys()].map(async (id) => {
        const { sessions } = await history.call("sessions", { limit: 1, before: id + 1 });
        return sessions[0] as Session;
      }),
    );
    return { more, sessions: sessions.map((session) => ({ session, matches: groups.get(session.id) ?? [] })) };
  });
</script>

<div class="stack">
  <Filters {history} bind:chosen withResult>
    {#if player}
      <button class="plain" aria-label="{t('withPlayer', { name: player.name })}, {t('clearFilters')}" onclick={() => (player = undefined)}>
        {t("withPlayer", { name: player.name })} <span aria-hidden="true">&nbsp;×</span>
      </button>
    {/if}
  </Filters>
  <Problem message={found.error} />

  {#each found.value?.sessions ?? [] as { session, matches } (session.id)}
    <section>
      <header>
        <h2>{day(session.startedAt)}</h2>
        <span class="soft">{time(session.startedAt)} – {time(session.endedAt)}</span>
        <span class="record">
          <span class="good">{session.numbers.wins} {t("winLetter")}</span>
          <span class="bad">{session.numbers.losses} {t("lossLetter")}</span>
        </span>
      </header>
      <div class="card">
        {#each matches as match (match.id)}<MatchRow {match} {open} />{/each}
      </div>
    </section>
  {:else}
    {#if found.value && filtered}
      <Empty title={t("noMatchFound")}>
        <button class="plain" onclick={() => ((chosen = everything()), (player = undefined))}>{t("clearFilters")}</button>
      </Empty>
    {:else if found.value}
      <Empty title={t("noMatch")} help={t("noMatchHelp")} />
    {/if}
  {/each}

  {#if found.value?.more}
    <button class="plain" onclick={() => pages++}>{t("more")}</button>
  {/if}
</div>

<style>
  header {
    display: flex;
    align-items: baseline;
    gap: 12px;
    margin: 8px 0;
  }
  h2::first-letter {
    text-transform: uppercase;
  }
  .record {
    display: flex;
    gap: 12px;
    margin-left: auto;
    font: 600 18px/1 var(--title);
  }
  .card {
    padding: 8px;
  }
  .stack > button {
    justify-self: center;
  }
</style>
