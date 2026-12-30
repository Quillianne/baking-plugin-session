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

/** Shortens a text already on the page until it fits. */
export function shorten(node: SVGElement, width: number): void {
  const text = node as SVGTextElement;
  // Tests have no text to measure.
  if (typeof text.getComputedTextLength !== "function") return;
  const letters = [...(text.textContent ?? "")];
  while (letters.length > 1 && text.getComputedTextLength() > width) {
    letters.pop();
    text.textContent = `${letters.join("").trimEnd()}…`;
  }
}
