/** A game made up for the tests, with the messages that BakingCore sends. */

import type { EventKind, GameState, Match, Player, PlayerRef } from "@bakingcore/sdk";
import { Recorder } from "../src/logic/recorder.ts";
import { Store } from "../src/logic/store.ts";

export const START = Date.UTC(2026, 11, 28, 18);
export const MINUTE = 60_000;

const NOBODY = { score: 0, goals: 0, shots: 0, assists: 0, saves: 0, touches: 0, carTouches: 0, demos: 0 };

export function player(shortcut: number, name: string, team: number, id = `Steam|${shortcut}00|0`): Player {
  return { shortcut, name, team, id, stats: { ...NOBODY }, loadout: [], car: { missing: "hidden" } };
}

const ref = ({ shortcut, name, team }: Player): PlayerRef => ({ shortcut, name, team });

export class Game {
  now = START;
  changes = 0;
  store: Store;
  recorder: Recorder;
  match!: Match;

  /** `beside` gives the game of another PC, for the same history. */
  constructor(path = ":memory:", readonly source = "local", beside?: Game) {
    this.store = beside?.store ?? new Store(path);
    this.now = beside?.now ?? START;
    this.recorder = new Recorder(this.store, () => this.changes++, source);
  }

  wait(ms: number): this {
    this.now += ms;
    return this;
  }

  /** What the plugin does when it starts again. */
  restart(): void {
    this.recorder.stop(this.now);
    this.recorder = new Recorder(this.store, () => this.changes++, this.source);
  }

  open(key: string, changes: Partial<Match> = {}): this {
    this.match = {
      key, guid: key, startedAt: this.now, joinedInProgress: false, phase: "waiting", paused: false,
      perspective: "player", localPlayer: 1, arena: "Stadium_P", playlist: 11,
      clock: { seconds: 300, overtime: false },
      teams: [0, 1].map((number) => ({ number, name: "", score: 0, primaryColor: "", secondaryColor: "" })),
      players: [player(1, "Me", 0), player(2, "Mate", 0), player(5, "Foe", 1), player(6, "Rival", 1)],
      ball: { speed: 0, team: null }, target: null, winner: null, savedReplay: null, replayPosition: null,
      ...changes,
    };
    return this.event({ type: "matchStarted" }).state();
  }

  state(state: GameState = { connection: "connected", match: this.match }): this {
    this.recorder.onState(structuredClone(state), this.now);
    return this;
  }

  event(kind: EventKind, inReplay = false): this {
    this.recorder.onEvent({ at: this.now, matchKey: this.match.key, inReplay, ...kind }, this.now);
    return this;
  }

  kickOff(): this {
    this.match.phase = "playing";
    return this.event({ type: "roundStarted" }).state();
  }

  play(seconds: number): this {
    for (let second = 0; second < seconds; second++) {
      const { clock } = this.match;
      this.match.clock = { ...clock, seconds: clock.seconds + (clock.overtime ? 1 : -1) };
      this.wait(1000).event({ type: "clockChanged", data: this.match.clock });
      this.recorder.tick(this.now);
    }
    return this.state();
  }

  goal(shortcut: number, speed = 100): this {
    const scorer = this.match.players.find((p) => p.shortcut === shortcut) as Player;
    scorer.stats.goals++;
    scorer.stats.score += 100;
    const team = this.match.teams[scorer.team ?? 0];
    if (team) team.score++;
    return this.event({
      type: "goalScored",
      data: { scorer: ref(scorer), assister: null, lastTouch: null, speed, roundSeconds: 1, location: { x: 0, y: 0, z: 0 } },
    }).state();
  }

  end(winner: number | null): this {
    this.match.phase = "ended";
    this.match.winner = winner;
    return this.event({ type: "matchEnded", data: { winner } }).state();
  }

  leave(reason: "left" | "replaced" | "connectionLost" = "left"): this {
    return this.event({ type: "matchLeft", data: { reason } }).state({ connection: "connected", match: null });
  }

  /** A whole match of five minutes. */
  full(key: string, winner: 0 | 1, changes: Partial<Match> = {}): this {
    this.open(key, changes).kickOff().goal(winner === 0 ? 1 : 5).play(5 * 60).end(winner);
    return this.wait(5000).leave();
  }

  get last() {
    const id = this.store.matches({}, 1).matches[0]?.id;
    return id === undefined ? null : this.store.match(id);
  }
}
