/** What is used here of the contract `baking.replays@1`. */

import type { Analysis, ForReplays } from "../../contract/index.d.ts";

/** Why the replays of another PC cannot be reached. */
export type Obstacle = "offline" | "missing" | "refused" | "commands";

export interface Found {
  /** `unsure` when only the user can tell. */
  status: "found" | "unsure" | "none";
  /** The best first. */
  replays: {
    name: string;
    title: string | null;
    savedAt: number;
    map: string | null;
    score: [number, number] | null;
  }[];
}

/** A match of the user, in a replay of this PC. */
export interface PlayedSummary {
  /** Of the replay. */
  name: string;
  /** Without anything but capitals and digits. */
  guid: string | null;
  startedAt: number;
  endedAt: number;
}

/** `null` is for what the replay does not tell. */
export interface PlayedMatch extends PlayedSummary {
  map: string | null;
  playlist: number | null;
  type: string | null;
  score: [number, number];
  winner: number | null;
  overtime: boolean | null;
  seconds: number;
  players: {
    id: string | null;
    name: string;
    team: number | null;
    isMe: boolean;
    left: boolean;
    score: number;
    goals: number;
    assists: number;
    saves: number;
    shots: number;
    demolitions: number | null;
    touches: number | null;
    epicSaves: number | null;
  }[];
  goals: {
    clock: number | null;
    overtime: boolean;
    team: number | null;
    scorer: string | null;
    assister: string | null;
    speed: number | null;
  }[];
  complete: boolean;
}

export interface Replays {
  find: [{ source: string; match: ForReplays["match"] }, { value: Found | null; problem: Obstacle | null }];
  answer: [{ key: string; name: string; yes: boolean }, null];
  open: [
    { source: string; name: string; evenPlaying: boolean },
    { opened: boolean; playing: boolean; problem: Obstacle | null },
  ];
  show: [{ source: string; name?: string; analysis?: Analysis }, null];
  propose: [{ source: string }, { problem: Obstacle | null }];
  played: [null, { knowsMe: boolean; matches: PlayedSummary[] }];
  playedMatch: [{ name: string }, PlayedMatch | null];
}
