/** What the editor shows until there is a real session. */

import type { Current, MatchSummary, Numbers, Result, Tally } from "../../../contract/index.d.ts";

const numbers: Numbers = {
  matches: 9, wins: 6, losses: 3, score: 3870, goals: 11, assists: 7, saves: 16, shots: 27, demos: 8,
  touches: 290, mvps: 3, overtimes: 2, goalsFor: 24, goalsAgainst: 17, seconds: 3010, fastestGoal: 127,
};

const results: Result[] = ["win", "win", "win", "loss", "win", "loss", "win", "win", "loss"];

const recent = results.map(
  (result, index): MatchSummary => ({
    id: 9 - index, session: 1, pc: null, startedAt: 0, endedAt: 0, arena: "Stadium_P", playlist: 11, online: true,
    teamSize: 2, overtime: false, seconds: 300, ending: "finished", score: { blue: 3, orange: 2 },
    team: result === "win" ? 0 : 1, result, corrected: false, replay: null, complete: true, counted: true, me: null,
  }),
);

const tally: Tally = { numbers, streak: { result: "win", count: 3 }, recent };

export const example: Current = {
  session: { id: 1, startedAt: 0 },
  ...tally,
  playlist: 11,
  playlists: [{ playlist: 11, ...tally }],
};
