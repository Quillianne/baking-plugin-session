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

export interface Replays {
  find: [{ source: string; match: ForReplays["match"] }, { value: Found | null; problem: Obstacle | null }];
  answer: [{ key: string; name: string; yes: boolean }, null];
  open: [
    { source: string; name: string; evenPlaying: boolean },
    { opened: boolean; playing: boolean; problem: Obstacle | null },
  ];
  show: [{ source: string; name?: string; analysis?: Analysis }, null];
  propose: [{ source: string }, { problem: Obstacle | null }];
}
