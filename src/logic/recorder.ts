/** Follows the game of one PC and turns what it says into matches of the history. */

import type { Clock, GameEvent, GameState, Match, PlayerRef } from "@bakingcore/sdk";
import type { Ending, MatchPlayer } from "../../contract/index.d.ts";
import { accountOf } from "../shared/account.ts";
import { LOCAL, type Recorded, type Store } from "./store.ts";

/** States and events come separately, so one can be a little late. */
const LATE = 3_000;
const SAVE_EVERY = 10_000;
/** Already in the numbers of each player, or the same for a whole team. */
const USUAL = new Set(["Goal", "Assist", "Save", "Shot", "Demolish", "Demolition", "Win", "MVP"]);

interface LivePlayer extends MatchPlayer {
  shortcut: number;
}

interface Live {
  id?: number;
  match: Recorded;
  players: LivePlayer[];
  clock: Clock;
  /** Shortcut of the player on the PC of the game, kept once known. */
  local: number | null;
  watching: boolean;
  /**
   * Only seen in a replay so far. It may be a file, which BakingCore takes a few
   * seconds to tell from the replay of a goal.
   */
  unsure: boolean;
  /** The match of the history that it goes on with, as it was before. */
  resumed: (Recorded & { id: number }) | null;
  /** The history shows it as a match under way. */
  shown: boolean;
  /** Kick-off took place. */
  played: boolean;
  /** Who won is known, or that nobody did. */
  over: boolean;
  dirty: boolean;
  savedAt: number;
  /** When the game stopped showing a match without saying why. */
  goneAt?: number;
}

export class Recorder {
  readonly #store: Store;
  readonly #changed: () => void;
  readonly #source: string;
  readonly #ended: (id: number, key: string) => void;
  #live: Live | undefined;
  /** The match that was just left, or removed by the user. */
  #closed: string | undefined;

  /** `changed` runs each time the history has something new to show, `ended` once a match is over. */
  constructor(
    store: Store,
    changed: () => void,
    source = LOCAL,
    ended: (id: number, key: string) => void = () => {},
  ) {
    this.#store = store;
    this.#changed = changed;
    this.#source = source;
    this.#ended = ended;
  }

  onState({ match }: GameState, now: number): void {
    const live = this.#live;
    if (!match) {
      if (live) live.goneAt ??= now;
      return;
    }
    if (match.key === this.#closed) return;
    // A replay file is not a match that takes place.
    if (match.savedReplay) return this.#drop();
    const current = this.#enter(match.key, now);
    current.goneAt = undefined;
    this.#read(current, match, now);
  }

  onEvent(event: GameEvent, now: number): void {
    const { matchKey } = event;
    if (event.type === "replayLoaded") return this.#drop();
    if (matchKey === null) return;
    if (event.type === "matchStarted" && this.#closed === matchKey) this.#closed = undefined;
    if (matchKey === this.#closed) return;
    if (event.type === "matchLeft") {
      if (this.#live?.match.key === matchKey) {
        const { reason } = event.data;
        this.#finish(reason === "connectionLost" ? this.#gone : "left", now);
      }
      this.#closed = matchKey;
      return;
    }
    if (event.inReplay && event.type !== "matchEnded") return;

    const live = this.#enter(matchKey, now);
    const { match } = live;
    switch (event.type) {
      case "roundStarted":
        live.played = true;
        break;
      case "clockChanged":
        // One second went by, except when overtime puts the clock back to zero.
        if (event.data.overtime === live.clock.overtime) match.seconds++;
        live.clock = event.data;
        match.overtime ||= event.data.overtime;
        live.played = true;
        live.dirty = true;
        break;
      case "goalScored": {
        const { scorer, assister, speed, location } = event.data;
        // The net of the orange team is on the positive side.
        const team = scorer?.team ?? (location.y > 0 ? 0 : 1);
        match.goals.push({
          clock: live.clock.seconds,
          overtime: live.clock.overtime,
          team,
          scorer: scorer?.name ?? null,
          assister: assister?.name ?? null,
          speed,
          mine: false,
        });
        this.#scorers.set(match.goals.at(-1) as object, scorer);
        live.played = true;
        live.dirty = true;
        this.#save(live, now);
        break;
      }
      case "statEarned": {
        const { stat, label, player } = event.data;
        const who = live.players.find(({ shortcut }) => shortcut === player?.shortcut);
        if (!who || USUAL.has(stat)) break;
        const action = who.actions.find((known) => known.stat === stat);
        if (action) action.count++;
        else who.actions.push({ stat, label, count: 1 });
        live.dirty = true;
        break;
      }
      case "matchEnded":
        this.#end(live, event.data.winner, now);
        break;
    }
  }

  /** To call every second or so. */
  tick(now: number): void {
    const live = this.#live;
    if (!live) return;
    if (live.goneAt !== undefined && now - live.goneAt >= LATE) {
      this.#finish("interrupted", now);
    } else if (live.dirty && (live.over || now - live.savedAt >= SAVE_EVERY)) {
      this.#save(live, now);
    }
  }

  /** The plugin stops. The match goes on if it starts again in time. */
  stop(now: number): void {
    if (this.#live) this.#finish("interrupted", now);
  }

  /** A match takes place. Free play is none. */
  get isBusy(): boolean {
    return this.#live !== undefined && !this.#live.over && worthKeeping(this.#live);
  }

  /** The user removed a match: it must not come back while it goes on. */
  forget(key: string): void {
    if (this.#live?.match.key === key) {
      this.#closed = key;
      this.#live = undefined;
    }
  }

  /** The user changed what to do with the matches of this PC, or an account. */
  configured(now: number): void {
    const live = this.#live;
    if (!live) return;
    if (this.#store.pc(this.#source).record) this.#save(live, now);
    else if (live.id !== undefined) this.#store.closeMatch(live.id);
  }

  /**
   * How a match ends when the game goes away. On this PC, it was closed or it crashed.
   * For another PC, only the link with it may be cut, while the match goes on there.
   */
  get #gone(): Ending {
    return this.#source === LOCAL ? "left" : "interrupted";
  }

  readonly #scorers = new WeakMap<object, PlayerRef | null>();

  #enter(key: string, now: number): Live {
    if (this.#live?.match.key === key) return this.#live;
    // Another match shows before the message about the end of this one, or without it.
    if (this.#live) this.#finish(this.#gone, now);
    this.#closed = undefined;
    this.#live = {
      match: {
        source: this.#source,
        key,
        origin: null,
        done: false,
        startedAt: now,
        endedAt: now,
        ending: "interrupted",
        arena: "",
        playlist: null,
        online: false,
        partial: false,
        overtime: false,
        seconds: 0,
        score: { blue: 0, orange: 0 },
        winner: null,
        players: [],
        goals: [],
      },
      players: [],
      clock: { seconds: 0, overtime: false },
      local: null,
      watching: false,
      unsure: false,
      resumed: null,
      shown: false,
      played: false,
      over: false,
      dirty: false,
      savedAt: now,
    };
    return this.#live;
  }

  #read(live: Live, state: Match, now: number): void {
    const { match } = live;
    const over = state.phase === "ended" || state.phase === "podium";
    const replay = state.phase === "goalReplay" || state.replayPosition !== null;
    if (match.origin === null) {
      live.unsure = replay;
      match.origin = state.startedAt;
      match.partial = state.joinedInProgress;
      this.#resume(live, state, over, now);
    }
    live.unsure &&= replay || state.phase === "waiting" || state.phase === "countdown";
    match.arena = state.arena || match.arena;
    match.playlist = state.playlist ?? match.playlist;
    match.online = state.guid !== null;
    match.overtime ||= state.clock.overtime;
    if (live.clock.seconds === 0) live.clock = state.clock;
    live.played ||= !["waiting", "countdown"].includes(state.phase);
    live.watching = state.perspective === "spectator";
    live.local = live.watching ? null : (state.localPlayer ?? live.local);

    for (const { number, score } of state.teams) {
      const side = number === 0 ? "blue" : number === 1 ? "orange" : undefined;
      if (side && match.score[side] !== score) {
        match.score[side] = score;
        live.dirty = true;
      }
    }
    this.#readPlayers(live, state, over);
    if (over && !live.over) this.#end(live, state.winner, now);
    else if (!live.shown && worthKeeping(live)) this.#save(live, now);
  }

  #readPlayers(live: Live, state: Match, over: boolean): void {
    const seen = new Set<LivePlayer>();
    for (const player of state.players) {
      const id = accountOf(player.id);
      let known = live.players.find(
        (other) => !seen.has(other) && other.id === id && other.name === player.name,
      );
      if (!known) {
        known = {
          shortcut: player.shortcut, id, name: player.name, team: player.team, me: false, left: false,
          score: 0, goals: 0, assists: 0, saves: 0, shots: 0, demos: 0, touches: 0, actions: [],
        };
        live.players.push(known);
        live.dirty = true;
      }
      seen.add(known);
      const { score, goals, assists, saves, shots, demos, touches } = player.stats;
      const next = { shortcut: player.shortcut, team: player.team, left: false, score, goals, assists, saves, shots, demos, touches };
      if (Object.entries(next).some(([name, value]) => known[name as keyof typeof next] !== value)) {
        Object.assign(known, next);
        live.dirty = true;
      }
    }
    // Leaving the final screen is not leaving the match.
    if (over || live.over || state.players.length === 0) return;
    for (const player of live.players) {
      if (!seen.has(player) && !player.left) {
        player.left = true;
        live.dirty = true;
      }
    }
  }

  /** Goes on with a match that was recorded before a cut. */
  #resume(live: Live, state: Match, over: boolean, now: number): void {
    const saved = this.#store.resumable(this.#source, state.key, state.startedAt, state.joinedInProgress, over, now);
    if (!saved) return;
    const { id, ...match } = saved;
    live.id = id;
    live.resumed = saved;
    live.match = {
      ...match,
      done: false,
      // It has no result any more, until it ends again.
      ending: "interrupted",
      winner: null,
      seconds: match.seconds + live.match.seconds,
      goals: [...match.goals, ...live.match.goals],
    };
    // Shortcuts may have changed. The first state gives them again.
    live.players = match.players.map((player) => ({ ...player, shortcut: -1 }));
    live.played = true;
    live.dirty = true;
    if (over && (match.ending === "finished" || match.ending === "cancelled")) {
      live.over = true;
      live.match.winner = match.winner;
      live.match.ending = match.ending;
    }
  }

  #end(live: Live, winner: number | null, now: number): void {
    if (!live.over) live.match.endedAt = now;
    live.over = true;
    live.match.winner = winner ?? live.match.winner;
    live.match.ending = live.match.winner === null ? "cancelled" : "finished";
    this.#save(live, now);
  }

  #finish(ending: Ending, now: number): void {
    const live = this.#live;
    this.#live = undefined;
    if (!live) return;
    if (!live.over) {
      live.match.ending = ending;
      live.match.endedAt = live.goneAt ?? now;
      live.over = true;
      live.dirty = true;
    }
    if (live.dirty) this.#save(live, now);
  }

  /** Forgets what is being followed, which is not a match. */
  #drop(): void {
    const live = this.#live;
    this.#live = undefined;
    if (live?.id === undefined) return;
    if (live.resumed) {
      if (!live.shown) return;
      this.#store.save(live.resumed, live.id);
    } else {
      this.#store.deleteMatch(live.id);
    }
    this.#changed();
  }

  #save(live: Live, now: number): void {
    if (live.unsure) return;
    if (live.id === undefined && !worthKeeping(live)) return;
    const { match } = live;
    // The match is still followed, in case the user wants it before its end.
    if (!this.#store.pc(this.#source).record) return;
    if (!this.#claim(live, now)) {
      live.dirty = false;
      return;
    }
    if (!live.over) match.endedAt = now;
    match.done = live.over;
    const me = this.#findMe(live);
    match.players = live.players.map(({ shortcut: _, ...player }) => player);
    for (const goal of match.goals) {
      const scorer = this.#scorers.get(goal);
      if (scorer !== undefined) goal.mine = scorer !== null && scorer.shortcut === me?.shortcut;
    }
    const begins = !live.shown;
    live.shown = true;
    live.id = this.#store.save(match, live.id);
    live.savedAt = now;
    live.dirty = false;
    if (match.done) {
      this.#ended(live.id, match.key);
    }
    // At its beginning, the playlist may be another one.
    if (match.done || begins) this.#changed();
  }

  /**
   * Two PCs can show the same match, which is recorded once: from the PC where the
   * user plays, or else from the first one that showed it.
   */
  #claim(live: Live, now: number): boolean {
    if (!live.match.online) return true;
    const other = this.#store.fromOtherPc(live.match.key, this.#source, now);
    if (!other || (live.id !== undefined && live.id !== other.id)) return true;
    const better = this.#store.pc(this.#source).mine && !this.#store.pc(other.source).mine;
    live.id = better ? other.id : undefined;
    return better;
  }

  #findMe(live: Live): LivePlayer | undefined {
    let me = this.#store.pc(this.#source).mine
      ? live.players.find(({ shortcut }) => shortcut === live.local)
      : undefined;
    // Someone else plays here with their own account.
    if (me?.id && this.#store.isRemoved(me.id)) me = undefined;
    if (me?.id) this.#store.addAccount(me.id);
    // The game did not say who plays here, but this account already did.
    if (!me && !live.watching) {
      me = live.players.find(({ id }) => id !== null && this.#store.isMine(id));
    }
    for (const player of live.players) player.me = player === me;
    return me;
  }
}

/** Free play and training have no opponents, and are not matches. */
function worthKeeping({ played, players }: Live): boolean {
  return played && [0, 1].every((side) => players.some(({ team }) => team === side));
}
