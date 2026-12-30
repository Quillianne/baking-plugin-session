// @vitest-environment happy-dom
import type { ElementContext, ElementDefinition, Settings } from "@bakingcore/overlay-elements";
import { expect, test, vi } from "vitest";
import type { Current } from "../contract/index.d.ts";
import manifest from "../baking.json" with { type: "json" };
import type { Match, Phase, Player } from "@bakingcore/sdk";
import boostRecord from "../src/elements/boost-record.ts";
import boost from "../src/elements/boost.ts";
import { example } from "../src/elements/lib/example.ts";
import numbers from "../src/elements/numbers.ts";
import results from "../src/elements/results.ts";

/** Mounts an element as the overlay editor does. */
async function show<S extends Settings>(
  element: ElementDefinition<S>,
  changes: Record<string, unknown> = {},
  current: Current | null = example,
  more: Record<string, unknown> = {},
) {
  const defaults = Object.entries(element.props ?? {}).map(([name, setting]) => [name, setting.default]);
  const root = document.createElement("div").attachShadow({ mode: "open" });
  const watchers = new Map<string, (value: never) => void>();
  const context = {
    props: { ...Object.fromEntries(defaults), ...changes },
    language: "fr",
    preview: false,
    signal: new AbortController().signal,
    watch: (item: string, listener: (value: never) => void) => watchers.set(item, listener),
    call: async () => ({ numbers: { ...example.numbers, wins: 600, losses: 400 }, streak: null }),
    ...more,
  };
  const handle = await element.mount(root, context as unknown as ElementContext<S>);
  if (current) watchers.get("baking.session@1/current")?.(current as never);
  await new Promise((resolve) => setTimeout(resolve));
  const texts = (selector: string) =>
    [...root.querySelectorAll(selector)].map((node) => node.textContent?.replaceAll("\u202f", " "));
  return { root, texts, handle, props: context.props };
}

test("shows the numbers of the session", async () => {
  const { texts } = await show(numbers, { cells: ["record", "winRate", "streak", "goals", "savesPerMatch"] });
  expect(texts(".value")).toEqual(["6 – 3", "67 %", "3 V", "11", "1,8"].map((x) => expect.stringMatching(x.replace(" %", "\\s%"))));
  expect(texts(".title")[0]).toBe("Bilan");
});

test("shows the numbers of all matches", async () => {
  const { texts } = await show(numbers, { over: "always", titles: false });
  expect(texts(".value")).toEqual(["600 – 400", expect.stringMatching(/^60\s%$/), "–"]);
  expect(texts(".title")).toEqual([]);
});

test("shows nothing before the first message", async () => {
  expect((await show(numbers, {}, null)).texts(".cell")).toEqual([]);
  expect((await show(results, {}, null)).texts(".result")).toEqual([]);
});

test("shows the last results, the most recent at the end", async () => {
  const { texts, handle, props } = await show(results, { count: 4 });
  expect(texts(".result")).toEqual(["D", "V", "V", "V"]);
  handle?.update?.({ ...props, count: 2, letters: false, newest: "left" } as never);
  expect(texts(".result")).toEqual(["", ""]);
});

test("keeps a place for the next matches", async () => {
  const recent = example.recent.slice(0, 1);
  const current = { ...example, playlists: example.playlists.map((one) => ({ ...one, recent })) };
  expect((await show(results, { count: 3 }, current)).texts(".result")).toEqual(["", "", "V"]);
  expect((await show(results, { count: 3, empty: false }, current)).texts(".result")).toEqual(["V"]);
});

/** Three modes, where the one being played is casual 2v2. */
const several: Current = {
  ...example,
  playlist: 2,
  playlists: [
    { ...example, playlist: 11, numbers: { ...example.numbers, wins: 5, losses: 1 } },
    { playlist: 2, numbers: { ...example.numbers, wins: 1, losses: 2 }, streak: { result: "loss", count: 2 }, recent: example.recent.slice(3, 4) },
  ],
};

test("counts the mode being played, all of them or a given one", async () => {
  const count = async (mode?: string) =>
    (await show(numbers, { cells: ["record", "streak"], ...(mode && { mode }) }, several)).texts(".value");
  expect(await count()).toEqual(["1 – 2", "2 D"]);
  expect(await count("all")).toEqual(["6 – 3", "3 V"]);
  expect(await count("playlist-11")).toEqual(["5 – 1", "3 V"]);
  // Not played in this session.
  expect(await count("playlist-13")).toEqual(["0 – 0", "–"]);

  expect((await show(results, { empty: false }, several)).texts(".result")).toEqual(["D"]);
  expect((await show(results, { empty: false, mode: "all" }, several)).texts(".result")).toHaveLength(8);

  const { context } = inMatch();
  expect((await show(boost, {}, several, context)).texts(".record")).toEqual(["1V2D−2"]);
  expect((await show(boost, { mode: "all" }, several, context)).texts(".record")).toEqual(["6V3D+3"]);
});

test("asks for the whole history of the mode that counts", async () => {
  const asked: unknown[] = [];
  const call = async (_: string, filter: unknown) => {
    asked.push(filter);
    return { numbers: example.numbers, streak: null };
  };
  const { handle, props } = await show(numbers, { over: "always" }, several, { call });
  handle?.update?.({ ...props, mode: "all" } as never);
  handle?.update?.({ ...props, mode: "playlist-11" } as never);
  expect(asked).toEqual([{ playlist: 2 }, null, { playlist: 11 }]);
});

/** A match of two against two, where the user is the second of the orange team. */
function inMatch(changes: Partial<Match> = {}) {
  const people = [["Falcon", 0], ["Ember", 0], ["Quasar", 1], ["Me", 1]] as const;
  const players = people.map(([name, team], index) => ({
    shortcut: index + 1, id: name === "Ember" ? "Unknown|0|0" : `Steam|50${index}|0`, name, team,
  })) as unknown as Player[];
  let match = {
    key: "A", phase: "countdown" as Phase, perspective: "player", localPlayer: 4, players, savedReplay: null, target: null,
    teams: [{ number: 0, primaryColor: "#0000ff" }, { number: 1, primaryColor: "#ff8800" }], ...changes,
  } as unknown as Match;
  let send: (state: { match: Match | null }) => void;
  const asked: string[] = [];
  return {
    asked,
    match,
    become(next: Partial<Match> | null) {
      if (next) match = { ...match, ...next };
      send({ match: next && match });
    },
    context: {
      game: { onState: (listener: typeof send) => { send = listener; listener({ match }); } },
      call: async (_: string, { id }: { id: string }) => {
        asked.push(id);
        return id === "Steam|502|0" ? { together: { matches: 4 }, against: { matches: 1 } } : null;
      },
    },
  };
}

test("shows the session and the players around the boost, teammates first", async () => {
  const { context, asked } = inMatch();
  const { texts, root, handle, props } = await show(boost, {}, example, context);
  expect(texts(".record")).toEqual(["6V3D+3"]);
  // One mark for each match, the oldest first.
  expect([...root.querySelectorAll(".win, .loss")].map((mark) => mark.classList[1])).toEqual(
    example.recent.map(({ result }) => result).reverse(),
  );
  expect(texts(".name")).toEqual(["Quasar", "Falcon", "Ember"]);
  // Nothing is known of a bot, and nobody asks.
  expect(texts(".met")).toEqual(["avec 4contre 1", "nouveau", ""]);
  expect(asked).toEqual(["Steam|502|0", "Steam|500|0"]);
  for (const theme of ["classic", "slant"]) {
    handle?.update?.({ ...props, theme, streak: false } as never);
    expect(texts(".met")).toEqual(["avec 4contre 1", "nouveau", ""]);
    expect(texts(".win")[0]).toMatch(/^6/);
    expect(texts(".streak")).toEqual([]);
  }
});

test("shows the session alone around the boost", async () => {
  const { context, asked } = inMatch();
  const { texts } = await show(boostRecord, {}, example, context);
  expect(texts(".record")).toEqual(["6V3D+3"]);
  expect(texts(".name")).toEqual([]);
  expect(asked).toEqual([]);
});

test("is only there while the user drives", async () => {
  const { context, become } = inMatch();
  const { texts } = await show(boost, {}, example, context);
  const seen = (next: Partial<Match> | null) => {
    become(next);
    return texts(".record").length > 0;
  };
  expect(seen({ phase: "playing" })).toBe(true);
  expect(seen({ phase: "goalReplay" })).toBe(false);
  expect(seen({ phase: "countdown" })).toBe(true);
  expect(seen({ phase: "ended" })).toBe(false);
  expect(seen(null)).toBe(false);
  expect(seen({ phase: "playing", perspective: "spectator", localPlayer: null })).toBe(false);
});

test("shows the session in freeplay, where nobody else is", async () => {
  const { players } = inMatch().match;
  const alone = { guid: null, playlist: 9, perspective: "unknown", localPlayer: null, players: players.slice(3) } as const;
  const { context, become, asked } = inMatch({ ...alone, phase: "waiting" });
  const { texts } = await show(boost, {}, example, context);
  const seen = (next: Partial<Match>) => {
    become({ ...alone, phase: "playing", ...next });
    return texts(".record").length > 0;
  };
  expect(texts(".record")).toEqual(["6V3D+3"]);
  expect(texts(".name")).toEqual([]);
  expect(asked).toEqual([]);
  expect(seen({})).toBe(true);
  expect(seen({ phase: "goal" })).toBe(true);
  // The game does not always tell the playlist.
  expect(seen({ playlist: null })).toBe(true);
  expect(seen({ perspective: "spectator" })).toBe(false);
  // Someone who watches a match online, with one player so far.
  expect(seen({ playlist: null, guid: "A" })).toBe(false);
  expect(seen({ playlist: 6, guid: "A" })).toBe(false);
  // Nothing tells which one is the user.
  expect(seen({ players })).toBe(false);
});

test("can show the players at kickoffs only", async () => {
  vi.useFakeTimers({ toFake: ["performance"] });
  try {
    vi.advanceTimersByTime(60_000);
    const { context, become } = inMatch();
    const { texts } = await show(boost, { when: "kickoff" }, example, context);
    const count = (next: Partial<Match>) => {
      become(next);
      return texts(".name").length;
    };
    expect(count({ phase: "playing" })).toBe(3);
    vi.advanceTimersByTime(6_000);
    expect(count({})).toBe(0);
    expect(count({ phase: "countdown" })).toBe(3);
  } finally {
    vi.useRealTimers();
  }
});

test("the manifest names each element", () => {
  expect(manifest.extends.flatMap(({ entry }) => entry.module ?? [])).toEqual(["elements/numbers.js", "elements/results.js", "elements/boost.js", "elements/boost-record.js"]);
});
