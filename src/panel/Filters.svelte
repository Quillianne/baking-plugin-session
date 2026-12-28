<script lang="ts" module>
  import type { Filter } from "../../contract/index.d.ts";

  export interface Chosen {
    /** 0 for all of them. */
    days: number;
    /** `all`, or a playlist written as JSON. */
    playlist: string;
    result: "all" | "win" | "loss";
  }

  export const everything = (): Chosen => ({ days: 0, playlist: "all", result: "all" });

  /** Whole days: the last seven begin at midnight, six days ago. */
  export function toFilter({ days, playlist, result }: Chosen): Filter {
    const from = new Date();
    from.setHours(0, 0, 0, 0);
    from.setDate(from.getDate() - days + 1);
    return {
      ...(days > 0 && { from: from.getTime() }),
      ...(playlist !== "all" && { playlist: JSON.parse(playlist) as number | null }),
      ...(result !== "all" && { result }),
    };
  }
</script>

<script lang="ts">
  import type { Snippet } from "svelte";
  import { playlistName } from "../shared/names.ts";
  import { Asked, type History } from "./history.svelte.ts";
  import { say, t } from "./language.ts";

  interface Props {
    history: History;
    chosen: Chosen;
    withResult?: boolean;
    children?: Snippet;
  }
  let { history, chosen = $bindable(), withResult = false, children }: Props = $props();

  // The modes that were played.
  const playlists = new Asked(async () => {
    void history.revision;
    return (await history.call("groups", { by: "playlist" })).map(({ key }) => key as number | null);
  });
</script>

<div>
  <select aria-label={t("period")} bind:value={chosen.days}>
    <option value={0}>{t("allTime")}</option>
    {#each [7, 30, 90, 365] as n (n)}<option value={n}>{t("lastDays", { n })}</option>{/each}
  </select>
  <select aria-label={t("mode")} bind:value={chosen.playlist}>
    <option value="all">{t("allModes")}</option>
    {#each playlists.value ?? [] as playlist (playlist)}
      <option value={JSON.stringify(playlist)}>{say(playlistName(playlist))}</option>
    {/each}
  </select>
  {#if withResult}
    <select aria-label={t("result")} bind:value={chosen.result}>
      <option value="all">{t("allResults")}</option>
      <option value="win">{t("wins")}</option>
      <option value="loss">{t("losses")}</option>
    </select>
  {/if}
  {@render children?.()}
</div>

<style>
  div {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
  }
</style>
