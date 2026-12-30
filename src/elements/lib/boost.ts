/** The session around the boost gauge of the game: the same element, with or without the players. */

import { choice, defineElement, toggle } from "@bakingcore/overlay-elements";
import barlow600 from "@fontsource/barlow/files/barlow-latin-600-normal.woff2?url";
import barlow700 from "@fontsource/barlow/files/barlow-latin-700-normal.woff2?url";
import chakra600 from "@fontsource/chakra-petch/files/chakra-petch-latin-600-normal.woff2?url";
import chakra700 from "@fontsource/chakra-petch/files/chakra-petch-latin-700-normal.woff2?url";
import type { Match, Phase, Player } from "@bakingcore/sdk";
import type { Current } from "../../../contract/index.d.ts";
import { SESSION } from "../../shared/contract.ts";
import { boostThemes, VIEW, type BoostThemeName, type Line, type Shown } from "./boost-themes.ts";
import { example } from "./example.ts";
import { guide } from "./gauge.ts";
import { applyLook, createRoot, look, resultColors, say, t } from "./look.ts";
import { mode, tallyOf } from "./mode.ts";
import { createCounts, othersOf } from "./met.ts";
import { s, shorten } from "./svg.ts";

const CSS = `
  svg { display: block; width: 100%; height: 100%; font-weight: 600; }
  .guide text { fill: #fff; }
`;

const FONTS = {
  chakra: { name: "Baking Session Chakra Petch", files: { 600: chakra600, 700: chakra700 } },
  barlow: { name: "Baking Session Barlow", files: { 600: barlow600, 700: barlow700 } },
};

const loaded = new Map<string, Promise<unknown>>();

/** Once for the whole page: a style inside an element cannot declare a font. */
function loadFont({ name, files }: (typeof FONTS)[keyof typeof FONTS]): Promise<unknown> {
  let font = loaded.get(name);
  if (!font) {
    font = Promise.all(
      Object.entries(files).map(async ([weight, url]) => {
        document.fonts.add(await new FontFace(name, `url("${url}")`, { weight }).load());
      }),
    );
    font.catch((error: unknown) => console.warn(name, error));
    loaded.set(name, font);
  }
  return font;
}

/** The game shows the gauge in these. */
const DRIVING = new Set<Phase>(["waiting", "countdown", "playing", "goal"]);
/** After a kickoff, in milliseconds. */
const LINGER = 5_000;

const names = Object.fromEntries(
  Object.entries(boostThemes).map(([key, { name }]) => [key, name]),
) as Record<BoostThemeName, { en: string; fr: string }>;

const { radius: _, ...shared } = look;

const common = {
  theme: choice("dial", names, { label: t("Theme", "Thème") }),
  mode,
  streak: toggle(true, { label: t("Show the streak", "Afficher les victoires ou défaites d’affilée") }),
  guide: toggle(true, {
    label: t("Show the gauge in the editor", "Montrer la jauge dans l’éditeur"),
    help: t(
      "To place the element: the bottom right corner of the screen is the right place. It never shows in the game or in OBS.",
      "Pour placer l’élément : sa place est le coin en bas à droite de l’écran. Elle n’apparaît jamais en jeu ni dans OBS.",
    ),
  }),
  ...shared,
  ...resultColors,
};

const withPlayers = {
  ...common,
  when: choice(
    "always",
    {
      always: t("During the whole match", "Pendant tout le match"),
      kickoff: t("At each kickoff", "À chaque coup d’envoi"),
    },
    { label: t("Show the players", "Afficher les joueurs") },
  ),
};

/** Who plays on this PC. The editor also shows matches seen by a spectator. */
function driver(match: Match, preview: boolean): Player | undefined {
  const find = (shortcut: number | null | undefined) => match.players.find((player) => player.shortcut === shortcut);
  if (match.savedReplay || !DRIVING.has(match.phase)) return undefined;
  if (preview) return find(match.localPlayer) ?? find(match.target?.shortcut) ?? match.players[0];
  if (match.perspective === "spectator") return undefined;
  return find(match.localPlayer) ?? (inTraining(match) ? match.players[0] : undefined);
}

/** As the game numbers them: freeplay, custom training and its editor, freeplay with friends. */
const TRAINING = new Set([9, 20, 21, 73]);

/**
 * BakingCore finds the user by the cars that the game hides from them. Alone in
 * training, none is hidden. A match online with one player can be watched, so it
 * does not count.
 */
function inTraining({ guid, playlist, players }: Match): boolean {
  return players.length === 1 && (playlist ? TRAINING.has(playlist) : guid === null);
}

export const boostElement = (players: boolean) =>
  defineElement({
    props: players ? withPlayers : common,
    examples: { [`${SESSION}/current`]: example },

    mount(root, ctx) {
      const box = createRoot(root, CSS);
      let props = ctx.props as typeof ctx.props & { when?: "always" | "kickoff" };
      let current: Current | undefined;
      let match: Match | null = null;
      let phase: Phase | undefined;
      /** When the last kickoff was over. */
      let started = 0;
      let drawn = "";

      const linesOf = (state: Match, me: Player): Line[] => {
        if (!players) return [];
        const kickoff = state.phase === "waiting" || state.phase === "countdown" || performance.now() - started < LINGER;
        const others = othersOf(state, me);
        // Asked before they show, so that the numbers are there.
        const lines = others.map((player, index) => ({
          name: player.name,
          color: state.teams.find(({ number }) => number === player.team)?.primaryColor ?? "#6b7280",
          met: counts.of(state.key, player, index),
        }));
        return props.when === "kickoff" && !kickoff ? [] : lines;
      };

      const paint = () => {
        const me = match ? driver(match, ctx.preview) : undefined;
        if (!match || !me || !current) {
          drawn = "";
          box.replaceChildren();
          return;
        }
        const { numbers, streak, recent } = tallyOf(props.mode, current);
        const shown: Omit<Shown, "say"> = {
          wins: numbers.wins,
          losses: numbers.losses,
          streak: !props.streak ? undefined : !streak ? "–" : `${streak.result === "win" ? "+" : "−"}${streak.count}`,
          results: recent.flatMap(({ result }) => (result ? [result] : [])).reverse(),
          lines: linesOf(match, me),
        };
        // The state of the game comes often, and rarely changes any of this.
        const next = JSON.stringify([shown, props]);
        if (next === drawn) return;
        drawn = next;
        const theme = boostThemes[props.theme];
        applyLook(box, { ...props, radius: 0 });
        const own = props.font === look.font.default ? FONTS[theme.font] : undefined;
        if (own) {
          box.style.setProperty("--font", `"${own.name}"`);
          loadFont(own).then(fit, () => {});
        }
        const picture = s("svg", { viewBox: VIEW, preserveAspectRatio: "xMaxYMax meet" });
        if (ctx.preview && props.guide) picture.append(guide());
        picture.append(...theme.draw({ ...shown, say: (text) => say(ctx.language, text) }));
        box.replaceChildren(picture);
        fit();
      };

      /** The width of a text depends on its font: again once it is there. */
      const fit = () => {
        for (const node of box.querySelectorAll<SVGElement>(".name")) {
          node.dataset.full ??= node.textContent ?? "";
          node.textContent = node.dataset.full;
          shorten(node, node.nextElementSibling as SVGElement);
        }
      };

      const counts = createCounts(ctx, paint);
      ctx.watch<Current>(`${SESSION}/current`, (next) => {
        current = next;
        paint();
      });
      ctx.game.onState(
        (state) => {
          match = state.match;
          if (match?.phase === "playing" && phase !== "playing") started = performance.now();
          phase = match?.phase;
          paint();
        },
        { maxRate: 4 },
      );
      return {
        update(next) {
          props = next;
          paint();
        },
      };
    },
  });
