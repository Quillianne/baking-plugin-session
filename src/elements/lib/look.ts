/** The settings and the little that the elements share. */

import { color, font, number, type ElementContext, type Text, type Values } from "@bakingcore/overlay-elements";

export const t = (en: string, fr: string) => ({ en, fr });

/** The text in the user's language, or in English. */
export function say(language: string, text: Text): string {
  if (typeof text === "string") return text;
  return text[language.split("-")[0] ?? ""] ?? text.en;
}

const group = t("Look", "Apparence");

export const look = {
  font: font("system-ui", { label: t("Font", "Police"), group }),
  textColor: color("#ffffff", { label: t("Text colour", "Couleur du texte"), group }),
  background: color("#0b0f17e6", { label: t("Background", "Fond"), group }),
  radius: number(12, {
    label: t("Rounded corners", "Coins arrondis"),
    group,
    min: 0,
    max: 200,
    unit: "px",
  }),
};

export const resultColors = {
  winColor: color("#3fbf6a", { label: t("Win", "Victoire"), group }),
  lossColor: color("#f0604d", { label: t("Loss", "Défaite"), group }),
};

const BASE = `
  * { box-sizing: border-box; }
  .root {
    width: 100%; height: 100%; overflow: hidden;
    font-family: var(--font), system-ui, sans-serif;
    font-weight: 700; line-height: 1;
    font-variant-numeric: tabular-nums;
    color: var(--text);
  }
`;

export function h(name: string, ...children: (Node | string)[]): HTMLElement {
  const node = document.createElement("div");
  node.className = name;
  node.append(...children);
  return node;
}

/** Prepares the box of an element, empty until there is something to show. */
export function createRoot(root: ShadowRoot, css: string): HTMLElement {
  const style = document.createElement("style");
  style.textContent = BASE + css;
  const box = h("root");
  root.append(style, box);
  return box;
}

export function applyLook(box: HTMLElement, props: Values<typeof look & typeof resultColors>): void {
  const values = {
    "--font": props.font,
    "--text": props.textColor,
    "--background": props.background,
    "--radius": `${props.radius}px`,
    "--win": props.winColor,
    "--loss": props.lossColor,
  };
  for (const [name, value] of Object.entries(values)) box.style.setProperty(name, value);
}

export const letters = (ctx: Pick<ElementContext, "language">) => ({
  win: say(ctx.language, t("W", "V")),
  loss: say(ctx.language, t("L", "D")),
});
