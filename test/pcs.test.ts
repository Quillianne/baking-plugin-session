import { describe, expect, test } from "vitest";
import { Accounts } from "../src/logic/accounts.ts";
import { Game, player } from "./game.ts";

/** Someone else, on their PC, against the same opponents. */
const THEIRS = { localPlayer: 1, players: [player(1, "Brother", 0, "Steam|900|0"), player(5, "Foe", 1)] };

function twoPcs(choice?: { record: boolean; mine: boolean }) {
  const here = new Game();
  const there = new Game(undefined, "pc-1", here);
  here.store.configurePc("pc-1", { name: "BROTHER", ...choice, chosen: choice !== undefined });
  return { here, there, store: here.store };
}

test("records nothing from another PC until the user says so", () => {
  const { there, store } = twoPcs();
  there.full("A", 0, THEIRS);
  expect(store.matches({}, 10).matches).toEqual([]);
  expect(store.accounts()).toEqual([]);
});

test("the matches of someone else are kept, but are not mine", () => {
  const { here, there, store } = twoPcs({ record: true, mine: false });
  here.full("A", 0);
  there.full("B", 1, THEIRS);
  expect(store.matches({}, 10).matches).toMatchObject([
    { pc: "BROTHER", team: null, result: null, counted: false },
    { pc: null, result: "win", counted: true },
  ]);
  expect(store.numbers({}).numbers).toMatchObject({ matches: 1, wins: 1 });
  expect(store.accounts()).toEqual([{ id: "Steam|100|0", name: "Me", matches: 1 }]);
});

test("the matches that I play on another PC count", () => {
  const { there, store } = twoPcs({ record: true, mine: true });
  there.full("A", 0);
  expect(store.numbers({}).numbers).toMatchObject({ matches: 1, wins: 1, goals: 1 });
});

test("follows two matches at the same time", () => {
  const { here, there, store } = twoPcs({ record: true, mine: false });
  here.open("A").kickOff().play(10);
  there.open("B", THEIRS).kickOff().play(10);
  here.play(10).goal(1).end(0);
  there.play(10).goal(5).end(1);
  expect(store.matches({}, 10).matches.map(({ ending, score }) => [ending, score.blue, score.orange])).toEqual([
    ["finished", 0, 1], ["finished", 1, 0],
  ]);
});

describe("a match seen by two PCs is recorded once", () => {
  /** The same match: the other PC is the one of the mate. */
  const SAME = { localPlayer: 2 };

  test.each(["here", "there"] as const)("the first to show it is %s", (first) => {
    const { here, there, store } = twoPcs({ record: true, mine: false });
    const both = first === "here" ? [here, there] : [there, here];
    for (const game of both) game.open("A", game === there ? SAME : {});
    for (const game of both) game.kickOff().play(100).goal(1);
    for (const game of both) game.play(200).end(0).leave();
    expect(store.matches({}, 10).matches).toHaveLength(1);
    expect(here.last).toMatchObject({ pc: null, result: "win", me: { goals: 1 }, players: { length: 4 } });
    expect(here.last?.goals.map(({ mine }) => mine)).toEqual([true]);
  });

  test("even if it goes on there after I left", () => {
    const { here, there, store } = twoPcs({ record: true, mine: false });
    for (const game of [here, there]) game.open("A", game === there ? SAME : {}).kickOff().play(30);
    here.leave();
    there.now = here.now;
    there.play(100).end(1).leave();
    expect(store.matches({}, 10).matches).toMatchObject([{ ending: "left", pc: null }]);
  });

  test("even if the plugin starts again", () => {
    const { here, there, store } = twoPcs({ record: true, mine: false });
    for (const game of [here, there]) game.open("A", game === there ? SAME : {}).kickOff().play(30);
    for (const game of [there, here]) game.restart();
    for (const game of [there, here]) game.state().play(30).end(0).leave();
    expect(store.matches({}, 10).matches).toMatchObject([{ ending: "finished", result: "win", pc: null }]);
  });
});

test("the choice can be made during a match", () => {
  const { there, store } = twoPcs();
  there.open("A").kickOff().play(100).goal(1);
  store.configurePc("pc-1", { record: true, mine: true });
  there.recorder.configured(there.now);
  there.play(200).end(0);
  expect(there.last).toMatchObject({ result: "win", seconds: 300, me: { goals: 1 }, goals: { length: 1 } });
  there.leave().open("B").kickOff().play(10);
  store.configurePc("pc-1", { record: false });
  there.recorder.configured(there.now);
  there.play(200).end(0);
  expect(there.last).toMatchObject({ result: null, ending: "interrupted" });
});

test("the matches of someone else do not make my session last", () => {
  const { here, there, store } = twoPcs({ record: true, mine: false });
  here.full("A", 0);
  there.now = here.now;
  const hours = 3_600_000;
  there.wait(3 * hours).full("B", 0, THEIRS).wait(2 * hours);
  expect(store.current(there.now).session).toBeNull();
});

test("a new session takes all the matches under way", () => {
  const { here, there, store } = twoPcs({ record: true, mine: false });
  here.full("A", 0);
  here.open("B").kickOff().play(10);
  there.now = here.now;
  there.open("C", THEIRS).kickOff().play(10);
  store.startSession(here.now);
  here.end(0);
  there.end(0);
  const { session } = store.current(here.now);
  expect(store.matches({ session: session?.id }, 10).matches).toHaveLength(2);
});

test("an account that is not mine leaves my numbers, not the history", () => {
  const { here, store } = twoPcs();
  here.full("A", 0);
  // What happened when BakingCore followed the PC of someone else.
  here.full("B", 0, THEIRS);
  store.setResult(here.last?.id as number, "loss");
  expect(store.numbers({}).numbers.matches).toBe(2);
  store.removeAccount("Steam|900|0");
  expect(store.numbers({}).numbers).toMatchObject({ matches: 1, wins: 1, losses: 0 });
  expect(here.last).toMatchObject({ team: null, result: null, corrected: false, me: null, score: { blue: 1 } });
  expect(here.last?.goals.map(({ mine }) => mine)).toEqual([false]);
  expect(store.accounts().map(({ name }) => name)).toEqual(["Me"]);
});

const account = (id: string, name: string | null = null) => ({ id, name });

test("an account removed in BakingCore leaves my numbers, and comes back with them", () => {
  const { here, store } = twoPcs();
  here.full("A", 0);
  here.full("B", 0, THEIRS);
  expect(store.follow({ mine: [account("Steam|100")], removed: [account("steam|900")] })).toBe(true);
  expect(store.numbers({}).numbers.matches).toBe(1);
  // They play here again.
  here.full("C", 0, THEIRS);
  expect(here.last).toMatchObject({ team: null, me: null });
  expect(store.accounts().map(({ name }) => name)).toEqual(["Me"]);

  const back = { mine: [account("Steam|100"), account("steam|900")], removed: [] };
  expect(store.follow(back)).toBe(true);
  expect(store.numbers({}).numbers).toMatchObject({ matches: 3, wins: 3 });
  expect(here.last?.goals.map(({ mine }) => mine)).toEqual([true]);
  expect(store.follow(back)).toBe(false);
});

test("gives BakingCore the accounts that only this plugin knows, once", () => {
  const { here, store } = twoPcs();
  here.full("A", 0);
  store.addAccount("Epic|1|1");
  const given: unknown[] = [];
  const accounts = new Accounts(store, async (account) => given.push(account));
  accounts.share();
  expect(given).toEqual([]);
  expect(accounts.areKept).toBe(false);
  accounts.receive({ mine: [], removed: [] });
  accounts.share();
  expect(given).toEqual([{ id: "Steam|100|0", name: "Me" }]);
  // One that BakingCore does not take stays here.
  expect(store.isMine("Steam|100|0")).toBe(true);
  accounts.receive({ mine: [], removed: [account("Steam|100")] });
  expect(given).toHaveLength(1);
  expect(store.isMine("Steam|100|0")).toBe(false);
});
