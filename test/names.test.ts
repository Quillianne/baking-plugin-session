import { expect, test } from "vitest";
import { playlistName } from "../src/shared/names.ts";

test("names the modes as the game does", () => {
  expect(playlistName(2)).toEqual({ en: "Casual 2v2", fr: "Occasionnel 2c2" });
  expect(playlistName(53)).toEqual({ en: "Honor Duel", fr: "Duel d’honneur" });
  // A new one still shows.
  expect(playlistName(999)).toEqual({ en: "Mode 999", fr: "Mode 999" });
});
