/** Names of what the game only gives as numbers or file names. */

import type { Text } from "@bakingcore/overlay-elements";

const t = (en: string, fr: string) => ({ en, fr });

const PLAYLISTS: Record<number, Text> = {
  0: t("Offline", "Hors ligne"),
  1: t("Casual 1v1", "Détente 1c1"),
  2: t("Casual 2v2", "Détente 2c2"),
  3: t("Casual 3v3", "Détente 3c3"),
  4: t("Casual 4v4", "Détente 4c4"),
  6: t("Private match", "Match privé"),
  10: t("Ranked 1v1", "Classé 1c1"),
  11: t("Ranked 2v2", "Classé 2c2"),
  13: t("Ranked 3v3", "Classé 3c3"),
  22: t("Custom tournament", "Tournoi personnalisé"),
  27: t("Ranked Hoops", "Panier classé"),
  28: t("Ranked Rumble", "Rumble classé"),
  29: t("Ranked Dropshot", "Dropshot classé"),
  30: t("Ranked Snow Day", "Jour de neige classé"),
  34: t("Tournament", "Tournoi"),
};

export function playlistName(playlist: number | null): Text {
  if (playlist === null) return t("Unknown mode", "Mode inconnu");
  return PLAYLISTS[playlist] ?? t(`Mode ${playlist}`, `Mode ${playlist}`);
}

const ARENAS: Record<string, string> = {
  arc: "ARCtagon",
  arc_standard: "Starbase ARC",
  beach: "Salty Shores",
  chn_stadium: "Forbidden Temple",
  cs: "Champions Field",
  cs_hw: "Rivals Arena",
  eurostadium: "Mannfield",
  farm: "Farmstead",
  ff: "Estadio Vida",
  hoopsstadium: "Dunk House",
  music: "Neon Fields",
  neotokyo: "Neo Tokyo",
  neotokyo_standard: "Neo Tokyo",
  outlaw: "Deadeye Canyon",
  park: "Beckwith Park",
  shattershot: "Core 707",
  stadium: "DFH Stadium",
  street: "Sovereign Heights",
  throwbackstadium: "Throwback Stadium",
  trainstation: "Urban Central",
  underwater: "AquaDome",
  utopiastadium: "Utopia Coliseum",
  wasteland: "Wasteland",
  wasteland_s: "Wasteland",
  woods: "Drift Woods",
};

const MOODS: Record<string, Text> = {
  dawn: t("Dawn", "Aube"),
  day: t("Day", "Jour"),
  dusk: t("Dusk", "Crépuscule"),
  foggy: t("Stormy", "Orage"),
  night: t("Night", "Nuit"),
  rainy: t("Rainy", "Pluie"),
  snow: t("Snowy", "Neige"),
  snownight: t("Snowy", "Neige"),
  winter: t("Snowy", "Neige"),
};

/** `Park_Night_P` is Beckwith Park, at night. */
export function arenaName(arena: string, say: (text: Text) => string): string {
  const parts = arena.replace(/_p$/i, "").split("_");
  const mood = parts.find((part) => part.toLowerCase() in MOODS)?.toLowerCase();
  const place = parts.filter((part) => part.toLowerCase() !== mood);
  const name = ARENAS[place.join("_").toLowerCase()];
  // A new arena: better its raw name than nothing.
  if (!name) return arena ? parts.join(" ") : say(t("Unknown arena", "Arène inconnue"));
  return mood ? `${name} (${say(MOODS[mood] as Text)})` : name;
}
