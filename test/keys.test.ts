import { expect, test } from "vitest";
import manifest from "../baking.json" with { type: "json" };
import { example } from "../src/elements/lib/example.ts";
import { keyLooks } from "../src/logic/keys.ts";
import { Game } from "./game.ts";

test("shows the streak and the numbers of the session", () => {
  const { streak, record, winRate } = keyLooks(example);
  expect(streak?.title).toEqual({ en: "3 wins", fr: "3 victoires" });
  expect(record?.title).toBe("6 - 3");
  expect(winRate?.title).toBe("67%");
});

test("a new session has no streak yet", () => {
  const game = new Game();
  const { streak, winRate } = keyLooks(game.store.current(game.now));
  expect([streak?.title, winRate?.title]).toEqual(["–", "–"]);
});

test("each key of baking.json has a look", () => {
  const declared = manifest.extends.flatMap(({ entry }) =>
    "keys" in entry ? (entry.keys as { id: string }[]).map(({ id }) => id) : [],
  );
  expect(declared.sort()).toEqual(Object.keys(keyLooks(example)).sort());
});
