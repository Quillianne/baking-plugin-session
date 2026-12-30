/** Which matches of the session an element counts. */

import { choice, type Text } from "@bakingcore/overlay-elements";
import type { Current, Numbers, Tally } from "../../../contract/index.d.ts";
import { playlistName } from "../../shared/names.ts";
import { t } from "./look.ts";

/** Those that can be chosen. The others still count as the one being played. */
const PLAYLISTS = [10, 11, 13, 61, 1, 2, 3, 4, 34, 22, 27, 28, 29, 30, 6] as const;

type Mode = "played" | "all" | `playlist-${(typeof PLAYLISTS)[number]}`;

const names: Record<Mode, Text> = {
  played: t("The mode I am playing", "Le mode auquel je joue"),
  all: t("All modes", "Tous les modes"),
  ...(Object.fromEntries(
    PLAYLISTS.map((playlist) => [`playlist-${playlist}`, playlistName(playlist)]),
  ) as Record<Exclude<Mode, "played" | "all">, Text>),
};

export const mode = choice("played", names, {
  label: t("Count", "Compter"),
  help: t(
    "The mode being played changes when a match begins, and stays until the next one. Nothing goes back to zero.",
    "Le mode auquel tu joues change au début d’un match, et reste jusqu’au suivant. Rien n’est remis à zéro.",
  ),
});

/** The playlist to count, or undefined for all of them. */
export function playlistOf(mode: Mode, current: Current): number | null | undefined {
  if (mode === "all") return undefined;
  return mode === "played" ? current.playlist : Number(mode.slice("playlist-".length));
}

const NOTHING: Numbers = {
  matches: 0, wins: 0, losses: 0, score: 0, goals: 0, assists: 0, saves: 0, shots: 0, demos: 0,
  touches: 0, mvps: 0, overtimes: 0, goalsFor: 0, goalsAgainst: 0, seconds: 0, fastestGoal: null,
};

/** The part of the session that counts. */
export function tallyOf(mode: Mode, current: Current): Tally {
  const wanted = playlistOf(mode, current);
  if (wanted === undefined) return current;
  return current.playlists.find(({ playlist }) => playlist === wanted) ?? { numbers: NOTHING, streak: null, recent: [] };
}
