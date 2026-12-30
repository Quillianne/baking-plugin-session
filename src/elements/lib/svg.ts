/** What the elements drawn as pictures need. */

type Child = Node | string;

/** `textContent` for texts: names of players are never read as code. */
export function s(name: string, attributes: Record<string, string | number> = {}, ...children: Child[]): SVGElement {
  const node = document.createElementNS("http://www.w3.org/2000/svg", name);
  for (const [key, value] of Object.entries(attributes)) {
    node.setAttribute(key, typeof value === "number" ? String(round(value)) : value);
  }
  node.append(...children);
  return node;
}

export const round = (value: number) => Math.round(value * 100) / 100;

/** A path from commands and numbers. */
export const path = (...parts: (string | number)[]) =>
  parts.map((part) => (typeof part === "number" ? round(part) : part)).join(" ");

const GAP = 10;

/** Shortens a text already on the page until it ends before the next one. */
export function shorten(node: SVGElement, next: SVGElement): void {
  const text = node as SVGTextElement;
  // Tests have nothing to measure with.
  if (typeof text.getComputedTextLength !== "function") return;
  const end = next.textContent ? (next as SVGTextElement).getBBox().x : Number(next.getAttribute("x"));
  const room = end - GAP - Number(text.getAttribute("x"));
  const letters = [...(text.textContent ?? "")];
  while (letters.length > 1 && text.getComputedTextLength() > room) {
    letters.pop();
    text.textContent = `${letters.join("").trimEnd()}…`;
  }
}
