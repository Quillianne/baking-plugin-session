import { expect, test } from "vitest";
import type { MatchSummary } from "../contract/index.d.ts";
import type { History } from "../src/panel/history.svelte.ts";
import { missingReplays } from "../src/panel/missing.ts";

const NOW = 100 * 24 * 60 * 60 * 1000;
const match = (id: number, changes: Partial<MatchSummary> = {}) =>
  ({ id, online: true, me: {}, endedAt: NOW - id, ...changes }) as MatchSummary;

/** `status` says what the Replays plugin finds for a match. */
function history(matches: MatchSummary[], status: (id: number) => string | null): Pick<History, "call" | "replays"> {
  return {
    call: async (name: string, input: { id: number }) =>
      name === "matches" ? { matches, more: false } : { source: "local", match: { key: String(input.id) } },
    replays: async (_: string, { match }: { match: { key: string } }) => {
      const found = status(Number(match.key));
      return { value: found && { status: found, replays: [] }, problem: found ? null : "offline" };
    },
  } as unknown as Pick<History, "call" | "replays">;
}
const ids = async (...given: Parameters<typeof history>) =>
  (await missingReplays(history(...given), NOW)).map(({ id }) => id);

test("lists the matches without a replay, not the doubtful or unknown ones", async () => {
  const status = [null, "none", "found", "unsure", "none"];
  expect(await ids([0, 1, 2, 3, 4].map((id) => match(id)), (id) => status[id] ?? null)).toEqual([1, 4]);
});

test("leaves out what the game does not keep", async () => {
  const matches = [
    match(1, { online: false }),
    match(2, { me: null }),
    match(3, { endedAt: NOW - 31 * 24 * 60 * 60 * 1000 }),
    ...Array.from({ length: 25 }, (_, index) => match(index + 10)),
  ];
  const missing = await ids(matches, () => "none");
  expect(missing).toHaveLength(20);
  expect(missing[0]).toBe(10);
});
