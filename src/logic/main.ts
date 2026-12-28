import { join } from "node:path";
import { connect } from "@bakingcore/sdk";
import type { Functions } from "../../contract/index.d.ts";
import { SESSION } from "../shared/contract.ts";
import { Recorder } from "./recorder.ts";
import { Store } from "./store.ts";

const baking = await connect();
const store = new Store(join(process.env.BAKING_DATA ?? ".", "history.sqlite"));
store.closeOpen();

let revision = 0;
let shown = "";

/** Tells everyone that the history changed. */
function changed(): void {
  // Goes up even if the clock of the PC goes back.
  revision = Math.max(Date.now(), revision + 1);
  void baking.publish(`${SESSION}/revision`, revision);
  refresh();
}

/** The session also ends by itself, after some time without a match. */
function refresh(): void {
  const current = store.current(Date.now());
  const text = JSON.stringify(current);
  if (text === shown) return;
  shown = text;
  void baking.publish(`${SESSION}/current`, current);
}

function handle<N extends keyof Functions>(
  name: N,
  action: (input: Functions[N][0]) => Functions[N][1],
): void {
  baking.handle<Functions[N][0]>(`${SESSION}/${name}`, action);
}

const recorder = new Recorder(store, changed);
baking.game.onState((state) => recorder.onState(state, Date.now()), { maxRate: 10 });
baking.game.onEvent((event) => recorder.onEvent(event, Date.now()));
setInterval(() => recorder.tick(Date.now()), 1_000);
setInterval(refresh, 30_000);
baking.onStop(() => {
  recorder.stop(Date.now());
  store.close();
});

handle("numbers", (filter) => store.numbers(filter ?? {}));
handle("matches", (input) => {
  const { limit = 50, before, ...filter } = input ?? {};
  return store.matches(filter, limit, before);
});
handle("match", ({ id }) => store.match(id));
handle("sessions", (input) => store.sessions(input?.limit ?? 50, input?.before));
handle("groups", ({ by, filter }) => store.groups(by, filter ?? {}));
handle("players", (input) => {
  const { search = "", limit = 50, offset = 0 } = input ?? {};
  return store.players(search.trim(), limit, offset);
});
handle("player", ({ id }) => store.player(id));
handle("startSession", () => {
  store.startSession(Date.now());
  changed();
  return null;
});
handle("setResult", ({ id, result }) => {
  store.setResult(id, result);
  changed();
  return null;
});
handle("deleteMatch", ({ id }) => {
  recorder.forget(id);
  store.deleteMatch(id);
  changed();
  return null;
});
handle("configure", (settings) => {
  store.configure(settings);
  void baking.publish(`${SESSION}/settings`, store.settings);
  changed();
  return null;
});

await baking.publish(`${SESSION}/settings`, store.settings);
changed();
await baking.ready();
