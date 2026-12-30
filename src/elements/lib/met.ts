/** Who is in the match, and how many times they were met before it. */

import type { ElementContext } from "@bakingcore/overlay-elements";
import type { Match, Player } from "@bakingcore/sdk";
import type { Functions } from "../../../contract/index.d.ts";
import { accountOf } from "../../shared/account.ts";
import { SESSION } from "../../shared/contract.ts";

export interface Count {
  with: number;
  against: number;
}

const RETRY = 3_000;

/** For the players that the editor invents. */
const EXAMPLES: Count[] = [
  { with: 4, against: 1 }, { with: 0, against: 0 }, { with: 1, against: 3 },
  { with: 0, against: 0 }, { with: 0, against: 2 },
];

/** Teammates first, without the user. */
export function othersOf(match: Match, me: Player): Player[] {
  const others = match.players.filter(({ shortcut, team }) => shortcut !== me.shortcut && (team === 0 || team === 1));
  const side = (player: Player) => (player.team === me.team ? 0 : 1);
  return others.sort((a, b) => side(a) - side(b) || a.shortcut - b.shortcut);
}

/**
 * Asks once for each player of a match. The count does not move at its end, when
 * the match itself enters the history.
 */
export function createCounts(ctx: Pick<ElementContext, "call" | "preview" | "signal">, changed: () => void) {
  let match: string | undefined;
  let known = new Map<string, Count | undefined>();

  const ask = async (id: string, asked: typeof known) => {
    try {
      const met = await ctx.call<Functions["player"][1]>(`${SESSION}/player`, { id });
      asked.set(id, { with: met?.together.matches ?? 0, against: met?.against.matches ?? 0 });
    } catch {
      // The plugin is starting.
      setTimeout(() => asked.delete(id), RETRY);
      return;
    }
    if (asked === known && !ctx.signal.aborted) changed();
  };

  return {
    /** Undefined until the answer, and for bots. */
    of(key: string, player: Player, index: number): Count | undefined {
      if (key !== match) {
        match = key;
        known = new Map();
      }
      if (ctx.preview && player.id.startsWith("Example|")) return EXAMPLES[index % EXAMPLES.length];
      const id = accountOf(player.id);
      if (id === null) return undefined;
      if (!known.has(id)) {
        known.set(id, undefined);
        void ask(id, known);
      }
      return known.get(id);
    },
  };
}
