import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { expect, test } from "vitest";
import { BakingError, ErrorCode } from "@bakingcore/sdk";
import { Importer } from "../src/logic/importer.ts";
import { Store } from "../src/logic/store.ts";
import type { Found, PlayedMatch } from "../src/shared/replays.ts";
import { Game, MINUTE, START } from "./game.ts";

const HOUR = 60 * MINUTE;
const someone = (name: string, id: string | null, team: number) => ({
  id, name, team, isMe: false, left: false, score: 200, goals: 0, assists: 0, saves: 0, shots: 0,
  demolitions: 0, touches: 10, epicSaves: 0,
});

/** A match of the user on their console. */
function played(name: string, startedAt: number, changes: Partial<PlayedMatch> = {}): PlayedMatch {
  return {
    name, guid: name.toUpperCase(), startedAt, endedAt: startedAt + 6 * MINUTE, map: "Park_P", playlist: 11, type: "Online",
    score: [1, 3], winner: 1, overtime: false, seconds: 300, complete: true,
    players: [
      { ...someone("Me on PS5", "PS4|9", 1), isMe: true, score: 500, goals: 2, demolitions: 3, epicSaves: 1 },
      someone("Mate", "Steam|200", 1), { ...someone("Gone", "Epic|c", 0), left: true },
      someone("Foe", "Epic|a", 0), someone("Rival", "Epic|b", 0),
    ],
    goals: [{ clock: 100, overtime: false, team: 1, scorer: "Me on PS5", assister: null, speed: 91.5 }],
    ...changes,
  };
}

/** The Replays plugin, with these replays. */
function bench(game: Game, replays: PlayedMatch[]) {
  const answers = new Map<string, Found>();
  const read: string[] = [];
  let isBusy = false;
  let changes = 0;
  const importer = new Importer({
    store: game.store,
    ask: (async (name: string, input: { name: string; match: { key: string } }) => {
      if (name === "played") return { knowsMe: true, matches: replays.toSorted((a, b) => b.startedAt - a.startedAt) };
      if (name === "find") return { value: answers.get(input.match.key) ?? { status: "none", replays: [] }, problem: null };
      if (name === "answer") return void answers.delete(input.match?.key ?? (input as unknown as { key: string }).key);
      read.push(input.name);
      return replays.find((replay) => replay.name === input.name) ?? null;
    }) as never,
    isBusy: () => isBusy,
    changed: () => changes++,
    warn: (message) => {
      throw new Error(message);
    },
    now: () => game.now,
  });
  const resemble = (key: string, name: string, status: Found["status"]) =>
    answers.set(key, { status, replays: [{ name, title: null, savedAt: 0, map: null, score: null }] });
  return { importer, read, resemble, replays, setBusy: (value: boolean) => (isBusy = value), changes: () => changes };
}

test("adds a match that nobody followed, as the user played it", async () => {
  const game = new Game();
  const { importer, changes } = bench(game, [played("a", START - 24 * HOUR)]);
  await importer.look();
  expect(changes()).toBe(1);
  expect(game.last).toMatchObject({
    replay: "a", complete: true, playlist: 11, arena: "Park_P", online: true, counted: true, teamSize: 2, seconds: 300,
    team: 1, result: "win", ending: "finished", score: { blue: 1, orange: 3 },
    me: { score: 500, goals: 2, demos: 3, touches: 10, mvp: true },
    goals: [{ clock: 100, scorer: "Me on PS5", mine: true, speed: 91.5 }],
  });
  expect(game.last?.players[0]).toMatchObject({ id: "PS4|9|0", me: true, actions: [{ stat: "EpicSave", count: 1 }] });
  expect(game.store.numbers({}).numbers).toMatchObject({ wins: 1, fastestGoal: 91.5 });
  expect(game.store.accounts()).toMatchObject([{ id: "PS4|9|0", matches: 1 }]);
  // The next time, there is nothing to do.
  await importer.look();
  expect(changes()).toBe(1);
});

test("a match that was followed stays as it is", async () => {
  const game = new Game();
  game.full("{ab-cd}", 0).full("other", 0);
  const { importer, read, resemble } = bench(game, [played("abcd", START), played("old", START + 6 * MINUTE, { guid: null })]);
  resemble("other", "old", "found");
  await importer.look();
  expect(read).toEqual([]);
  expect(game.store.matches({}, 10).matches.map(({ replay }) => replay)).toEqual([null, null]);
});

test("asks when only the user can tell, and does as they say", async () => {
  const game = new Game();
  game.full("A", 0);
  const id = game.last?.id as number;
  const { importer, resemble } = bench(game, [played("b", START)]);
  resemble("A", "b", "unsure");
  await importer.look();
  expect(importer.doubts).toEqual([{ name: "b", startedAt: START, match: id }]);
  expect(game.store.matches({}, 10).matches).toHaveLength(1);
  // The Replays plugin no longer finds it for this match.
  await importer.settle({ match: id, name: "b", yes: false });
  await importer.look();
  expect(importer.doubts).toEqual([]);
  expect(game.store.matches({}, 10).matches).toHaveLength(2);
});

test("the session under way does not move", async () => {
  const game = new Game();
  game.full("A", 0).full("B", 0, { playlist: 13 });
  const before = game.store.current(game.now);
  const { importer } = bench(game, [
    played("during", START + 7 * MINUTE, { winner: 0, score: [4, 3] }), played("before", START - HOUR),
    played("yesterday", START - 24 * HOUR), played("yesterday2", START - 23 * HOUR),
  ]);
  await importer.look();
  expect(game.store.current(game.now)).toEqual(before);
  const sessions = game.store.sessions(10).sessions;
  expect(sessions.map(({ numbers }) => numbers.matches)).toEqual([2, 2, 2]);
  expect(sessions.map(({ startedAt }) => startedAt)).toEqual([START, START - HOUR, START - 24 * HOUR]);
  expect(game.store.sessions(10, undefined, sessions[2]?.id).sessions).toEqual([sessions[2]]);
  // The next match goes on with the same session.
  game.full("C", 0);
  expect(game.store.current(game.now)).toMatchObject({ session: before.session, streak: { count: 3 } });
});

test("a match joins the past session of its time, which does not begin again", async () => {
  const game = new Game();
  game.full("A", 0).wait(5 * HOUR);
  // Three hours ago: with it, the session would not be over yet.
  const { importer } = bench(game, [played("b", game.now - 3 * HOUR)]);
  await importer.look();
  expect(game.store.current(game.now).session).toBeNull();
  expect(game.store.sessions(10).sessions).toMatchObject([{ startedAt: START, numbers: { matches: 2 } }]);
  game.full("C", 0);
  expect(game.store.sessions(10).sessions).toHaveLength(2);
});

test("the history follows the time, page by page", async () => {
  const game = new Game();
  game.full("A", 0).wait(10 * HOUR).full("C", 0);
  const { importer } = bench(game, [played("b", START + 5 * HOUR), played("z", START - 5 * HOUR)]);
  await importer.look();
  const { store } = game;
  const names = [];
  let before: number | undefined;
  for (let more = true; more; ) {
    const page = store.matches({}, 1, before);
    before = page.matches[0]?.id;
    names.push(store.keyOf(before as number));
    more = page.more;
  }
  expect(names).toEqual(["C", "B", "A", "Z"]);
  // The one being played is not on the console.
  expect(store.current(game.now).playlist).toBe(11);
  const first = store.sessions(1);
  expect([first.more, store.sessions(10, first.sessions[0]?.id).sessions.length]).toEqual([true, 3]);
  expect(store.players("", 1, 0).players[0]?.lastSeenAt).toBe(game.last?.endedAt);
});

test("a match that the user removed does not come back", async () => {
  const game = new Game();
  game.full("A", 0).full("local", 0, { guid: null });
  const [local, online] = game.store.matches({}, 10).matches;
  const { importer } = bench(game, [
    played("a", START), played("bots", local?.startedAt as number, { guid: null, type: "Offline" }), played("b", START - 24 * HOUR),
  ]);
  for (const match of [local, online]) game.store.removeMatch(match?.id as number);
  await importer.look();
  expect(game.last?.replay).toBe("b");
  game.store.removeMatch(game.last?.id as number);
  await importer.look();
  expect(game.last).toBeNull();
});

test("completes what could not be read, once the plugin can", async () => {
  const game = new Game();
  const partial = { complete: false, playlist: null, overtime: null };
  const { importer, replays, read } = bench(game, [played("a", START - 24 * HOUR, partial)]);
  await importer.look();
  const id = game.last?.id as number;
  game.store.setResult(id, "loss");
  await importer.look();
  expect(read).toEqual(["a"]);
  expect(game.last).toMatchObject({ complete: false, playlist: null });
  await bench(game, [{ ...replays[0], complete: true, playlist: 13 } as PlayedMatch]).importer.look();
  expect(game.store.matches({}, 10).matches).toMatchObject([{ id, complete: true, playlist: 13, result: "loss" }]);
});

test("waits for the end of a match, and stops when the user says so", async () => {
  const game = new Game();
  const { importer, setBusy, read } = bench(game, [played("a", START - 24 * HOUR)]);
  setBusy(true);
  await importer.look();
  expect([importer.isWaiting, read.length]).toEqual([true, 0]);
  setBusy(false);
  game.store.configure({ addReplays: false });
  await importer.look();
  expect([importer.isWaiting, read.length]).toEqual([false, 0]);
  game.store.configure({ addReplays: true });
  await importer.look();
  expect(read).toEqual(["a"]);
});

test("a player who is not the user any more brings nothing", async () => {
  const game = new Game();
  game.store.follow({ mine: [], removed: [{ id: "PS4|9", name: null }] });
  await bench(game, [played("a", START)]).importer.look();
  expect(game.last).toBeNull();
});

test("does without the plugin, or with an older one", async () => {
  const warnings: string[] = [];
  for (const code of [ErrorCode.Unavailable, ErrorCode.UnknownItem, ErrorCode.Failed]) {
    const ask = () => Promise.reject(new BakingError(code, String(code)));
    const { store } = new Game();
    await new Importer({ store, ask, isBusy: () => false, changed: () => {}, warn: (text) => warnings.push(text) }).look();
  }
  expect(warnings).toHaveLength(1);
});

test("a history of before keeps its matches", () => {
  const folder = mkdtempSync(join(tmpdir(), "baking-session-"));
  try {
    const path = join(folder, "history.sqlite");
    const game = new Game(path);
    game.full("A", 0);
    game.store.close();
    // As version 1.7.0 left it.
    const db = new DatabaseSync(path);
    db.exec(`ALTER TABLE matches DROP COLUMN replay; ALTER TABLE matches DROP COLUMN complete;
      ALTER TABLE sessions DROP COLUMN added; DROP TABLE settled; PRAGMA user_version = 3;`);
    db.close();
    const store = new Store(path);
    expect(store.current(game.now)).toMatchObject({ numbers: { matches: 1 }, recent: [{ replay: null, complete: true }] });
    store.close();
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
});
