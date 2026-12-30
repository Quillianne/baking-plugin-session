/** The history, in a SQLite file. */

import { DatabaseSync, type SQLInputValue } from "node:sqlite";
import type {
  Analysis,
  Current,
  Ending,
  Filter,
  ForReplays,
  Group,
  GroupBy,
  Match,
  MatchGoal,
  MatchPlayer,
  MatchSummary,
  Met,
  Numbers,
  OwnAccount,
  Pc,
  PlayerNumbers,
  Result,
  Session,
  Settings,
  Streak,
  Tally,
} from "../../contract/index.d.ts";
import { ofGame } from "../shared/account.ts";
import type { KeptAccounts } from "../shared/contract.ts";

const HOUR = 3_600_000;
const RECENT = 20;
/** A match that stopped can be taken up again for this long. */
const RESUMABLE = HOUR;

/** Begins the key of a match whose replay has no identifier. */
export const NO_IDENTIFIER = "replay ";

/** The source of the game of this PC. */
export const LOCAL = "local";

export const DEFAULTS: Settings = { pauseHours: 4, countOffline: false, addReplays: true };

/** Each entry brings the file to the next version. Never change one: add another. */
const MIGRATIONS = [
  `CREATE TABLE settings (key TEXT PRIMARY KEY, value TEXT NOT NULL) STRICT;
   CREATE TABLE accounts (id TEXT PRIMARY KEY) STRICT;
   CREATE TABLE sessions (
     id INTEGER PRIMARY KEY AUTOINCREMENT,
     started_at INTEGER NOT NULL,
     closed INTEGER NOT NULL DEFAULT 0
   ) STRICT;
   CREATE TABLE matches (
     id INTEGER PRIMARY KEY AUTOINCREMENT,
     session INTEGER NOT NULL REFERENCES sessions (id),
     key TEXT NOT NULL,
     origin INTEGER,
     done INTEGER NOT NULL,
     started_at INTEGER NOT NULL,
     ended_at INTEGER NOT NULL,
     ending TEXT NOT NULL,
     arena TEXT NOT NULL,
     playlist INTEGER,
     online INTEGER NOT NULL,
     partial INTEGER NOT NULL,
     team_size INTEGER NOT NULL,
     overtime INTEGER NOT NULL,
     seconds INTEGER NOT NULL,
     blue INTEGER NOT NULL,
     orange INTEGER NOT NULL,
     winner INTEGER,
     team INTEGER,
     result TEXT,
     corrected INTEGER NOT NULL DEFAULT 0,
     mvp INTEGER NOT NULL,
     fastest_goal REAL,
     goals TEXT NOT NULL
   ) STRICT;
   CREATE INDEX matches_by_session ON matches (session);
   CREATE INDEX matches_by_start ON matches (started_at);
   CREATE INDEX matches_by_key ON matches (key);
   CREATE TABLE players (
     match INTEGER NOT NULL REFERENCES matches (id) ON DELETE CASCADE,
     position INTEGER NOT NULL,
     account TEXT,
     name TEXT NOT NULL,
     team INTEGER,
     me INTEGER NOT NULL,
     gone INTEGER NOT NULL,
     score INTEGER NOT NULL,
     goals INTEGER NOT NULL,
     assists INTEGER NOT NULL,
     saves INTEGER NOT NULL,
     shots INTEGER NOT NULL,
     demos INTEGER NOT NULL,
     touches INTEGER NOT NULL,
     actions TEXT NOT NULL,
     PRIMARY KEY (match, position)
   ) STRICT, WITHOUT ROWID;
   CREATE INDEX players_by_account ON players (account, match);`,
  `ALTER TABLE matches ADD COLUMN source TEXT;
   CREATE TABLE pcs (
     source TEXT PRIMARY KEY,
     name TEXT NOT NULL,
     record INTEGER NOT NULL DEFAULT 0,
     mine INTEGER NOT NULL DEFAULT 0,
     chosen INTEGER NOT NULL DEFAULT 0
   ) STRICT;
   INSERT INTO pcs VALUES ('local', '', 1, 1, 1);`,
  // Apart from the matches, since it is long and seldom read.
  `CREATE TABLE analyses (
     match INTEGER PRIMARY KEY REFERENCES matches (id) ON DELETE CASCADE,
     data TEXT NOT NULL
   ) STRICT;`,
  // Matches that come from a replay, and the replays that must not become one.
  `ALTER TABLE matches ADD COLUMN replay TEXT;
   ALTER TABLE matches ADD COLUMN complete INTEGER NOT NULL DEFAULT 1;
   ALTER TABLE sessions ADD COLUMN added INTEGER NOT NULL DEFAULT 0;
   CREATE TABLE settled (key TEXT PRIMARY KEY, started_at INTEGER NOT NULL, ended_at INTEGER NOT NULL) STRICT;`,
  // A match left before its end is a loss, unless the player came back: that made another one.
  `UPDATE matches SET result = 'loss'
   WHERE ending = 'left' AND done = 1 AND corrected = 0 AND team IS NOT NULL
     AND NOT EXISTS (SELECT 1 FROM matches later WHERE later.key = matches.key AND later.online = 1 AND later.id > matches.id);`,
];

/** A match as it is recorded. The store adds the rest. */
export interface Recorded {
  /** The PC whose game showed it. */
  source: string;
  /** Given by the game, or made up for a local match. */
  key: string;
  /** Start of the match according to BakingCore, to know it again. */
  origin: number | null;
  done: boolean;
  startedAt: number;
  endedAt: number;
  ending: Ending;
  arena: string;
  playlist: number | null;
  online: boolean;
  partial: boolean;
  overtime: boolean;
  seconds: number;
  score: { blue: number; orange: number };
  winner: number | null;
  players: MatchPlayer[];
  goals: MatchGoal[];
}

/** Where a match comes from, when it was not followed. */
export interface FromReplay {
  replay: string;
  /** The whole replay could be read. */
  complete: boolean;
  /** The time, which tells the session under way. */
  now: number;
}

type Row = Record<string, SQLInputValue>;
type Params = Record<string, SQLInputValue>;

const COLUMNS = ["score", "goals", "assists", "saves", "shots", "demos", "touches"] as const;
/** The key of a match, however the game writes it. */
export const plain = (key: string) => key.replace(/[^0-9a-z]/gi, "").toUpperCase();
/** The matches added from replays come after others that are more recent. */
const LAST_FIRST = "m.started_at DESC, m.id DESC";
const flag = (value: boolean) => (value ? 1 : 0);

const TOTALS = `
  count(*) AS matches,
  coalesce(sum(m.result = 'win'), 0) AS wins,
  coalesce(sum(m.result = 'loss'), 0) AS losses,
  ${COLUMNS.map((name) => `coalesce(sum(p.${name}), 0) AS ${name}`).join(", ")},
  coalesce(sum(m.mvp), 0) AS mvps,
  coalesce(sum(m.overtime), 0) AS overtimes,
  coalesce(sum(CASE m.team WHEN 0 THEN m.blue ELSE m.orange END), 0) AS goalsFor,
  coalesce(sum(CASE m.team WHEN 0 THEN m.orange ELSE m.blue END), 0) AS goalsAgainst,
  coalesce(sum(m.seconds), 0) AS seconds,
  max(m.fastest_goal) AS fastestGoal`;
const MINE = "FROM matches m LEFT JOIN players p ON p.match = m.id AND p.me = 1";

const GROUPS: Record<GroupBy, string> = {
  playlist: "m.playlist",
  arena: "m.arena",
  teamSize: "m.team_size",
  day: "date(m.started_at / 1000, 'unixepoch', 'localtime')",
};

export class Store {
  readonly #db: DatabaseSync;
  #settings: Settings;
  readonly #accounts: Set<string>;
  /** Those that the user removed in BakingCore, lowercase. */
  #removed = new Set<string>();
  readonly #pcs: Map<string, Pc>;

  constructor(path: string) {
    this.#db = new DatabaseSync(path);
    this.#db.exec("PRAGMA journal_mode = WAL; PRAGMA synchronous = NORMAL; PRAGMA foreign_keys = ON;");
    this.#migrate();
    const saved = this.#all("SELECT key, value FROM settings").map(({ key, value }) => [
      key,
      JSON.parse(String(value)),
    ]);
    this.#settings = { ...DEFAULTS, ...Object.fromEntries(saved) };
    this.#accounts = new Set(this.#all("SELECT id FROM accounts").map(({ id }) => String(id)));
    this.#pcs = new Map(
      this.#all("SELECT * FROM pcs").map((row) => [
        String(row.source),
        {
          source: String(row.source), name: String(row.name),
          record: row.record === 1, mine: row.mine === 1, chosen: row.chosen === 1,
        },
      ]),
    );
  }

  close(): void {
    this.#db.close();
  }

  // Settings

  get settings(): Settings {
    return this.#settings;
  }

  configure(changes: Partial<Settings>): void {
    this.#settings = { ...this.#settings, ...changes };
    for (const [key, value] of Object.entries(changes)) {
      this.#run("INSERT OR REPLACE INTO settings (key, value) VALUES (:key, :value)", {
        key,
        value: JSON.stringify(value),
      });
    }
  }

  /** What to do with the matches of a PC. Nothing until the user says so. */
  pc(source: string): Pc {
    return this.#pcs.get(source) ?? { source, name: "", record: false, mine: false, chosen: false };
  }

  configurePc(source: string, changes: Partial<Omit<Pc, "source">>): void {
    const pc = { ...this.pc(source), ...changes };
    this.#pcs.set(source, pc);
    this.#run("INSERT OR REPLACE INTO pcs VALUES (:source, :name, :record, :mine, :chosen)", {
      source, name: pc.name, record: flag(pc.record), mine: flag(pc.mine), chosen: flag(pc.chosen),
    });
  }

  // Accounts of the user

  isMine(account: string): boolean {
    return this.#accounts.has(account);
  }

  /** The user said that it is of someone else, even if it plays here. */
  isRemoved(account: string): boolean {
    return this.#removed.has(account.toLowerCase());
  }

  /**
   * Takes the accounts that BakingCore keeps for every plugin. One that it does not
   * mention stays. Says whether something changed.
   */
  follow({ mine, removed }: KeptAccounts): boolean {
    this.#removed = new Set(removed.map(({ id }) => ofGame(id).toLowerCase()));
    const gone = [...this.#accounts].filter((id) => this.isRemoved(id));
    const known = new Set([...this.#accounts].map((id) => id.toLowerCase()));
    const added = mine.map(({ id }) => ofGame(id)).filter((id) => !known.has(id.toLowerCase()));
    for (const id of gone) this.removeAccount(id);
    for (const id of added) this.#claimAccount(id);
    return gone.length + added.length > 0;
  }

  /** The matches already there where this account plays become those of the user. */
  #claimAccount(id: string): void {
    this.#transaction(() => {
      const written = this.#one("SELECT account FROM players WHERE lower(account) = lower(:id) LIMIT 1", { id });
      const account = String(written?.account ?? id);
      this.addAccount(account);
      this.#attribute(this.#all(
        `SELECT * FROM matches WHERE id IN (SELECT match FROM players WHERE account = :account)
         AND id NOT IN (SELECT match FROM players WHERE me = 1)`,
        { account },
      ));
    });
  }

  addAccount(id: string): void {
    if (this.#accounts.has(id)) return;
    this.#accounts.add(id);
    this.#run("INSERT INTO accounts (id) VALUES (:id)", { id });
  }

  accounts(): OwnAccount[] {
    return this.#all(
      `SELECT a.id, count(p.match) AS matches,
         (SELECT name FROM players JOIN matches m ON m.id = match WHERE account = a.id ORDER BY ${LAST_FIRST} LIMIT 1) AS name
       FROM accounts a LEFT JOIN players p ON p.account = a.id AND p.me = 1
       GROUP BY a.id ORDER BY matches DESC, a.id`,
    ).map(({ id, name, matches }) => ({ id: String(id), name: String(name ?? ""), matches: Number(matches) }));
  }

  /** Someone else's account: their matches stay, as watched ones. */
  removeAccount(id: string): void {
    this.#transaction(() => {
      this.#accounts.delete(id);
      this.#run("DELETE FROM accounts WHERE id = :id", { id });
      const rows = this.#all(
        "SELECT * FROM matches WHERE id IN (SELECT match FROM players WHERE account = :id AND me = 1)",
        { id },
      );
      this.#attribute(rows);
    });
  }

  /** Finds the user again in these matches. */
  #attribute(rows: Row[]): void {
    for (const row of rows) {
      const match = this.#recorded(row);
      const me = match.players.find((player) => player.id !== null && this.isMine(player.id));
      for (const player of match.players) player.me = player === me;
      for (const goal of match.goals) goal.mine = me !== undefined && goal.scorer === me.name && goal.team === me.team;
      this.#run("UPDATE matches SET corrected = 0 WHERE id = :id", { id: match.id });
      this.#write(match, match.id);
    }
  }

  // Recording

  /** Saves a match, new or already there, and gives its identifier. */
  save(match: Recorded, id?: number): number {
    return this.#transaction(() => this.#write(match, id));
  }

  #write(match: Recorded, id?: number, from?: FromReplay): number {
    const me = match.players.find((player) => player.me);
    const team = me?.team ?? null;
    const sizes = [0, 1].map((side) => match.players.filter((p) => p.team === side && !p.left).length);
    const most = [0, 1].map((side) => match.players.filter((p) => p.team === side).length);
    const own = match.goals.filter((goal) => goal.mine).map((goal) => goal.speed);
    const values = {
      source: match.source,
      key: match.key,
      origin: match.origin,
      done: flag(match.done),
      started_at: match.startedAt,
      ended_at: match.endedAt,
      ending: match.ending,
      arena: match.arena,
      playlist: match.playlist,
      online: flag(match.online),
      partial: flag(match.partial),
      // Someone who left may have been replaced, which is not one more player.
      team_size: Math.max(...sizes) || Math.max(...most),
      overtime: flag(match.overtime),
      seconds: Math.round(match.seconds),
      blue: match.score.blue,
      orange: match.score.orange,
      winner: match.winner,
      team,
      result: resultOf(match, team),
      mvp: flag(isMvp(match, me)),
      // A replay may not tell it.
      fastest_goal: Math.max(0, ...own) || null,
      goals: JSON.stringify(match.goals),
      ...(from && { replay: from.replay, complete: flag(from.complete) }),
    };
    const names = Object.keys(values);
    let saved = id;
    if (saved === undefined) {
      const session = from ? this.#pastSessionOf(match, from.now) : this.#sessionAt(match.startedAt);
      this.#run(
        `INSERT INTO matches (session, ${names.join(", ")}) VALUES (:session, ${names.map((n) => `:${n}`).join(", ")})`,
        { ...values, session },
      );
      saved = Number(this.#one("SELECT last_insert_rowid() AS id")?.id);
    } else {
      const set = names.map((name) =>
        name === "result" ? "result = CASE corrected WHEN 1 THEN result ELSE :result END" : `${name} = :${name}`,
      );
      this.#run(`UPDATE matches SET ${set.join(", ")} WHERE id = :id`, { ...values, id: saved });
      this.#run("DELETE FROM players WHERE match = :id", { id: saved });
    }
    for (const [position, player] of match.players.entries()) {
      this.#run(
        `INSERT INTO players (match, position, account, name, team, me, gone, actions, ${COLUMNS.join(", ")})
         VALUES (:match, :position, :account, :name, :team, :me, :gone, :actions, ${COLUMNS.map((n) => `:${n}`).join(", ")})`,
        {
          match: saved,
          position,
          account: player.id,
          name: player.name,
          team: player.team,
          me: flag(player.me),
          gone: flag(player.left),
          actions: JSON.stringify(player.actions),
          ...Object.fromEntries(COLUMNS.map((name) => [name, player[name]])),
        },
      );
    }
    return saved;
  }

  /**
   * Finds the record of a match that BakingCore shows again, after a cut or a new
   * start, or because the player came back to it. The key of an online match is its
   * own, but the simulator gives the same one again, hence the care once it is finished.
   */
  resumable(source: string, key: string, origin: number, joined: boolean, over: boolean, now: number): (Recorded & { id: number }) | null {
    const row = this.#one("SELECT * FROM matches WHERE key = :key AND coalesce(source, :source) = :source ORDER BY id DESC LIMIT 1", { source, key });
    if (!row || now - Number(row.ended_at) > RESUMABLE) return null;
    const finished = row.ending === "finished" || row.ending === "cancelled";
    const same = row.origin === origin || (finished ? joined && over : joined || row.online === 1);
    if (!same) return null;
    return { ...this.#recorded(row), source, origin };
  }

  #recorded(row: Row): Recorded & { id: number } {
    const { id, startedAt, endedAt, ending, arena, playlist, online, partial, overtime, seconds, score, winner, players, goals } =
      this.#match(row);
    return {
      id, source: String(row.source ?? LOCAL), key: String(row.key), origin: row.origin as number | null,
      done: row.done === 1, startedAt, endedAt, ending, arena, playlist, online, partial,
      overtime, seconds, score, winner, players, goals,
    };
  }

  /** The record of the same online match, made from the game of another PC. */
  fromOtherPc(key: string, source: string, now: number): { id: number; source: string } | null {
    const row = this.#one(
      `SELECT id, source FROM matches
       WHERE key = :key AND online = 1 AND source <> :source AND ended_at > :recent ORDER BY id DESC LIMIT 1`,
      { key, source, recent: now - RESUMABLE },
    );
    return row ? { id: Number(row.id), source: String(row.source) } : null;
  }

  // Matches from replays

  /** The matches that need nothing more, by their identifier in the game. */
  settledKeys(): Set<string> {
    const rows = this.#all("SELECT key FROM matches WHERE complete = 1 UNION SELECT key FROM settled");
    return new Set(rows.map(({ key }) => plain(String(key))));
  }

  /** Whether the user removed a match of that time, for a replay that has no identifier. */
  isRemovedAt({ startedAt, endedAt }: { startedAt: number; endedAt: number }): boolean {
    const middle = Math.round((startedAt + endedAt) / 2);
    return this.#one("SELECT 1 FROM settled WHERE :middle BETWEEN started_at AND ended_at", { middle }) !== undefined;
  }

  /** The replay of this match must not be added, now or later. */
  settle(key: string, { startedAt, endedAt }: { startedAt: number; endedAt: number }): void {
    this.#run("INSERT OR REPLACE INTO settled VALUES (:key, :startedAt, :endedAt)", { key, startedAt, endedAt });
  }

  /** The matches followed at about that time, which a replay can be the one of. */
  followedAround({ startedAt, endedAt }: { startedAt: number; endedAt: number }): number[] {
    return this.#all(
      `SELECT id FROM matches WHERE replay IS NULL AND done = 1
       AND started_at < :endedAt + ${HOUR} AND ended_at > :startedAt - ${HOUR}`,
      { startedAt, endedAt },
    ).map(({ id }) => Number(id));
  }

  /** Adds the match of a replay, or completes it. */
  addFromReplay(match: Recorded, from: FromReplay): void {
    this.#transaction(() => {
      const known = this.#one("SELECT id FROM matches WHERE key = :key AND replay IS NOT NULL", { key: match.key });
      this.#write(match, known && Number(known.id), from);
    });
  }

  /** This account, as it is written in the history. */
  ownAccount(account: string): string | null {
    const wanted = account.toLowerCase();
    return [...this.#accounts].find((id) => id.toLowerCase() === wanted) ?? null;
  }

  /**
   * A past session, made if needed. Never the one under way: its numbers show during
   * the matches.
   */
  #pastSessionOf({ startedAt, endedAt }: Recorded, now: number): number {
    const current = this.#currentSession(now)?.id ?? null;
    const near = this.#one(
      `SELECT s.id, s.started_at, max(m.ended_at) AS last FROM sessions s JOIN matches m ON m.session = s.id
       WHERE s.id IS NOT :current GROUP BY s.id
       HAVING s.started_at - :endedAt < :pause AND :startedAt - max(m.ended_at) < :pause
       ORDER BY max(s.started_at - :endedAt, :startedAt - max(m.ended_at), 0), s.id DESC LIMIT 1`,
      { current, startedAt, endedAt, pause: this.#settings.pauseHours * HOUR },
    );
    if (near) {
      // It must not go on because of a match that is over for a long time.
      this.#run("UPDATE sessions SET closed = 1, started_at = min(started_at, :startedAt) WHERE id = :id", {
        id: near.id ?? null,
        startedAt,
      });
      return Number(near.id);
    }
    this.#run("INSERT INTO sessions (started_at, closed, added) VALUES (:startedAt, 1, 1)", { startedAt });
    return Number(this.#one("SELECT last_insert_rowid() AS id")?.id);
  }

  keyOf(id: number): string | null {
    const row = this.#one("SELECT key FROM matches WHERE id = :id", { id });
    return row ? String(row.key) : null;
  }

  /** Keeps what the Replays plugin saw of a match, which it does not keep itself. */
  keepAnalysis(id: number, analysis: Analysis): void {
    const known = this.#analysis(id);
    // After a new start, it only saw the end.
    if (known && known.touches.length > analysis.touches.length) return;
    // The match may have been removed in the meantime.
    this.#run(
      `INSERT OR REPLACE INTO analyses (match, data)
       SELECT id, :data FROM matches WHERE id = :id`,
      { id, data: JSON.stringify(analysis) },
    );
  }

  #analysis(id: number): Analysis | null {
    const row = this.#one("SELECT data FROM analyses WHERE match = :id", { id });
    return row ? JSON.parse(String(row.data)) : null;
  }

  /** What the Replays plugin needs to find the replay of a match, or to show it without. */
  forReplays(id: number): ForReplays | null {
    const row = this.#one("SELECT * FROM matches WHERE id = :id AND done = 1", { id });
    if (!row) return null;
    const { source, key, online, startedAt, endedAt, score, ending, players } = this.#recorded(row);
    return {
      source,
      match: {
        // Local matches have made up keys, which can come back.
        key: online ? key : `${key} ${startedAt}`,
        guid: online && !key.startsWith(NO_IDENTIFIER) ? key : null,
        startedAt,
        endedAt,
        score,
        finished: ending === "finished",
        players: players.map(({ id, name, team }) => ({ id, name, team })),
      },
      analysis: this.#analysis(id),
    };
  }

  /** Stops waiting for the rest of a match. */
  closeMatch(id: number): void {
    this.#run("UPDATE matches SET done = 1 WHERE id = :id", { id });
  }

  /** Ends the matches that a crash or a power cut left open. */
  closeOpen(): void {
    this.#run("UPDATE matches SET done = 1 WHERE done = 0");
  }

  // Sessions

  /** The session that a match beginning at `now` belongs to, made if needed. */
  #sessionAt(now: number): number {
    const current = this.#currentSession(now);
    if (current) return current.id;
    this.#run("INSERT INTO sessions (started_at) VALUES (:now)", { now });
    return Number(this.#one("SELECT last_insert_rowid() AS id")?.id);
  }

  #currentSession(now: number): { id: number; startedAt: number } | null {
    const row = this.#one(
      // Matches of someone else, on another PC, do not make a session last.
      `SELECT s.id, s.closed, s.started_at, min(m.done) AS done,
         max(CASE WHEN m.team IS NOT NULL OR coalesce(m.source, 'local') = 'local' THEN m.ended_at END) AS last
       FROM sessions s LEFT JOIN matches m ON m.session = s.id
       WHERE s.id = (SELECT max(id) FROM sessions WHERE added = 0) GROUP BY s.id`,
    );
    if (!row || row.closed === 1) return null;
    const last = Number(row.last ?? row.started_at);
    if (row.done !== 0 && now - last >= this.#settings.pauseHours * HOUR) return null;
    return { id: Number(row.id), startedAt: Number(row.started_at) };
  }

  /** Ends the session. The matches under way go to the next one. */
  startSession(now: number): void {
    this.#transaction(() => {
      this.#run("UPDATE sessions SET closed = 1 WHERE closed = 0");
      const open = this.#one("SELECT min(started_at) AS started_at FROM matches WHERE done = 0");
      if (open?.started_at == null) return;
      const session = this.#sessionAt(now);
      this.#run("UPDATE sessions SET started_at = :start WHERE id = :session", {
        start: open.started_at,
        session,
      });
      this.#run("UPDATE matches SET session = :session WHERE done = 0", { session });
      this.#dropEmptySessions();
    });
  }

  // Corrections

  setResult(id: number, result: Result | null): void {
    const match = this.#one("SELECT team FROM matches WHERE id = :id AND done = 1", { id });
    if (!match) throw new Error(`there is no match ${id}`);
    if (match.team === null) throw new Error("a watched match has no result");
    this.#run("UPDATE matches SET result = :result, corrected = 1 WHERE id = :id", { id, result });
  }

  /** The user does not want it: its replay must not bring it back. */
  removeMatch(id: number): void {
    const row = this.#one("SELECT * FROM matches WHERE id = :id", { id });
    if (!row) return;
    const { key, startedAt, endedAt } = this.#recorded(row);
    this.settle(row.online === 1 ? key : `${key} ${startedAt}`, { startedAt, endedAt });
    this.deleteMatch(id);
  }

  deleteMatch(id: number): void {
    this.#transaction(() => {
      this.#run("DELETE FROM matches WHERE id = :id", { id });
      this.#dropEmptySessions();
    });
  }

  #dropEmptySessions(): void {
    this.#run("DELETE FROM sessions WHERE NOT EXISTS (SELECT 1 FROM matches WHERE session = sessions.id)");
  }

  // Reading

  current(now: number): Current {
    const session = this.#currentSession(now);
    const playlist = this.#lastPlaylist();
    if (!session) return { session, numbers: NOTHING, streak: null, recent: [], playlist, playlists: [] };
    const filter = { session: session.id };
    const playlists = this.groups("playlist", filter).map(({ key }) => {
      const playlist = key as number | null;
      return { playlist, ...this.#tally({ ...filter, playlist }) };
    });
    return { session, ...this.#tally(filter), playlist, playlists };
  }

  #tally(filter: Filter): Tally {
    const { where, params } = this.#where(filter, true);
    const rows = this.#all(`SELECT m.* FROM matches m WHERE ${where} ORDER BY ${LAST_FIRST} LIMIT ${RECENT}`, params);
    return { ...this.numbers(filter), recent: this.#summaries(rows) };
  }

  /** Unlike the numbers, it takes the match under way, and only those that were followed. */
  #lastPlaylist(): number | null {
    const row = this.#one(`SELECT m.playlist FROM matches m WHERE ${this.#counted()} AND m.replay IS NULL ORDER BY ${LAST_FIRST} LIMIT 1`);
    return (row?.playlist ?? null) as number | null;
  }

  /** The matches that are part of the numbers. */
  #counted(): string {
    return this.#settings.countOffline ? "m.team IS NOT NULL" : "m.team IS NOT NULL AND m.online = 1";
  }

  numbers(filter: Filter): { numbers: Numbers; streak: Streak | null } {
    const { where, params } = this.#where(filter, true);
    const row = this.#one(`SELECT ${TOTALS} ${MINE} WHERE ${where}`, params);
    return { numbers: row as unknown as Numbers, streak: this.#streak(where, params) };
  }

  #streak(where: string, params: Params): Streak | null {
    const last = this.#db
      .prepare(`SELECT m.result FROM matches m WHERE ${where} AND m.result IS NOT NULL ORDER BY ${LAST_FIRST}`)
      .iterate(params) as Iterable<Row>;
    let first: Result | undefined;
    let count = 0;
    for (const { result } of last) {
      first ??= result as Result;
      if (result !== first) break;
      count++;
    }
    return first ? { result: first, count } : null;
  }

  matches(filter: Filter, limit: number, before?: number): { matches: MatchSummary[]; more: boolean } {
    const { where, params } = this.#where(filter, false);
    if (before !== undefined) params.before = before;
    const rows = this.#all(
      `SELECT m.* FROM matches m WHERE ${where}${before === undefined ? "" : " AND (m.started_at, m.id) < (SELECT started_at, id FROM matches WHERE id = :before)"}
       ORDER BY ${LAST_FIRST} LIMIT ${limit + 1}`,
      params,
    );
    return { matches: this.#summaries(rows.slice(0, limit)), more: rows.length > limit };
  }

  match(id: number): Match | null {
    const row = this.#one("SELECT * FROM matches WHERE id = :id AND done = 1", { id });
    return row ? this.#match(row) : null;
  }

  sessions(limit: number, before?: number, id?: number): { sessions: Session[]; more: boolean } {
    const rows = this.#all(
      `SELECT s.id, s.started_at, max(m.ended_at) AS ended_at
       FROM sessions s JOIN matches m ON m.session = s.id AND m.done = 1
       WHERE ${before === undefined ? "1" : "(s.started_at, s.id) < (SELECT started_at, id FROM sessions WHERE id = :before)"}
         AND ${id === undefined ? "1" : "s.id = :id"}
       GROUP BY s.id ORDER BY s.started_at DESC, s.id DESC LIMIT ${limit + 1}`,
      { ...(before !== undefined && { before }), ...(id !== undefined && { id }) },
    );
    const sessions = rows.slice(0, limit).map((row) => ({
      id: Number(row.id),
      startedAt: Number(row.started_at),
      endedAt: Number(row.ended_at),
      numbers: this.numbers({ session: Number(row.id) }).numbers,
    }));
    return { sessions, more: rows.length > limit };
  }

  groups(by: GroupBy, filter: Filter): Group[] {
    const { where, params } = this.#where(filter, true);
    return this.#all(
      `SELECT ${GROUPS[by]} AS key, ${TOTALS} ${MINE} WHERE ${where}
       GROUP BY ${GROUPS[by]} ORDER BY ${by === "day" ? "key" : "matches DESC, key"}`,
      params,
    ).map(({ key, ...numbers }) => ({ key, numbers }) as unknown as Group);
  }

  players(search: string, limit: number, offset: number): { players: Met[]; more: boolean } {
    const found = this.#met("AND (:search = '' OR instr(lower(p.name), lower(:search)) > 0)", { search }, limit + 1, offset);
    return { players: found.slice(0, limit), more: found.length > limit };
  }

  player(id: string): Met | null {
    return this.#met("AND p.account = :id", { id }, 1, 0)[0] ?? null;
  }

  #met(condition: string, params: Params, limit: number, offset: number): Met[] {
    const count = (side: string, result: string) => `sum(p.team ${side} m.team${result && ` AND m.result = '${result}'`})`;
    const rows = this.#all(
      `WITH found AS (
         SELECT DISTINCT p.account FROM players p JOIN matches m ON m.id = p.match
         WHERE p.account IS NOT NULL AND p.me = 0 AND m.team IS NOT NULL AND m.done = 1 ${condition}
       )
       -- SQLite takes the name from the match that has the maximum.
       SELECT p.account AS id, p.name, max(m.ended_at) AS seen,
         ${count("=", "")} AS t, ${count("=", "win")} AS tw, ${count("=", "loss")} AS tl,
         ${count("<>", "")} AS a, ${count("<>", "win")} AS aw, ${count("<>", "loss")} AS al
       FROM found JOIN players p ON p.account = found.account JOIN matches m ON m.id = p.match
       WHERE p.me = 0 AND m.team IS NOT NULL AND m.done = 1
       GROUP BY p.account ORDER BY seen DESC, p.account LIMIT ${limit} OFFSET ${offset}`,
      params,
    );
    return rows.map((row) => ({
      id: String(row.id),
      name: String(row.name),
      lastSeenAt: Number(row.seen),
      together: { matches: Number(row.t), wins: Number(row.tw), losses: Number(row.tl) },
      against: { matches: Number(row.a), wins: Number(row.aw), losses: Number(row.al) },
    }));
  }

  /** `counting` leaves out the matches that are not part of the numbers. */
  #where(filter: Filter, counting: boolean): { where: string; params: Params } {
    const conditions = ["m.done = 1"];
    const params: Params = {};
    const add = (name: string, condition: string, value: SQLInputValue | undefined) => {
      if (value === undefined) return;
      conditions.push(condition);
      params[name] = value;
    };
    if (counting) conditions.push(this.#counted());
    add("from", "m.started_at >= :from", filter.from);
    add("to", "m.started_at < :to", filter.to);
    add("session", "m.session = :session", filter.session);
    add("playlist", "m.playlist IS :playlist", filter.playlist);
    add("arena", "m.arena = :arena", filter.arena);
    add("teamSize", "m.team_size = :teamSize", filter.teamSize);
    add("result", "m.result = :result", filter.result);
    add("player", "m.id IN (SELECT match FROM players WHERE account = :player)", filter.player);
    return { where: conditions.join(" AND "), params };
  }

  #summaries(rows: Row[]): MatchSummary[] {
    return rows.map((row) => this.#summary(row));
  }

  #summary(row: Row): MatchSummary {
    const me = this.#one("SELECT * FROM players WHERE match = :id AND me = 1", { id: row.id ?? null });
    const online = row.online === 1;
    return {
      id: Number(row.id),
      session: Number(row.session),
      pc: row.source === null || row.source === LOCAL ? null : this.pc(String(row.source)).name,
      startedAt: Number(row.started_at),
      endedAt: Number(row.ended_at),
      arena: String(row.arena),
      playlist: row.playlist as number | null,
      online,
      teamSize: Number(row.team_size),
      overtime: row.overtime === 1,
      seconds: Number(row.seconds),
      ending: row.ending as Ending,
      score: { blue: Number(row.blue), orange: Number(row.orange) },
      team: row.team as number | null,
      result: row.result as Result | null,
      corrected: row.corrected === 1,
      replay: row.replay as string | null,
      complete: row.complete === 1,
      counted: row.team !== null && (online || this.#settings.countOffline),
      me: me && row.team !== null ? { ...numbersOf(me), mvp: row.mvp === 1 } : null,
    };
  }

  #match(row: Row): Match {
    const players = this.#all("SELECT * FROM players WHERE match = :id ORDER BY position", { id: row.id ?? null });
    return {
      ...this.#summary(row),
      partial: row.partial === 1,
      winner: row.winner as number | null,
      players: players.map((player) => ({
        id: player.account as string | null,
        name: String(player.name),
        team: player.team as number | null,
        me: player.me === 1,
        left: player.gone === 1,
        ...numbersOf(player),
        actions: JSON.parse(String(player.actions)),
      })),
      goals: JSON.parse(String(row.goals)),
    };
  }

  // SQLite

  #migrate(): void {
    const version = Number(this.#one("PRAGMA user_version")?.user_version);
    if (version > MIGRATIONS.length) {
      throw new Error("the history was made by a more recent version of this plugin");
    }
    for (const [index, migration] of MIGRATIONS.entries()) {
      if (index < version) continue;
      this.#transaction(() => this.#db.exec(`${migration} PRAGMA user_version = ${index + 1};`));
    }
  }

  #transaction<T>(action: () => T): T {
    this.#db.exec("BEGIN");
    try {
      const result = action();
      this.#db.exec("COMMIT");
      return result;
    } catch (error) {
      this.#db.exec("ROLLBACK");
      throw error;
    }
  }

  #all(sql: string, params: Params = {}): Row[] {
    // Rows have no prototype, which the comparisons of tests dislike.
    return this.#db.prepare(sql).all(params).map((row) => ({ ...row }) as Row);
  }

  #one(sql: string, params: Params = {}): Row | undefined {
    return this.#all(sql, params)[0];
  }

  #run(sql: string, params: Params = {}): void {
    this.#db.prepare(sql).run(params);
  }
}

const numbersOf = (row: Row) =>
  Object.fromEntries(COLUMNS.map((name) => [name, Number(row[name])])) as unknown as PlayerNumbers;

const NOTHING: Numbers = {
  matches: 0, wins: 0, losses: 0, score: 0, goals: 0, assists: 0, saves: 0, shots: 0, demos: 0,
  touches: 0, mvps: 0, overtimes: 0, goalsFor: 0, goalsAgainst: 0, seconds: 0, fastestGoal: null,
};

/** Whoever leaves before the end loses, whatever the others do next. */
function resultOf({ winner, ending }: Recorded, team: number | null): Result | null {
  if (team === null) return null;
  if (winner !== null) return winner === team ? "win" : "loss";
  return ending === "left" ? "loss" : null;
}

/** The game gives this title to the best score of the winning team. */
function isMvp({ winner, players }: Recorded, me: MatchPlayer | undefined): boolean {
  return (
    me !== undefined &&
    me.team !== null &&
    me.team === winner &&
    players.every((other) => other === me || other.team !== me.team || other.score < me.score)
  );
}
