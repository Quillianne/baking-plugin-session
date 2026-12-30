// @vitest-environment happy-dom
import type { ElementContext, ElementDefinition, Settings } from "@bakingcore/overlay-elements";
import { expect, test } from "vitest";
import type { Current } from "../contract/index.d.ts";
import manifest from "../baking.json" with { type: "json" };
import { example } from "../src/elements/lib/example.ts";
import numbers from "../src/elements/numbers.ts";
import results from "../src/elements/results.ts";

/** Mounts an element as the overlay editor does. */
async function show<S extends Settings>(
  element: ElementDefinition<S>,
  changes: Record<string, unknown> = {},
  current: Current | null = example,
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
  const current = { ...example, recent: example.recent.slice(0, 1) };
  expect((await show(results, { count: 3 }, current)).texts(".result")).toEqual(["", "", "V"]);
  expect((await show(results, { count: 3, empty: false }, current)).texts(".result")).toEqual(["V"]);
});

test("the manifest names each element", () => {
  expect(manifest.extends.flatMap(({ entry }) => entry.module ?? [])).toEqual(["elements/numbers.js", "elements/results.js"]);
});
