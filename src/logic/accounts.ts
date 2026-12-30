/** Shares the accounts of the user with BakingCore, which keeps them for every plugin. */

import type { KeptAccounts } from "../shared/contract.ts";
import type { Store } from "./store.ts";

type Add = (account: { id: string; name?: string }) => Promise<unknown>;

export class Accounts {
  readonly #store: Store;
  readonly #add: Add;
  readonly #given = new Set<string>();
  #kept: KeptAccounts | undefined;

  constructor(store: Store, add: Add) {
    this.#store = store;
    this.#add = add;
  }

  /** An older BakingCore gives nothing: this plugin then keeps its own. */
  get areKept(): boolean {
    return this.#kept !== undefined;
  }

  /** Says whether the history changed. */
  receive(kept: KeptAccounts): boolean {
    this.#kept = kept;
    const changed = this.#store.follow(kept);
    this.share();
    return changed;
  }

  /** Gives those that only this plugin knows, such as from another PC where the user plays. */
  share(): void {
    if (!this.#kept) return;
    const known = [...this.#kept.mine, ...this.#kept.removed].map(({ id }) => `${id}|0`.toLowerCase());
    for (const { id, name } of this.#store.accounts()) {
      // Guests play under the account of someone else.
      if (known.includes(id.toLowerCase()) || !id.endsWith("|0") || this.#given.has(id)) continue;
      this.#given.add(id);
      this.#add({ id, ...(name && { name }) }).catch(() => this.#given.delete(id));
    }
  }
}
