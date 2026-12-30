<script lang="ts">
  import { BakingError, ErrorCode } from "@bakingcore/sdk";
  import type { ForReplays, Match } from "../../contract/index.d.ts";
  import { arenaName } from "../shared/names.ts";
  import Dialog from "./Dialog.svelte";
  import { day, time } from "./format.ts";
  import type { History } from "./history.svelte.ts";
  import { say, t } from "./language.ts";
  import Problem from "./Problem.svelte";
  import type { Found, Obstacle } from "../shared/replays.ts";

  interface Props {
    history: History;
    match: Match;
  }
  const { history, match }: Props = $props();

  /** The replay may be saved, or the other PC accept, while this is shown. */
  const LOOK_EVERY = 5_000;

  let known = $state.raw<ForReplays | null>(null);
  let found = $state.raw<Found | null>(null);
  let obstacle = $state<Obstacle | null>(null);
  let problem = $state<string>();
  /** The Replays plugin is not there, or is off. */
  let absent = $state(false);
  let asked = $state(false);
  let opened = $state(false);
  let leaving = $state(false);
  let looks = $state(0);

  const replay = $derived(found?.replays[0]);
  const pc = $derived(match.pc ?? t("thisPc"));

  $effect(() => {
    void history.revision;
    void looks;
    const { id } = match;
    let stopped = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    async function look() {
      try {
        const next = await history.call("forReplays", { id });
        if (stopped || !next) return;
        known = next;
        const answer = await history.replays("find", { source: next.source, match: next.match });
        if (stopped) return;
        found = answer.value;
        obstacle = answer.problem;
        absent = false;
      } catch (error) {
        if (stopped) return;
        absent = error instanceof BakingError && error.code === ErrorCode.Unavailable;
        if (!absent) problem = message(error);
      }
      if (!stopped && found?.status !== "found") timer = setTimeout(look, LOOK_EVERY);
    }
    void look();
    return () => {
      stopped = true;
      clearTimeout(timer);
    };
  });

  const message = (error: unknown) => (error instanceof Error ? error.message : String(error));

  async function attempt(action: (known: ForReplays) => Promise<unknown>) {
    if (!known) return;
    problem = undefined;
    try {
      await action(known);
    } catch (error) {
      problem = message(error);
    }
  }

  const answer = (name: string, yes: boolean) =>
    attempt(async () => {
      // The replay may have waited for this answer to become a match of its own.
      await history.call("settleDoubt", { match: match.id, name, yes });
      looks++;
    });
  const open = (name: string, evenPlaying: boolean) =>
    attempt(async ({ source }) => {
      const result = await history.replays("open", { source, name, evenPlaying });
      opened = result.opened;
      leaving = result.playing;
      if (result.problem) obstacle = result.problem;
    });
  const show = (name: string) => attempt(({ source }) => history.replays("show", { source, name }));
  const showSeen = () =>
    attempt(async ({ source, analysis }) => {
      if (analysis) await history.replays("show", { source, analysis });
    });
  const propose = () =>
    attempt(async ({ source }) => {
      const result = await history.replays("propose", { source });
      asked = result.problem === null;
      if (result.problem) obstacle = result.problem;
    });
</script>

{#if absent}
  <section class="card" aria-label={t("replay")}>
    <p class="soft">{t("replayAbsent")}</p>
  </section>
{:else if known && (found || obstacle || problem)}
  <section class="card" aria-label={t("replay")}>
    <div class="text">
      <h2>{t("replay")}</h2>
      {#if obstacle}
        <p class="soft">{asked && obstacle !== "offline" ? t("replayAsked", { name: pc }) : t(`replay_${obstacle}`, { name: pc })}</p>
      {:else if replay && found?.status !== "none"}
        {#if found?.status === "unsure"}<p>{t("replayUnsure")}</p>{/if}
        <p class="soft">
          {replay.title ?? replay.name}
          {#if replay.map}· {arenaName(replay.map, say)}{/if}
          {#if replay.score}· {replay.score.join(" – ")}{/if}
          · {t("replaySaved", { when: `${day(replay.savedAt)}, ${time(replay.savedAt)}` })}
        </p>
        {#if opened}<p class="soft" role="status">{t("replayOpened", { name: pc })}</p>{/if}
      {:else if found}
        <p class="soft">{t("replayNone")}</p>
      {/if}
      <Problem message={problem} />
    </div>
    <div class="buttons">
      {#if !obstacle && replay && found?.status === "unsure"}
        <button class="plain" onclick={() => void answer(replay.name, false)}>{t("no")}</button>
        <button class="plain main" onclick={() => void answer(replay.name, true)}>{t("yes")}</button>
      {:else if !obstacle && replay && found?.status === "found"}
        <button class="plain" onclick={() => void open(replay.name, false)}>{t("replayOpen")}</button>
        <button class="plain main" onclick={() => void show(replay.name)}>{t("replayShow")}</button>
      {:else}
        {#if (obstacle === "missing" || obstacle === "refused") && !asked}
          <button class="plain" onclick={() => void propose()}>{t("replayPropose")}</button>
        {/if}
        {#if known.analysis}
          <button class="plain main" onclick={() => void showSeen()}>{t("replayShow")}</button>
        {/if}
      {/if}
    </div>
  </section>
{/if}

{#if leaving && replay}
  <Dialog
    title={t("replayLeave")}
    help={t("replayLeaveHelp")}
    action={t("replayOpen")}
    danger
    confirm={() => void open(replay.name, true)}
    close={() => (leaving = false)}
  />
{/if}

<style>
  section {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 8px 16px;
  }
  .text {
    flex: 1 1 320px;
    display: grid;
    gap: 2px;
  }
  .buttons {
    display: flex;
    gap: 6px;
  }
</style>
