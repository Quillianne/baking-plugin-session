/** The keys for the Stream Deck plugin, whose contract explains what each one can show. */

import type { Current, KeyLook } from "../../contract/index.d.ts";

const t = (en: string, fr: string) => ({ en, fr });
const SESSION = "Session";
const COLORS = { win: "#3fbf6a", loss: "#f0604d" };

export function keyLooks({ numbers, streak }: Current): Record<string, KeyLook> {
  const { wins, losses } = numbers;
  const decided = wins + losses;
  const count = streak?.count ?? 0;
  const s = count > 1 ? "s" : "";
  const results = {
    win: t(count > 1 ? `${count} wins` : "1 win", `${count} victoire${s}`),
    loss: t(count > 1 ? `${count} losses` : "1 loss", `${count} défaite${s}`),
  };
  return {
    streak: {
      title: streak ? results[streak.result] : "–",
      subtitle: t("Streak", "D’affilée"),
      ...(streak && { color: COLORS[streak.result] }),
    },
    record: { title: `${wins} - ${losses}`, subtitle: t("Record", "Bilan") },
    winRate: {
      title: decided === 0 ? "–" : `${Math.round((100 * wins) / decided)}%`,
      subtitle: t("Win rate", "Victoires"),
    },
    goals: { title: String(numbers.goals), subtitle: t("Goals", "Buts") },
    saves: { title: String(numbers.saves), subtitle: t("Saves", "Arrêts") },
    newSession: { title: t("New session", "Nouvelle session"), subtitle: SESSION },
  };
}
