/**
 * Adds the matches that are only known from a replay, such as those of a console. The
 * Replays plugin gives the matches of the user, and this decides which ones are missing.
 */

import { BakingError, ErrorCode } from "@bakingcore/sdk";
import type { Doubt } from "../../contract/index.d.ts";
import { accountOf, ofGame } from "../shared/account.ts";
import type { PlayedMatch, PlayedSummary, Replays } from "../shared/replays.ts";
import { LOCAL, NO_IDENTIFIER, plain, type Recorded, type Store } from "./store.ts";

/** Told again and again while many are added, but not for each. */
const CHANGED_EVERY = 2_000;
/** What the header of a replay calls a match that has the servers of the game. */
const ONLINE = ["Online", "Private", "Tournament"];

export interface Tools {
  store: Store;
  ask<N extends keyof Replays>(name: N, input: Replays[N][0]): Promise<Replays[N][1]>;
  /** A match takes place: reading files can wait. */
  isBusy: () => boolean;
  changed: () => void;
  warn: (message: string) => void;
  now?: () => number;
}

export class Importer {
  /** Replays that may be those of matches of the history. */
  doubts: Doubt[] = [];
  /** It stopped for a match, and has to be called again. */
  isWaiting = false;
  readonly #tools: Tools;
  /** Those that could not be read whole. The next version of Replays may do it. */
  readonly #tried = new Set<string>();
  #running: Promise<void> | null = null;
  #again = false;

  constructor(tools: Tools) {
    this.#tools = tools;
  }

  /** Looks for what is missing, once at a time. */
  look(): Promise<void> {
    if (this.#running) this.#again = true;
    this.#running ??= this.#lookAll().finally(() => (this.#running = null));
    return this.#running;
  }

  /** The user says whether a replay is the one of this match. */
  async settle({ match, name, yes }: { match: number; name: string; yes: boolean }): Promise<null> {
    const known = this.#tools.store.forReplays(match);
    if (!known) throw new Error(`there is no match ${match}`);
    await this.#tools.ask("answer", { key: known.match.key, name, yes });
    void this.look();
    return null;
  }

  async #lookAll(): Promise<void> {
    do {
      this.#again = false;
      try {
        await this.#look();
      } catch (error) {
        // Without this plugin, or with an older one, there is nothing to add.
        const { code } = error as BakingError;
        if (error instanceof BakingError && (code === ErrorCode.Unavailable || code === ErrorCode.UnknownItem)) return;
        this.#tools.warn(`the replays could not be looked at: ${(error as Error).message}`);
        return;
      }
    } while (this.#again);
  }

  async #look(): Promise<void> {
    const { store, ask, isBusy, changed, now = Date.now } = this.#tools;
    this.isWaiting = false;
    if (!store.settings.addReplays) return this.#doubt([]);
    if (isBusy()) {
      this.isWaiting = true;
      return;
    }
    const { matches } = await ask("played", null);
    const settled = store.settledKeys();
    const doubts: Doubt[] = [];
    let toldAt = now();
    let added = false;
    // The oldest first, so that each finds the session of the one before.
    for (const played of matches.toReversed()) {
      const key = played.guid ?? `${NO_IDENTIFIER}${played.startedAt}`;
      if (settled.has(plain(key)) || this.#tried.has(key)) continue;
      if (played.guid === null && store.isRemovedAt(played)) continue;
      if (isBusy() || !store.settings.addReplays) {
        this.isWaiting = isBusy();
        break;
      }
      const same = await this.#followed(played);
      if (same === "yes") {
        store.settle(key, played);
        continue;
      }
      if (same !== "no") {
        doubts.push({ name: played.name, startedAt: played.startedAt, match: same });
        continue;
      }
      const match = await ask("playedMatch", { name: played.name });
      const recorded = match && this.#recorded(key, match);
      // The replay may be gone since, or the account no longer the one of the user.
      if (!match || !recorded) continue;
      if (!match.complete) this.#tried.add(key);
      store.addFromReplay(recorded, { replay: match.name, complete: match.complete, now: now() });
      added = true;
      if (now() - toldAt >= CHANGED_EVERY) {
        toldAt = now();
        added = false;
        changed();
      }
    }
    // One that is left for later is still in doubt.
    if (!this.isWaiting) this.#doubt(doubts);
    if (added) changed();
  }

  #doubt(doubts: Doubt[]): void {
    if (JSON.stringify(doubts) === JSON.stringify(this.doubts)) return;
    this.doubts = doubts;
    this.#tools.changed();
  }

  /** Whether a match of the history is the one of this replay, or which one may be. */
  async #followed(played: PlayedSummary): Promise<"yes" | "no" | number> {
    const { store, ask } = this.#tools;
    let doubt: number | null = null;
    for (const id of store.followedAround(played)) {
      const known = store.forReplays(id);
      if (!known) continue;
      // Even for the match of another PC, since the replay is here.
      const { value } = await ask("find", { source: LOCAL, match: known.match });
      if (!value?.replays.some(({ name }) => name === played.name)) continue;
      if (value.status === "found") return "yes";
      if (value.status === "unsure") doubt ??= id;
    }
    return doubt ?? "no";
  }

  #recorded(key: string, match: PlayedMatch): Recorded | null {
    const { store } = this.#tools;
    const players = match.players.map((player) => {
      const id = player.id === null ? null : accountOf(ofGame(player.id));
      return { ...player, id: id && (store.ownAccount(id) ?? id) };
    });
    const me = players.find(({ id, isMe }) => id !== null && (store.isMine(id) || (isMe && !store.isRemoved(id))));
    if (!me?.id) return null;
    store.addAccount(me.id);
    const [blue, orange] = match.score;
    return {
      source: LOCAL,
      key,
      origin: null,
      done: true,
      startedAt: match.startedAt,
      endedAt: match.endedAt,
      ending: match.winner === null ? "interrupted" : "finished",
      arena: match.map ?? "",
      playlist: match.playlist,
      online: match.guid !== null || ONLINE.includes(match.type ?? ""),
      partial: false,
      overtime: match.overtime ?? false,
      seconds: match.seconds,
      score: { blue, orange },
      winner: match.winner,
      players: players.map((player) => ({
        id: player.id,
        name: player.name,
        team: player.team,
        me: player === me,
        left: player.left,
        score: player.score,
        goals: player.goals,
        assists: player.assists,
        saves: player.saves,
        shots: player.shots,
        demos: player.demolitions ?? 0,
        touches: player.touches ?? 0,
        actions: player.epicSaves ? [{ stat: "EpicSave", label: "Epic Save", count: player.epicSaves }] : [],
      })),
      goals: match.goals.map((goal) => ({
        ...goal,
        clock: goal.clock ?? 0,
        speed: goal.speed ?? 0,
        mine: goal.scorer === me.name && goal.team === me.team,
      })),
    };
  }
}
