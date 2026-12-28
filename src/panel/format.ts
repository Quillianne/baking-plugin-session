import type { Numbers } from "../../contract/index.d.ts";
import { language, t } from "./language.ts";

const formats = {
  whole: new Intl.NumberFormat(language, { maximumFractionDigits: 0 }),
  short: new Intl.NumberFormat(language, { maximumFractionDigits: 1 }),
  precise: new Intl.NumberFormat(language, { maximumFractionDigits: 2 }),
  percent: new Intl.NumberFormat(language, { style: "percent", maximumFractionDigits: 0 }),
  time: new Intl.DateTimeFormat(language, { timeStyle: "short" }),
  day: new Intl.DateTimeFormat(language, { weekday: "long", day: "numeric", month: "long" }),
  fullDay: new Intl.DateTimeFormat(language, { dateStyle: "long" }),
  shortDay: new Intl.DateTimeFormat(language, { day: "numeric", month: "short" }),
  month: new Intl.DateTimeFormat(language, { month: "short", year: "numeric" }),
};

export const whole = (value: number) => formats.whole.format(value);
export const time = (at: number) => formats.time.format(at);
export const shortDay = (at: number) => formats.shortDay.format(at);
export const month = (at: number) => formats.month.format(at);

/** Without the year when it is this one. */
export const day = (at: number) =>
  (new Date(at).getFullYear() === new Date().getFullYear() ? formats.day : formats.fullDay).format(at);

/** Large numbers do not need decimals. */
export function average(total: number, matches: number): string {
  if (matches === 0) return "–";
  const value = total / matches;
  return (value >= 100 ? formats.whole : value >= 10 ? formats.short : formats.precise).format(value);
}

export const share = (part: number, all: number) => (all === 0 ? "–" : formats.percent.format(part / all));

/** Matches without a result count for nothing here. */
export const winRate = ({ wins, losses }: Numbers) => share(wins, wins + losses);

export const clock = (seconds: number, overtime = false) =>
  `${overtime ? "+" : ""}${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, "0")}`;

export function duration(seconds: number): string {
  const minutes = Math.round(seconds / 60);
  const rest = String(minutes % 60).padStart(2, "0");
  return minutes < 60 ? `${minutes} min` : `${Math.floor(minutes / 60)} h ${rest}`;
}

export const speed = (value: number) => `${whole(value)} km/h`;

export const countMatches = (count: number) =>
  count === 1 ? t("oneMatch") : t("manyMatches", { n: whole(count) });
