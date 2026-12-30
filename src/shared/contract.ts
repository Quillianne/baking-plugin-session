export const SESSION = "baking.session@1";
export const REPLAYS = "baking.replays@1";
/** Of BakingCore itself. Nothing comes from an older one. */
export const ACCOUNTS = "baking.accounts@1";
export interface KeptAccounts {
  mine: { id: string; name: string | null }[];
  /** The user said that these are of someone else. */
  removed: { id: string; name: string | null }[];
}
