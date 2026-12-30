import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { describe, expect, test } from "vitest";
import { Store } from "../src/logic/store.ts";
import { Game, MINUTE, player } from "./game.ts";

const HOUR = 60 * MINUTE;

describe("sessions", () => {
  test("a long pause begins a new one", () => {
    const game = new Game();
    game.full("A", 0).wait(HOUR).full("B", 0).wait(5 * HOUR);
    expect(game.store.current(game.now).session).toBeNull();
    game.full("C", 1);
    const { sessions } = game.store.sessions(10);
    expect(sessions.map(({ numbers }) => numbers.matches)).toEqual([1, 2]);
    expect(game.store.current(game.now)).toMatchObject({
      session: { id: sessions[0]?.id }, streak: { result: "loss", count: 1 }, numbers: { losses: 1 },
    });
  });

  test("the user can begin one, with the match under way", () => {
    const game = new Game();
    game.full("A", 0);
    game.open("B").kickOff().play(30);
    game.store.startSession(game.now);
    expect(game.store.current(game.now)).toMatchObject({ numbers: { matches: 0 }, recent: [] });
    game.play(30).end(0);
    expect(game.store.current(game.now).numbers.matches).toBe(1);
    expect(game.store.sessions(10).sessions).toHaveLength(2);
  });

  test("beginning one twice makes no empty session", () => {
    const game = new Game();
    game.full("A", 0);
    game.store.startSession(game.now);
    game.store.startSession(game.now);
    expect(game.store.current(game.now).session).toBeNull();
    game.full("B", 1);
    expect(game.store.sessions(10).sessions).toHaveLength(2);
  });
});

describe("the modes of a session", () => {
  test("have their own numbers, streak and last matches", () => {
    const { store, now } = new Game()
      .full("A", 0).full("B", 1, { playlist: 2 }).full("C", 0).full("D", 0, { playlist: 2 });
    const current = store.current(now + HOUR);
    expect(current).toMatchObject({ numbers: { wins: 3, losses: 1 }, streak: { result: "win", count: 2 }, playlist: 2 });
    expect(current.playlists).toMatchObject([
      { playlist: 2, numbers: { wins: 1, losses: 1 }, streak: { result: "win", count: 1 }, recent: { length: 2 } },
      { playlist: 11, numbers: { wins: 2, losses: 0 }, streak: { result: "win", count: 2 }, recent: { length: 2 } },
    ]);
  });

  test("the one being played is known from the kickoff, and stays after the match", () => {
    const game = new Game();
    const playlist = () => game.store.current(game.now).playlist;
    expect(playlist()).toBeNull();
    game.full("A", 0).open("B", { playlist: 10 }).kickOff();
    expect(playlist()).toBe(10);
    expect(game.store.current(game.now).playlists.map(({ playlist }) => playlist)).toEqual([11]);
    game.play(5).leave();
    game.store.startSession(game.now);
    expect(game.store.current(game.now)).toMatchObject({ session: null, playlist: 10, playlists: [] });
  });

  test("a match that does not count is not the one being played", () => {
    const game = new Game();
    game.full("A", 0).full("B", 0, { guid: null, playlist: 0 });
    game.full("C", 0, { playlist: 13, perspective: "spectator", localPlayer: null });
    expect(game.store.current(game.now).playlist).toBe(11);
    game.store.configure({ countOffline: true });
    expect(game.store.current(game.now).playlist).toBe(0);
  });
});

test("counts streaks over the matches that have a result", () => {
  const game = new Game();
  game.full("A", 1).full("B", 0);
  game.open("C").kickOff().play(5).end(null).leave();
  game.full("D", 0);
  expect(game.store.numbers({}).streak).toEqual({ result: "win", count: 2 });
  expect(game.store.current(game.now).recent.map(({ result }) => result)).toEqual(["win", null, "win", "loss"]);
});

test("filters and groups matches", () => {
  const game = new Game();
  game.full("A", 0).full("B", 1, { playlist: 13 }).full("C", 0, { arena: "Park_P" }).wait(24 * HOUR).full("D", 0);
  const { store } = game;
  const count = (filter: Parameters<Store["numbers"]>[0]) => store.numbers(filter).numbers.matches;
  expect(count({ playlist: 13 })).toBe(1);
  expect(count({ playlist: null })).toBe(0);
  expect(count({ arena: "Park_P" })).toBe(1);
  expect(count({ teamSize: 2 })).toBe(4);
  expect(count({ result: "win" })).toBe(3);
  expect(count({ player: "Steam|500|0" })).toBe(4);
  expect(count({ from: game.now - HOUR })).toBe(1);
  expect(count({ to: game.now - HOUR })).toBe(3);
  expect(store.groups("playlist", {}).map(({ key, numbers }) => [key, numbers.matches])).toEqual([[11, 3], [13, 1]]);
  expect(store.groups("day", {})).toHaveLength(2);
});

test("gives matches page by page", () => {
  const game = new Game();
  for (const key of "ABCDE") game.full(key, 0);
  const first = game.store.matches({}, 2);
  expect(first.more).toBe(true);
  const rest = game.store.matches({}, 3, first.matches[1]?.id);
  expect(rest).toMatchObject({ more: false, matches: { length: 3 } });
  expect(new Set([...first.matches, ...rest.matches].map(({ id }) => id)).size).toBe(5);
});

test("remembers the players met", () => {
  const game = new Game();
  game.full("A", 0);
  game.full("B", 1, { players: [player(1, "Me", 0), player(5, "Mate 2", 0, "Steam|200|0"), player(6, "Foe", 1, "Steam|500|0")] });
  const mate = { id: "Steam|200|0", name: "Mate 2", together: { matches: 2, wins: 1, losses: 1 }, against: { matches: 0 } };
  expect(game.store.player("Steam|200|0")).toMatchObject(mate);
  expect(game.store.player("Steam|100|0")).toBeNull();
  expect(game.store.players("", 10, 0).players).toHaveLength(3);
  // The old name still finds them.
  expect(game.store.players("mate", 10, 0).players).toMatchObject([mate]);
  expect(game.store.players("foe", 1, 0)).toMatchObject({ more: false, players: [{ against: { matches: 2, wins: 1 } }] });
});

test("a correction stays when the match is saved again", () => {
  const game = new Game();
  game.open("A").kickOff().play(10).end(0);
  const id = game.last?.id as number;
  game.store.setResult(id, "loss");
  game.leave();
  expect(game.last).toMatchObject({ result: "loss", corrected: true });
  expect(() => game.store.setResult(99, "win")).toThrow();
});

test("deleting the last match of a session deletes the session", () => {
  const game = new Game();
  game.full("A", 0);
  game.store.deleteMatch(game.last?.id as number);
  expect(game.store.sessions(10).sessions).toEqual([]);
});

test("is still there the next time", () => {
  const folder = mkdtempSync(join(tmpdir(), "baking-session-"));
  try {
    const path = join(folder, "history.sqlite");
    const game = new Game(path);
    game.store.configure({ pauseHours: 2 });
    game.full("A", 0).open("B").kickOff().play(5);
    // No goodbye, as in a power cut.
    game.store.close();
    const store = new Store(path);
    store.closeOpen();
    expect(store.settings.pauseHours).toBe(2);
    expect(store.accounts()).toEqual([{ id: "Steam|100|0", name: "Me", matches: 2 }]);
    expect(store.matches({}, 10).matches.map(({ ending }) => ending)).toEqual(["interrupted", "finished"]);
    store.close();
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
});

test("the matches left before this version become losses", () => {
  const folder = mkdtempSync(join(tmpdir(), "baking-session-"));
  try {
    const path = join(folder, "history.sqlite");
    const game = new Game(path);
    const leave = (key: string) => game.open(key).kickOff().play(5).leave().wait(MINUTE);
    leave("Left").leave();
    leave("Chosen").store.setResult(game.last?.id ?? 0, null);
    leave("Watched");
    // The player came back, which made another match.
    leave("Again").full("Other", 0).full("Again", 0);
    game.store.close();
    const db = new DatabaseSync(path);
    db.exec(`UPDATE matches SET result = NULL WHERE ending = 'left';
      UPDATE matches SET team = NULL WHERE key = 'Watched';
      UPDATE matches SET key = 'Again' WHERE key = 'Other';
      PRAGMA user_version = 4;`);
    db.close();
    const store = new Store(path);
    expect(store.matches({}, 10).matches.map(({ result }) => result).reverse()).toEqual(["loss", null, null, null, "win", "win"]);
    store.close();
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
});

describe("what the Replays plugin saw", () => {
  const seen = (touches: number) => ({ touches: Array.from({ length: touches }, () => [0.5, 0.5, 0] as [number, number, number]) });

  test("stays with the match, and leaves with it", () => {
    const game = new Game();
    game.full("A", 0);
    const id = game.last?.id ?? 0;
    expect(game.store.forReplays(id)).toMatchObject({
      source: "local", analysis: null, match: { key: "A", guid: "A", finished: true, score: { blue: 1, orange: 0 } },
    });
    game.store.keepAnalysis(id, seen(3));
    // After a new start, there is less of it.
    game.store.keepAnalysis(id, seen(1));
    expect(game.store.forReplays(id)?.analysis?.touches).toHaveLength(3);
    game.store.deleteMatch(id);
    game.store.keepAnalysis(id, seen(3));
    expect(game.store.forReplays(id)).toBeNull();
  });

  test("two local matches with the same key are told apart", () => {
    const game = new Game();
    game.full("A", 0, { guid: null }).wait(2 * HOUR).full("A", 0, { guid: null });
    const keys = game.store.matches({}, 10).matches.map(({ id }) => game.store.forReplays(id)?.match);
    expect(keys).toHaveLength(2);
    expect(keys[0]?.key).not.toBe(keys[1]?.key);
    expect(keys[0]?.guid).toBeNull();
  });
});
