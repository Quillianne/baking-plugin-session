/** Names of what the game only gives as numbers or file names. */

import type { Text } from "@bakingcore/overlay-elements";

const t = (en: string, fr: string) => ({ en, fr });

const PLAYLISTS: Record<number, Text> = {
  0: t("Offline", "Hors ligne"),
  1: t("Casual 1v1", "Occasionnel 1c1"),
  2: t("Casual 2v2", "Occasionnel 2c2"),
  3: t("Casual 3v3", "Occasionnel 3c3"),
  4: t("Casual 4v4", "Occasionnel 4c4"),
  6: t("Private match", "Match privé"),
  7: t("Season", "Saison"),
  8: t("Exhibition", "Exhibition"),
  10: t("Ranked 1v1", "Compétitif 1c1"),
  11: t("Ranked 2v2", "Compétitif 2c2"),
  13: t("Ranked 3v3", "Compétitif 3c3"),
  15: t("Snow Day", "Jour de neige"),
  17: t("Hoops", "Paniers"),
  18: t("Rumble", "Rumble"),
  22: t("Custom tournament", "Tournoi personnalisé"),
  23: t("Dropshot", "Dropshot"),
  24: t("Local match", "Match local"),
  27: t("Ranked Hoops", "Paniers compétitif"),
  28: t("Ranked Rumble", "Rumble compétitif"),
  29: t("Ranked Dropshot", "Dropshot compétitif"),
  30: t("Ranked Snow Day", "Jour de neige compétitif"),
  34: t("Tournament", "Tournoi"),
  37: t("Dropshot Rumble", "Dropshot Rumble"),
  38: t("Heatseeker", "Heatseeker"),
  41: t("Boomer Ball", "Boomer Ball"),
  43: t("Heatseeker 2v2", "Heatseeker 2c2"),
  44: t("Winter Breakaway", "Winter Breakaway"),
  46: t("Gridiron", "Gridiron"),
  47: t("Super Cube", "Super Cube"),
  48: t("Tactical Rumble", "Tactical Rumble"),
  49: t("Spring Loaded", "Spring Loaded"),
  50: t("Speed Demon", "Speed Demon"),
  52: t("Gotham City Rumble", "Gotham City Rumble"),
  // Asked from a player of the match before. No list has it, but its replays do.
  53: t("Honor Duel", "Duel d’honneur"),
  54: t("Knockout", "Knockout"),
  61: t("Ranked 4v4", "Compétitif 4c4"),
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
