import { choice, choices, defineElement, toggle, type Text } from "@bakingcore/overlay-elements";
import type { Current, Functions, Numbers, Streak } from "../../contract/index.d.ts";
import { SESSION } from "../shared/contract.ts";
import { example } from "./lib/example.ts";
import { applyLook, createRoot, h, letters, look, resultColors, say, t } from "./lib/look.ts";
import { mode, playlistOf, tallyOf } from "./lib/mode.ts";

const CSS = `
  .root { display: flex; gap: min(2cqw, 2cqh, 8px); }
  .column { flex-direction: column; }
  .cell {
    --u: min(0.42cqh, 0.9cqw / var(--count));
    flex: 1 1 0; min-width: 0; min-height: 0;
    display: flex; flex-direction: column; align-items: center; justify-content: center;
    gap: calc(16 * var(--u));
    background: var(--background); border-radius: var(--radius);
    white-space: nowrap;
  }
  .column .cell {
    --u: min(0.85cqh / var(--count), 0.2cqw);
    flex-direction: row; justify-content: space-between;
    padding: 0 calc(40 * var(--u));
  }
  .value { font-size: calc(96 * var(--u)); }
  .title { font-size: calc(30 * var(--u)); font-weight: 600; opacity: 0.75; }
  .column .title { order: -1; font-size: calc(48 * var(--u)); }
  .untitled .value { font-size: calc(140 * var(--u)); }
  .win { color: var(--win); }
  .loss { color: var(--loss); }
`;

const names = {
  record: t("Wins and losses", "Victoires et défaites"),
  winRate: t("Win rate", "Taux de victoire"),
  streak: t("Streak", "D’affilée"),
  matches: t("Matches", "Matchs"),
  goals: t("Goals", "Buts"),
  assists: t("Assists", "Passes décisives"),
  saves: t("Saves", "Arrêts"),
  shots: t("Shots", "Tirs"),
  demos: t("Demos", "Démos"),
  mvps: t("MVP", "Meilleur joueur"),
  score: t("Average score", "Score moyen"),
  goalsPerMatch: t("Goals per match", "Buts par match"),
  savesPerMatch: t("Saves per match", "Arrêts par match"),
} satisfies Record<string, Text>;

type Cell = keyof typeof names;
type Shown = { numbers: Numbers; streak: Streak | null };

export default defineElement({
  props: {
    cells: choices(["record", "winRate", "streak"], names, { label: t("Numbers", "Chiffres") }),
    over: choice(
      "session",
      { session: t("This session", "Cette session"), always: t("The whole history", "Tout l’historique") },
      { label: t("Over", "Sur") },
    ),
    mode,
    direction: choice(
      "row",
      { row: t("Side by side", "Côte à côte"), column: t("One above the other", "L’un sous l’autre") },
      { label: t("Layout", "Disposition") },
    ),
    titles: toggle(true, { label: t("Show the titles", "Afficher les titres") }),
    ...look,
    ...resultColors,
  },
  examples: { [`${SESSION}/current`]: example },

  mount(root, ctx) {
    const box = createRoot(root, CSS);
    let { props } = ctx;
    let session: Current | undefined;
    let always: Shown | undefined;
    let asked = 0;

    const paint = () => {
      const shown = props.over === "always" ? always : session && tallyOf(props.mode, session);
      applyLook(box, props);
      box.style.setProperty("--count", String(Math.max(props.cells.length, 1)));
      box.className = `root ${props.direction}${props.titles ? "" : " untitled"}`;
      if (!shown) return box.replaceChildren();
      box.replaceChildren(
        ...props.cells.map((cell) => {
          const value = h("value", ...draw(cell, shown, ctx.language));
          return h("cell", value, ...(props.titles ? [h("title", titleOf(cell, ctx.language))] : []));
        }),
      );
    };

    /** Not needed for the session, whose numbers are published. */
    const ask = async () => {
      if (props.over !== "always" || !session) return;
      const turn = ++asked;
      const playlist = playlistOf(props.mode, session);
      try {
        const answer = await ctx.call<Functions["numbers"][1]>(
          `${SESSION}/numbers`,
          playlist === undefined ? null : { playlist },
        );
        // The mode changed in the meantime.
        if (turn !== asked) return;
        always = answer;
      } catch {
        // The plugin is starting: its next message asks again.
        if (ctx.preview) always ??= example;
      }
      if (!ctx.signal.aborted) paint();
    };

    paint();
    ctx.watch<Current>(`${SESSION}/current`, (current) => {
      const before = session;
      session = current;
      paint();
      if (before?.playlist !== current.playlist) void ask();
    });
    ctx.watch(`${SESSION}/revision`, () => void ask());

    return {
      update(next) {
        props = next;
        paint();
        void ask();
      },
    };
  },
});

/** The long name of the record would not fit. */
const titleOf = (cell: Cell, language: string) =>
  say(language, cell === "record" ? t("Record", "Bilan") : names[cell]);

function draw(cell: Cell, { numbers, streak }: Shown, language: string): (Node | string)[] {
  const format = new Intl.NumberFormat(language, { maximumFractionDigits: 1 });
  const { matches, wins, losses } = numbers;
  const each = (total: number) => (matches === 0 ? "–" : format.format(total / matches));
  const letter = letters({ language });
  const tinted = (name: string, text: string) => {
    const node = document.createElement("span");
    node.className = name;
    node.textContent = text;
    return node;
  };
  switch (cell) {
    case "record":
      return [tinted("win", String(wins)), " – ", tinted("loss", String(losses))];
    case "winRate": {
      const percent = new Intl.NumberFormat(language, { style: "percent" });
      return [wins + losses === 0 ? "–" : percent.format(wins / (wins + losses))];
    }
    case "streak":
      return [streak ? tinted(streak.result, `${streak.count} ${letter[streak.result]}`) : "–"];
    case "score":
      return [matches === 0 ? "–" : String(Math.round(numbers.score / matches))];
    case "goalsPerMatch":
      return [each(numbers.goals)];
    case "savesPerMatch":
      return [each(numbers.saves)];
    default:
      return [format.format(numbers[cell])];
  }
}
