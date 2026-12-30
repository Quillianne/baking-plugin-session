<script lang="ts">
  import type { History } from "./history.svelte.ts";
  import Doubts from "./Doubts.svelte";
  import HistoryPage from "./HistoryPage.svelte";
  import { t } from "./language.ts";
  import NewPcs from "./NewPcs.svelte";
  import MatchPage from "./MatchPage.svelte";
  import PlayersPage from "./PlayersPage.svelte";
  import SessionPage from "./SessionPage.svelte";
  import SettingsPage from "./SettingsPage.svelte";
  import StatisticsPage from "./StatisticsPage.svelte";

  const { history }: { history: History } = $props();

  const tabs = ["session", "history", "statistics", "players", "settings"] as const;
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

<nav>
  {#each tabs as name (name)}
    <button aria-current={tab === name ? "page" : undefined} onclick={() => show(name)}>{t(name)}</button>
  {/each}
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
    {:else if tab === "players"}
      <PlayersPage {history} {showPlayer} />
    {:else}
      <SettingsPage {history} />
    {/if}
  </div>
</main>

<style>
  nav {
    position: sticky;
    top: 0;
    z-index: 2;
    display: flex;
    gap: 4px;
    padding: 0 max(24px, (100% - 960px) / 2);
    border-bottom: 1px solid var(--line);
    background: var(--ground);
    overflow-x: auto;
  }
  nav button {
    padding: 14px 12px 12px;
    border: 0;
    border-bottom: 2px solid transparent;
    background: none;
    color: var(--soft);
    font-weight: 500;
    white-space: nowrap;
    cursor: pointer;
  }
  nav button:first-child {
    margin-left: -12px;
  }
  nav button:hover,
  nav button[aria-current] {
    color: var(--text);
  }
  nav button[aria-current] {
    border-color: var(--accent);
  }
  nav button:focus-visible {
    outline-offset: -4px;
  }
  main {
    max-width: 1008px;
    margin: 0 auto;
    padding: 24px;
  }
</style>
