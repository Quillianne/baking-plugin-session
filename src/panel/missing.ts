import type { MatchSummary } from "../../contract/index.d.ts";
import type { History } from "./history.svelte.ts";

/** What the game keeps in its own history, from which a replay can still be saved. */
const KEPT = 20;
const KEPT_FOR = 30 * 24 * 60 * 60 * 1000;

/** The matches whose replay is not there, but can still be saved in the game. */
export async function missingReplays(
  history: Pick<History, "call" | "replays">,
  now = Date.now(),
): Promise<MatchSummary[]> {
  const { matches } = await history.call("matches", { limit: 200 });
  const kept = matches
    .filter(({ online, me, endedAt }) => online && me !== null && now - endedAt < KEPT_FOR)
    .slice(0, KEPT);
  const missing: MatchSummary[] = [];
  for (const match of kept) {
    const known = await history.call("forReplays", { id: match.id });
    if (!known) continue;
    const { value } = await history.replays("find", { source: known.source, match: known.match });
    // Another PC that cannot answer says nothing about its replays.
    if (value?.status === "none") missing.push(match);
  }
  return missing;
}
