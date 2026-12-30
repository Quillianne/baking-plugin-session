/** The values of the `baking.session` contract. Times are in milliseconds since 1970. */

export type Result = "win" | "loss";

/** How a match ended on this PC. */
export type Ending =
  /** One team won. */
  | "finished"
  /** The game stopped it, with no winner. */
  | "cancelled"
  /** The player left before the end. */
  | "left"
  /** BakingCore or the game stopped before the end. */
  | "interrupted";

export interface PlayerNumbers {
  score: number;
  goals: number;
  assists: number;
  saves: number;
  shots: number;
  demos: number;
  touches: number;
}

/** Totals over several matches. The first ones are those of the player. */
export interface Numbers extends PlayerNumbers {
  matches: number;
  /** Matches without a winner count in neither. */
  wins: number;
  losses: number;
  /** Matches where the player was the best of the winning team. */
  mvps: number;
  overtimes: number;
  /** Goals of the player's team, and of the opponents. */
  goalsFor: number;
  goalsAgainst: number;
  /** Time played, in seconds. */
  seconds: number;
  /** In km/h. `null` without a goal of the player. */
  fastestGoal: number | null;
}

/** The last results, when they are all the same. */
export interface Streak {
  result: Result;
  count: number;
}

export interface MatchSummary {
  id: number;
  session: number;
  /** Name of the other PC that showed it. `null` for this PC. */
  pc: string | null;
  startedAt: number;
  endedAt: number;
  arena: string;
  /** As numbered by the game. */
  playlist: number | null;
  online: boolean;
  /** Players in the largest team. */
  teamSize: number;
  overtime: boolean;
  seconds: number;
  ending: Ending;
  score: { blue: number; orange: number };
  /** Team of the player: 0 for blue, 1 for orange, `null` for a spectator. */
  team: number | null;
  /** `null` without a winner, or for a spectator. */
  result: Result | null;
  /** The user chose the result. */
  corrected: boolean;
  /** Counts in the numbers: watched matches never do. */
  counted: boolean;
  /** What the player did. `null` for a spectator. */
  me: (PlayerNumbers & { mvp: boolean }) | null;
}

export interface Match extends MatchSummary {
  /** Recorded from the middle: earlier goals are unknown. */
  partial: boolean;
  /** Team that won: 0 for blue, 1 for orange. */
  winner: number | null;
  players: MatchPlayer[];
  goals: MatchGoal[];
}

export interface MatchPlayer extends PlayerNumbers {
  /** To find this player again with `player`. `null` for a bot. */
  id: string | null;
  name: string;
  team: number | null;
  me: boolean;
  /** Left before the end. */
  left: boolean;
  /** Other actions, such as an epic save, as named by the game. */
  actions: { stat: string; label: string; count: number }[];
}

export interface MatchGoal {
  /** Time shown by the game's clock, which goes up in overtime. */
  clock: number;
  overtime: boolean;
  team: number | null;
  scorer: string | null;
  assister: string | null;
  /** In km/h. */
  speed: number;
  /** Scored by the player. */
  mine: boolean;
}

/** Some matches of a session. */
export interface Tally {
  numbers: Numbers;
  streak: Streak | null;
  /** The last matches that count, up to 20, the most recent first. */
  recent: MatchSummary[];
}

/** Published as `current`. The totals are over all the playlists. */
export interface Current extends Tally {
  /** `null` until the first match of a new session. */
  session: { id: number; startedAt: number } | null;
  /**
   * The playlist of the match under way, or else of the last one, even before this
   * session. Only matches that count. `null` without one, or if the game did not tell.
   */
  playlist: number | null;
  /** The same session, playlist by playlist, the most played first. */
  playlists: (Tally & { playlist: number | null })[];
}

export interface Session {
  id: number;
  startedAt: number;
  endedAt: number;
  numbers: Numbers;
}

/** Which matches to take. Everything is optional. */
export interface Filter {
  /** Started at this time or later. */
  from?: number;
  /** Started before this time. */
  to?: number;
  session?: number;
  playlist?: number | null;
  arena?: string;
  teamSize?: number;
  result?: Result;
  /** Identifier of someone who was in the match. */
  player?: string;
}

/** Published as `settings`. */
export interface Settings {
  /** Hours without a match after which a new session begins. */
  pauseHours: number;
  /** Count matches that are not online, such as those against bots. */
  countOffline: boolean;
}

/** Published as `pcs`: this PC, then those that it follows. */
export interface Pc {
  /** As given by BakingCore: `local` for this PC. */
  source: string;
  /** Empty for this PC. */
  name: string;
  /** Its matches go to the history. */
  record: boolean;
  /** The user is the one who plays there. */
  mine: boolean;
  /** The user made these choices. Until then, nothing is recorded. */
  chosen: boolean;
}

/** An account whose matches are those of the user. */
export interface OwnAccount {
  id: string;
  /** The last one known. */
  name: string;
  matches: number;
}

/** Someone met in a match. */
export interface Met {
  id: string;
  /** The last one known. */
  name: string;
  lastSeenAt: number;
  /** In the player's team. */
  together: { matches: number; wins: number; losses: number };
  /** In the other team. Wins are still those of the player. */
  against: { matches: number; wins: number; losses: number };
}

export type GroupBy = "playlist" | "arena" | "teamSize" | "day";

export interface Group {
  /** The playlist, arena or size, or the day such as `2026-12-28`. */
  key: string | number | null;
  numbers: Numbers;
}

/** Published as `keys`, by name: how a key looks on a Stream Deck. */
export interface KeyLook {
  title: string | { en: string; fr: string };
  subtitle?: string | { en: string; fr: string };
  /** Such as `#1873ff`. */
  color?: string;
}

/** What the Replays plugin saw of a match: its contract describes the rest. */
export interface Analysis {
  touches: [x: number, y: number, team: number | null][];
  [name: string]: unknown;
}

/** What the functions of `baking.replays@1` take. */
export interface ForReplays {
  /** The PC whose game showed the match, where its replay would be. */
  source: string;
  /** For `find`. */
  match: {
    key: string;
    guid: string | null;
    startedAt: number;
    endedAt: number;
    score: { blue: number; orange: number };
    finished: boolean;
    players: { id: string | null; name: string; team: number | null }[];
  };
  /** For `show`, when there is no replay. Null for a match that was not seen. */
  analysis: Analysis | null;
}

/** What each function of `baking.session@1` receives and gives. */
export interface Functions {
  numbers: [Filter | null, { numbers: Numbers; streak: Streak | null }];
  matches: [
    (Filter & { limit?: number; before?: number }) | null,
    { matches: MatchSummary[]; more: boolean },
  ];
  match: [{ id: number }, Match | null];
  forReplays: [{ id: number }, ForReplays | null];
  sessions: [{ limit?: number; before?: number } | null, { sessions: Session[]; more: boolean }];
  groups: [{ by: GroupBy; filter?: Filter }, Group[]];
  players: [
    { search?: string; limit?: number; offset?: number } | null,
    { players: Met[]; more: boolean },
  ];
  player: [{ id: string }, Met | null];
  startSession: [null, null];
  pressKey: [{ key: string }, null];
  setResult: [{ id: number; result: Result | null }, null];
  deleteMatch: [{ id: number }, null];
  configure: [Partial<Settings>, null];
  configurePc: [{ source: string; record?: boolean; mine?: boolean }, null];
  accounts: [null, OwnAccount[]];
  removeAccount: [{ id: string }, null];
}
