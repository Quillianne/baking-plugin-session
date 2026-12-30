import { join } from "node:path";
import { BakingError, connect, ErrorCode } from "@bakingcore/sdk";
import type { Analysis, Functions } from "../../contract/index.d.ts";
import { ACCOUNTS, REPLAYS, SESSION, type KeptAccounts } from "../shared/contract.ts";
import { Accounts } from "./accounts.ts";
import { Importer } from "./importer.ts";
import { keyLooks } from "./keys.ts";
import { Recorder } from "./recorder.ts";
import { LOCAL, Store } from "./store.ts";

const baking = await connect();
const store = new Store(join(process.env.BAKING_DATA ?? ".", "history.sqlite"));
store.closeOpen();

const accounts = new Accounts(store, (account) => baking.call(`${ACCOUNTS}/add`, account));

let revision = 0;
let shown = "";

/** Tells everyone that the history changed. */
function changed(): void {
  // Goes up even if the clock of the PC goes back.
  revision = Math.max(Date.now(), revision + 1);
  void baking.publish(`${SESSION}/revision`, revision);
  // The match may have shown a new one.
  accounts.share();
  refresh();
}

/** The session also ends by itself, after some time without a match. */
function refresh(): void {
  const current = store.current(Date.now());
  const text = JSON.stringify(current);
  if (text === shown) return;
  shown = text;
  void baking.publish(`${SESSION}/current`, current);
  void baking.publish(`${SESSION}/keys`, keyLooks(current));
}

/** The matches under way follow the new choices too. */
function configured(): void {
  for (const recorder of recorders.values()) recorder.configured(Date.now());
  changed();
}

function handle<N extends keyof Functions>(
  name: N,
  action: (input: Functions[N][0]) => Functions[N][1] | Promise<Functions[N][1]>,
): void {
  baking.handle<Functions[N][0]>(`${SESSION}/${name}`, action);
}

/** The Replays plugin receives the last events of a match at about the same time. */
const SETTLE = 2_000;

/** Asks it what it saw of a match, since it forgets it. */
function keepAnalysis(id: number, key: string, source: string): void {
  setTimeout(async () => {
    try {
      const analysis = await baking.call<Analysis | null>(`${REPLAYS}/seen`, { key, source });
      if (!analysis) return;
      store.keepAnalysis(id, analysis);
      changed();
    } catch (error) {
      // Without this plugin, there is nothing to keep.
      if (error instanceof BakingError && error.code === ErrorCode.Unavailable) return;
      baking.log.warn(`the touches of this match are not kept: ${error instanceof Error ? error.message : error}`);
    }
  }, SETTLE);
}

/** One for each PC, since matches can take place at the same time. */
const recorders = new Map<string, Recorder>();
function recorderOf(source: string): Recorder {
  let recorder = recorders.get(source);
  if (!recorder) {
    recorder = new Recorder(store, changed, source, (id, key) => keepAnalysis(id, key, source));
    recorders.set(source, recorder);
  }
  return recorder;
}

const isBusy = () => [...recorders.values()].some((recorder) => recorder.isBusy);

const LOOK_EVERY = 10 * 60_000;
/** The first time, there may be hundreds of files. */
const REPLAYS_TIMEOUT = 60_000;
/** The matches that nobody followed, such as those of a console. */
const importer = new Importer({
  store,
  ask: (name, input) => baking.call(`${REPLAYS}/${name}`, input, { timeoutMs: REPLAYS_TIMEOUT }),
  isBusy,
  changed,
  warn: (message) => baking.log.warn(message),
});

let linked = [LOCAL];
function publishPcs(): void {
  void baking.publish(`${SESSION}/pcs`, linked.map((source) => store.pc(source)));
}

baking.game.onSources((sources) => {
  linked = sources.map(({ id }) => id);
  for (const { id, name } of sources) {
    if (id !== LOCAL && name && store.pc(id).name !== name) store.configurePc(id, { name });
  }
  for (const [source, recorder] of recorders) {
    if (linked.includes(source)) continue;
    recorder.stop(Date.now());
    recorders.delete(source);
  }
  publishPcs();
});
/** Goes on with the replays as soon as the match that stopped it is over. */
function resume(): void {
  if (importer.isWaiting && !isBusy()) void importer.look();
}
baking.game.onState((state, source) => recorderOf(source).onState(state, Date.now()), { source: "all", maxRate: 10 });
baking.game.onEvent((event, source) => {
  recorderOf(source).onEvent(event, Date.now());
  resume();
}, { source: "all" });
setInterval(() => {
  for (const recorder of recorders.values()) recorder.tick(Date.now());
  resume();
}, 1_000);
// For a Replays plugin that came or was updated since the start.
setInterval(() => importer.look(), LOOK_EVERY);
setInterval(refresh, 30_000);
baking.onStop(() => {
  for (const recorder of recorders.values()) recorder.stop(Date.now());
  store.close();
});

handle("numbers", (filter) => store.numbers(filter ?? {}));
handle("matches", (input) => {
  const { limit = 50, before, ...filter } = input ?? {};
  return store.matches(filter, limit, before);
});
handle("match", ({ id }) => store.match(id));
handle("forReplays", ({ id }) => store.forReplays(id));
handle("sessions", (input) => store.sessions(input?.limit ?? 50, input?.before, input?.id));
handle("groups", ({ by, filter }) => store.groups(by, filter ?? {}));
handle("players", (input) => {
  const { search = "", limit = 50, offset = 0 } = input ?? {};
  return store.players(search.trim(), limit, offset);
});
handle("player", ({ id }) => store.player(id));
function startSession(): null {
  store.startSession(Date.now());
  changed();
  return null;
}
handle("startSession", startSession);
handle("pressKey", ({ key }) => {
  if (key !== "newSession") throw new Error(`there is no key ${key}`);
  return startSession();
});
handle("setResult", ({ id, result }) => {
  store.setResult(id, result);
  changed();
  return null;
});
handle("deleteMatch", ({ id }) => {
  const key = store.keyOf(id);
  if (key !== null) for (const recorder of recorders.values()) recorder.forget(key);
  store.removeMatch(id);
  changed();
  return null;
});
handle("configure", (settings) => {
  store.configure(settings);
  void baking.publish(`${SESSION}/settings`, store.settings);
  changed();
  importer.look();
  return null;
});
handle("doubts", () => importer.doubts);
handle("settleDoubt", (input) => importer.settle(input));
handle("configurePc", ({ source, ...changes }) => {
  store.configurePc(source, { ...changes, chosen: true });
  configured();
  publishPcs();
  return null;
});
handle("accounts", () => store.accounts());
handle("removeAccount", ({ id }) => {
  if (accounts.areKept) throw new Error("BakingCore keeps the accounts of the user, in its settings");
  store.removeAccount(id);
  configured();
  return null;
});

baking.watch<KeptAccounts>(`${ACCOUNTS}/list`, (kept) => {
  if (accounts.receive(kept)) configured();
});

// At the start too, and once the user says that another account is theirs.
baking.watch(`${REPLAYS}/playedRevision`, () => importer.look());

await baking.publish(`${SESSION}/settings`, store.settings);
publishPcs();
changed();
await baking.ready();
