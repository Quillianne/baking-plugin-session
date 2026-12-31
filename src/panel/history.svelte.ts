import type { Baking } from "@bakingcore/sdk";
import { untrack } from "svelte";
import type { Current, Functions, Pc, Settings } from "../../contract/index.d.ts";
import { ACCOUNTS, REPLAYS, SESSION, type KeptAccounts } from "../shared/contract.ts";
import type { Replays } from "../shared/replays.ts";

/** What the process of the plugin knows. */
export class History {
  current = $state.raw<Current>();
  settings = $state.raw<Settings>();
  pcs = $state.raw<Pc[]>([]);
  /** The accounts that BakingCore keeps, if it does. */
  kept = $state.raw<KeptAccounts>();
  /** Changes with the history: whatever reads it asks again. */
  revision = $state(0);
  readonly #baking: Baking;

  constructor(baking: Baking) {
    this.#baking = baking;
    baking.watch<Current>(`${SESSION}/current`, (current) => (this.current = current));
    baking.watch<Settings>(`${SESSION}/settings`, (settings) => (this.settings = settings));
    baking.watch<Pc[]>(`${SESSION}/pcs`, (pcs) => (this.pcs = pcs));
    baking.watch<KeptAccounts>(`${ACCOUNTS}/list`, (kept) => (this.kept = kept));
    baking.watch<number>(`${SESSION}/revision`, (revision) => (this.revision = revision));
  }

  call<N extends keyof Functions>(name: N, input: Functions[N][0]): Promise<Functions[N][1]> {
    return this.#baking.call(`${SESSION}/${name}`, input);
  }

  /** Shows the settings, which BakingCore has among its own. */
  openSettings(): Promise<unknown> {
    return this.#baking.request("pages.open", { page: "settings" });
  }

  /** Of the Replays plugin. */
  replays<N extends keyof Replays>(name: N, input: Replays[N][0]): Promise<Replays[N][1]> {
    return this.#baking.call(`${REPLAYS}/${name}`, input);
  }
}

/** A value asked for again each time something it reads changes. */
export class Asked<T> {
  /** The previous value stays until the next one is there. */
  value = $state.raw<T>();
  error = $state<string>();

  constructor(ask: () => Promise<T>) {
    let last = 0;
    $effect(() => {
      const turn = ++last;
      ask().then(
        (value) => {
          if (turn !== last) return;
          this.value = value;
          this.error = undefined;
        },
        (error: unknown) => {
          if (turn === last) this.error = error instanceof Error ? error.message : String(error);
        },
      );
      return () => untrack(() => last++);
    });
  }
}
