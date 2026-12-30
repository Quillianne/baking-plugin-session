import { Ajv } from "ajv";
import { expect, test } from "vitest";
import contract from "../contract/session.json" with { type: "json" };
import type { Functions } from "../contract/index.d.ts";
import { keyLooks } from "../src/logic/keys.ts";
import { Game } from "./game.ts";

const ajv = new Ajv({ strict: false });

function expectValid(schema: object, value: unknown): void {
  ajv.validate(schema, value);
  expect(ajv.errors ?? []).toEqual([]);
}

const outputs = contract.functions as Record<string, { output: object }>;
const output = (name: keyof Functions) => outputs[name]?.output as object;

test("everything that is shared follows the contract", () => {
  const game = new Game();
  expectValid(contract.data.current, game.store.current(game.now));
  game.full("A", 0).full("B", 1, { guid: null, playlist: null });
  game.full("C", 0, { perspective: "spectator", localPlayer: null });
  game.open("D").kickOff().play(5).leave();

  const { store } = game;
  expectValid(contract.data.current, store.current(game.now));
  expectValid(contract.data.keys, keyLooks(store.current(game.now)));
  expectValid(contract.data.settings, store.settings);
  expectValid(output("numbers"), store.numbers({}));
  expectValid(output("matches"), store.matches({}, 10));
  expectValid(output("sessions"), store.sessions(10));
  expectValid(output("players"), store.players("", 10, 0));
  expectValid(output("player"), store.player("Steam|500|0"));
  expectValid(output("player"), store.player("nobody"));
  expectValid(output("match"), store.match(99));
  const [last] = store.matches({}, 1).matches;
  const analysis = { touches: [[0.5, 0.5, 0] as [number, number, number]] };
  if (last) store.keepAnalysis(last.id, analysis);
  for (const { id } of store.matches({}, 10).matches) expectValid(output("forReplays"), store.forReplays(id));
  expectValid(output("forReplays"), store.forReplays(99));
  expectValid(output("accounts"), store.accounts());
  expectValid(contract.data.pcs, [store.pc("local"), store.pc("pc-1")]);
  for (const { id } of store.matches({}, 10).matches) expectValid(output("match"), store.match(id));
  for (const by of ["playlist", "arena", "teamSize", "day"] as const) {
    expectValid(output("groups"), store.groups(by, {}));
  }
});
