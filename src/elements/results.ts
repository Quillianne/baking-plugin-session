import { choice, defineElement, number, toggle } from "@bakingcore/overlay-elements";
import type { Current } from "../../contract/index.d.ts";
import { SESSION } from "../shared/contract.ts";
import { example } from "./lib/example.ts";
import { applyLook, createRoot, h, letters, look, resultColors, t } from "./lib/look.ts";
import { mode, playlistOf, tallyOf } from "./lib/mode.ts";

const CSS = `
  .root {
    --gap: min(12cqh, 1.5cqw);
    --size: min(100cqh, (100cqw - (var(--count) - 1) * var(--gap)) / var(--count));
    display: flex; align-items: center; gap: var(--gap);
  }
  .right { justify-content: flex-end; }
  .result {
    flex: none; display: grid; place-items: center;
    width: var(--size); height: var(--size);
    border-radius: min(var(--radius), var(--size) / 2);
    color: var(--text);
    font-size: calc(0.6 * var(--size));
  }
  .win { background: var(--win); }
  .loss { background: var(--loss); }
  .none { background: var(--background); }
`;

export default defineElement({
  props: {
    count: number(8, { label: t("Matches", "Matchs"), min: 1, max: 20 }),
    mode,
    newest: choice(
      "right",
      { right: t("On the right", "À droite"), left: t("On the left", "À gauche") },
      { label: t("Last match", "Dernier match") },
    ),
    letters: toggle(true, { label: t("Show the letters", "Afficher les lettres") }),
    empty: toggle(true, {
      label: t("Show the places left", "Afficher les places libres"),
      help: t("One box for each match still to be played.", "Une case pour chaque match à venir."),
    }),
    ...look,
    ...resultColors,
  },
  examples: { [`${SESSION}/current`]: example },

  mount(root, ctx) {
    const box = createRoot(root, CSS);
    const letter = letters(ctx);
    let { props } = ctx;
    let current: Current | undefined;
    let last: number | undefined;
    let counted: number | null | undefined;

    const paint = () => {
      applyLook(box, props);
      box.style.setProperty("--count", String(props.count));
      box.className = `root ${props.newest}`;
      if (!current) return;
      const { recent } = tallyOf(props.mode, current);
      const matches = recent.filter(({ result }) => result !== null).slice(0, props.count);
      const boxes = matches.map(({ result }) =>
        h(`result ${result}`, props.letters && result ? letter[result] : ""),
      );
      const free = props.empty ? props.count - boxes.length : 0;
      boxes.push(...Array.from({ length: free }, () => h("result none")));
      const [newest] = boxes;
      if (props.newest === "right") boxes.reverse();
      box.replaceChildren(...boxes);

      const id = matches[0]?.id;
      const playlist = playlistOf(props.mode, current);
      // The last match of another mode is not a new one.
      if (playlist !== counted) last = undefined;
      counted = playlist;
      if (last !== undefined && id !== undefined && id > last) {
        newest?.animate([{ transform: "scale(0)" }, { transform: "scale(1)" }], {
          duration: 450,
          easing: "cubic-bezier(0.2, 0.8, 0.2, 1)",
        });
      }
      last = id ?? 0;
    };

    paint();
    ctx.watch<Current>(`${SESSION}/current`, (next) => {
      current = next;
      paint();
    });
    return {
      update(next) {
        props = next;
        paint();
      },
    };
  },
});
