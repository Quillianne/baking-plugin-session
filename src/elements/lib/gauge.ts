/**
 * The boost gauge of the game and what goes around it. Units are pixels of a
 * screen of 1920 × 1080, from the middle of the gauge, with the size of the
 * interface that the game has by default.
 */

import { path, s } from "./svg.ts";

/** Ends at the bottom right corner of the screen, so that an overlay is easy to put in place. */
export const BOX = { x: -456, y: -170, width: 626, height: 333 };

/** The gauge is wider at the top: a circle slightly higher goes around it better. */
export const MIDDLE = -8;

/** Angles are in degrees, clockwise from the top. */
export function point(radius: number, angle: number, middle = MIDDLE): [number, number] {
  const turn = (angle * Math.PI) / 180;
  return [radius * Math.sin(turn), middle - radius * Math.cos(turn)];
}

/** A part of a ring. */
export function wedge(inner: number, outer: number, from: number, to: number, attributes: Record<string, string | number>, middle = MIDDLE): SVGElement {
  const large = to - from > 180 ? 1 : 0;
  const d = path(
    "M", ...point(outer, from, middle), "A", outer, outer, 0, large, 1, ...point(outer, to, middle),
    "L", ...point(inner, to, middle), "A", inner, inner, 0, large, 0, ...point(inner, from, middle), "Z",
  );
  return s("path", { d, ...attributes });
}

/** Where a line of this height must end to stay on the left of a circle. */
export function leftOf(radius: number, top: number, height: number): number {
  const bottom = top + height;
  const nearest = Math.min(Math.max(MIDDLE, top), bottom);
  return -Math.sqrt(Math.max(0, radius ** 2 - (nearest - MIDDLE) ** 2));
}

/** A faint gauge, to place the element in the editor. The game draws the real one. */
export function guide(): SVGElement {
  const marks = [180, 225, 270, 315, 360, 405].map((angle) => {
    const [x1, y1] = point(94, angle, -2);
    const [x2, y2] = point(114 + (angle - 180) / 7.5, angle, -2);
    return s("line", { x1, y1, x2, y2, stroke: "#fff", "stroke-width": 1.5 });
  });
  const widths = Array.from({ length: 45 }, (_, index) => {
    const from = 180 + index * 5;
    return wedge(97, 110 + index * 0.67, from + 0.8, from + 4.2, { fill: "#ffb020" }, -2);
  });
  return s(
    "g",
    { class: "guide", opacity: 0.45 },
    wedge(93, 94.5, 180, 405, { fill: "#fff" }, -2),
    ...widths,
    ...marks,
    s("text", { y: 10, "font-size": 24, "text-anchor": "middle" }, "BOOST"),
  );
}
