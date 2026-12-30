/** How the session looks around the boost gauge. */

import type { Result } from "../../../contract/index.d.ts";
import type { Text } from "@bakingcore/overlay-elements";
import { BOX, leftOf, MIDDLE, point, wedge } from "./gauge.ts";
import { t } from "./look.ts";
import { path, s } from "./svg.ts";

export interface Line {
  name: string;
  /** Colour of the team. */
  color: string;
  /** Matches together and against. Undefined when it is not known. */
  met?: { with: number; against: number } | undefined;
}

export interface Shown {
  wins: number;
  losses: number;
  /** Such as `+3`, or undefined when the user hides it. */
  streak: string | undefined;
  /** Of the session, the oldest first. */
  results: Result[];
  lines: Line[];
  say: (text: Text) => string;
}

export interface BoostTheme {
  name: { en: string; fr: string };
  /** Of the two files of its font. */
  font: "chakra" | "barlow";
  draw(shown: Shown): SVGElement[];
}

const words = {
  win: t("W", "V"),
  loss: t("L", "D"),
  wins: t("WINS", "VICTOIRES"),
  losses: t("LOSSES", "DÉFAITES"),
  streak: t("STREAK", "D’AFFILÉE"),
  with: t("with", "avec"),
  against: t("vs", "contre"),
  unknown: t("new", "nouveau"),
};

const WIN = "var(--win)";
const LOSS = "var(--loss)";
const TEXT = "var(--text)";
const BACK = "var(--background)";

/** A text whose middle is at this height. */
const text = (x: number, y: number, size: number, content: (Node | string)[], attributes: Record<string, string | number> = {}) =>
  s("text", { x, y: y + size * 0.35, "font-size": size, fill: TEXT, ...attributes }, ...content);

const END = { "text-anchor": "end" };
const CENTER = { "text-anchor": "middle" };

/** Followed by the counts: it is shortened to leave them their place, once on the page. */
const nameOf = (x: number, y: number, size: number, name: string) => text(x, y, size, [name], { class: "name" });

function counts({ met }: Line, say: Shown["say"]): Node[] {
  if (!met) return [];
  if (met.with + met.against === 0) return [s("tspan", { opacity: 0.6 }, say(words.unknown))];
  const part = (label: Text, count: number, dx: number) =>
    s("tspan", { dx, opacity: count === 0 ? 0.45 : 1 }, `${say(label)} ${count}`);
  return [part(words.with, met.with, 0), part(words.against, met.against, 8)];
}

/** With four players in each team, lines are smaller so that all fit. */
const scaleOf = (lines: Line[]) => (lines.length > 5 ? 0.8 : 1);

const slanted = (right: number, top: number, width: number, height: number) => {
  const lean = height * 0.36;
  return path("M", right - width, top, "H", right, "L", right - lean, top + height, "H", right - width - lean, "Z");
};

export const boostThemes = {
  /** One mark for each match, as a second gauge. */
  dial: {
    name: t("Dial", "Cadran"),
    font: "chakra",
    draw({ wins, losses, streak, results, lines, say }) {
      const PLACES = 20;
      const each = 160 / PLACES;
      const last = results.slice(-PLACES);
      const marks = Array.from({ length: PLACES }, (_, index) => {
        const result = last[index];
        const from = 190 + index * each;
        return wedge(141, result ? 154 : 149, from + 0.9, from + each - 0.9, {
          class: result ? `mark ${result}` : "mark",
          fill: result === "win" ? WIN : result === "loss" ? LOSS : TEXT,
          opacity: result ? 1 : 0.28,
        });
      });
      const k = scaleOf(lines);
      const height = 25 * k;
      const step = height + 3;
      const top = MIDDLE - (48 + lines.length * step) / 2;
      const right = leftOf(170, top, 42) - 6;
      const small = (label: Text) => s("tspan", { "font-size": 15, dx: 3 }, say(label));
      const record = [
        s("tspan", { fill: WIN }, String(wins)), small(words.win),
        s("tspan", { fill: LOSS, dx: 12 }, String(losses)), small(words.loss),
        ...(streak === undefined ? [] : [s("tspan", { dx: 12 }, streak)]),
      ];
      return [
        ...marks,
        wedge(157.5, 159, 190, 350, { fill: TEXT, opacity: 0.75 }),
        text(right, top + 21, 34, record, { ...END, class: "record", "font-weight": 700 }),
        ...lines.flatMap((line, index) => {
          const y = top + 48 + index * step;
          const x = leftOf(170, y, height);
          const middle = y + height / 2;
          return [
            s("rect", { x: x - 226, y, width: 218, height, fill: BACK, "fill-opacity": 0.6 }),
            s("path", {
              d: path("M", x - 226, y + height, "H", x - 8, "L", x, y + height - 8, "V", y),
              fill: "none", stroke: TEXT, "stroke-opacity": 0.55, "stroke-width": 1.3,
            }),
            s("rect", { x: x - 226, y, width: 3, height, fill: line.color }),
            nameOf(x - 216, middle, 16 * k, line.name),
            text(x - 14, middle, 14 * k, counts(line, say), { ...END, class: "met" }),
          ];
        }),
      ];
    },
  },

  /** A dark band against the gauge. */
  classic: {
    name: t("Classic", "Classique"),
    font: "barlow",
    draw({ wins, losses, streak, lines, say }) {
      const cells: [string, string, string][] = [
        [`${wins} ${say(words.win)}`, WIN, "win"],
        [`${losses} ${say(words.loss)}`, LOSS, "loss"],
        ...(streak === undefined ? [] : [[streak, TEXT, "streak"] as [string, string, string]]),
      ];
      const each = 38;
      const first = 274 + (cells.length * each) / 2;
      const k = scaleOf(lines);
      const height = 28 * k;
      const step = height + 4;
      const top = MIDDLE - (lines.length * step - 4) / 2;
      return [
        ...cells.flatMap(([value, color, name], index) => {
          const to = first - index * each - 1;
          const from = to - each + 2;
          const [x, y] = point(166.5, (from + to) / 2);
          return [
            wedge(143, 186, from, to, { fill: BACK }),
            wedge(143, 147, from, to, { fill: color }),
            text(x, y, value.length > 3 ? 18 : 20, [value], { ...CENTER, class: name, "font-weight": 700 }),
          ];
        }),
        ...lines.flatMap((line, index) => {
          const y = top + index * step;
          const x = leftOf(194, y, height);
          const middle = y + height / 2;
          return [
            s("rect", { x: x - 226, y, width: 226, height, rx: 7, fill: BACK }),
            s("circle", { cx: x - 213, cy: middle, r: 4, fill: line.color }),
            nameOf(x - 202, middle, 16 * k, line.name),
            text(x - 11, middle, 14 * k, counts(line, say), { ...END, class: "met" }),
          ];
        }),
      ];
    },
  },

  /** Leaning plates, one under the other. */
  slant: {
    name: t("Slant", "Biseau"),
    font: "chakra",
    draw({ wins, losses, streak, lines, say }) {
      const dark = (color: string) => `color-mix(in srgb, ${color} 62%, #0a1016)`;
      const rows: [Text, string, string, string][] = [
        [words.wins, String(wins), dark(WIN), "win"],
        [words.losses, String(losses), dark(LOSS), "loss"],
        ...(streak === undefined ? [] : [[words.streak, streak, BACK, "streak"] as [Text, string, string, string]]),
      ];
      const k = scaleOf(lines);
      const height = 24 * k;
      const step = height + 3;
      const top = MIDDLE - (rows.length * 34 + lines.length * step) / 2;
      const plate = (right: number, y: number, width: number, tall: number, fill: string) => {
        const d = slanted(right, y, width, tall);
        const lean = tall * 0.36;
        return [
          s("path", { d, style: `fill: ${fill}` }),
          s("path", { d, fill: "url(#shine)" }),
          s("path", {
            d: path("M", right - width, y + 0.7, "H", right, "M", right - width - lean, y + tall - 0.7, "H", right - lean),
            stroke: "#fff", "stroke-opacity": 0.5, "stroke-width": 1.4,
          }),
        ];
      };
      return [
        s("linearGradient", { id: "shine", x1: 0, y1: 0, x2: 0, y2: 1 },
          s("stop", { offset: 0, "stop-color": "#fff", "stop-opacity": 0.22 }),
          s("stop", { offset: 0.6, "stop-color": "#fff", "stop-opacity": 0 })),
        ...rows.flatMap(([label, value, fill, name], index) => {
          const y = top + index * 34;
          const x = leftOf(147, y, 31);
          return [
            ...plate(x + 4, y, 158, 31, fill),
            text(x - 150, y + 15.5, 16, [say(label)]),
            text(x - 16, y + 15.5, 23, [value], { ...END, class: name, "font-weight": 700 }),
          ];
        }),
        ...lines.flatMap((line, index) => {
          const y = top + rows.length * 34 + 3 + index * step;
          const x = leftOf(147, y, height);
          const middle = y + height / 2;
          return [
            ...plate(x + 2, y, 232, height, BACK),
            s("path", { d: slanted(x - 224, y, 6, height), fill: line.color }),
            nameOf(x - 222, middle, 14.5 * k, line.name.toUpperCase()),
            text(x - 18, middle, 13.5 * k, counts(line, say), { ...END, class: "met" }),
          ];
        }),
      ];
    },
  },
} satisfies Record<string, BoostTheme>;

export type BoostThemeName = keyof typeof boostThemes;

export const VIEW = `${BOX.x} ${BOX.y} ${BOX.width} ${BOX.height}`;
