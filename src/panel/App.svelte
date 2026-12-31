<script lang="ts">
  import type { History } from "./history.svelte.ts";
  import Doubts from "./Doubts.svelte";
  import HistoryPage from "./HistoryPage.svelte";
  import { t } from "./language.ts";
  import NewPcs from "./NewPcs.svelte";
  import MatchPage from "./MatchPage.svelte";
  import PlayersPage from "./PlayersPage.svelte";
  import SessionPage from "./SessionPage.svelte";
  import StatisticsPage from "./StatisticsPage.svelte";

  const { history }: { history: History } = $props();

  const tabs = ["session", "history", "statistics", "players"] as const;
  let tab = $state<(typeof tabs)[number]>("session");
  let match = $state<number>();
  /** The player whose matches are shown in the history. */
  let player = $state<{ id: string; name: string }>();
  /** Where to come back after a match. */
  let scroll = 0;

  function open(id: number) {
    scroll = window.scrollY;
    match = id;
    window.scrollTo(0, 0);
  }
  function close() {
    match = undefined;
    requestAnimationFrame(() => window.scrollTo(0, scroll));
  }
  function show(next: (typeof tabs)[number]) {
    match = undefined;
    player = undefined;
    tab = next;
    window.scrollTo(0, 0);
  }
  function showPlayer(id: string, name: string) {
    show("history");
    player = { id, name };
  }
</script>

<div class="page">
  <nav>
    {#each tabs as name (name)}
      <button aria-current={tab === name ? "page" : undefined} onclick={() => show(name)}>{t(name)}</button>
    {/each}
    <button class="settings" onclick={() => void history.openSettings()}>{t("settings")}</button>
  </nav>

  <main>
    <NewPcs {history} />
    <Doubts {history} />
    {#if match !== undefined}
      <MatchPage {history} id={match} {close} {showPlayer} />
    {/if}
    <!-- Kept behind a match, so that the list and its filters are still there afterwards. -->
    <div hidden={match !== undefined}>
      {#if tab === "session"}
        <SessionPage {history} {open} />
      {:else if tab === "history"}
        <HistoryPage {history} {open} bind:player />
      {:else if tab === "statistics"}
        <StatisticsPage {history} />
      {:else}
        <PlayersPage {history} {showPlayer} />
      {/if}
    </div>
  </main>
</div>

<style>
  .page {
    display: flex;
    min-height: 100vh;
  }
  /* In sight while the page scrolls. */
  nav {
    position: sticky;
    top: 0;
    flex: none;
    align-self: flex-start;
    width: 190px;
    height: 100vh;
    padding: 8px 0;
    background: var(--surface);
    overflow-y: auto;
  }
  nav button {
    display: block;
    width: 100%;
    padding: 7px 16px;
    border: 0;
    background: none;
    font-weight: 600;
    text-align: left;
    cursor: pointer;
  }
  /* Leads out of here. */
  nav .settings {
    margin-top: 8px;
    font-weight: 400;
  }
  nav button:hover {
    background: var(--button-hover);
  }
  nav button[aria-current] {
    background: var(--chosen);
    color: var(--on-chosen);
  }
  nav button:focus-visible {
    outline-offset: -2px;
  }
  main {
    flex: 1;
    min-width: 0;
    max-width: 1200px;
    padding: 12px 24px 24px;
  }
  @media (max-width: 820px) {
    nav {
      width: 150px;
    }
    main {
      padding-inline: 16px;
    }
  }
  @media (max-width: 600px) {
    .page {
      display: block;
    }
    nav {
      z-index: 2;
      display: flex;
      width: auto;
      height: auto;
      padding: 0;
      overflow-x: auto;
    }
    nav .settings {
      margin-top: 0;
    }
    nav button {
      width: auto;
      white-space: nowrap;
    }
  }
</style>
