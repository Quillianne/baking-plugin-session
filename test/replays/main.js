// Stands in for the Replays plugin. It finds a replay once the user said which one.
import { connect } from "@bakingcore/sdk";

const baking = await connect();
const replay = { name: "ABC", title: "Final", savedAt: Date.now(), map: "Stadium_P", score: [1, 0] };
const no = new Set();
let yes = false;

/** The tests look at what was asked last. */
const handle = (name, answer) =>
  baking.handle(`baking.replays@1/${name}`, async (input) => {
    if (name !== "find" && name !== "seen") await baking.publish("baking.replays@1/asked", { name, input });
    return answer(input);
  });
handle("seen", () => ({ touches: [[0.5, 0.5, 0]], title: null }));
handle("find", () => {
  const status = yes ? "found" : no.has("ABC") ? "none" : "unsure";
  return { value: { status, replays: status === "none" ? [] : [replay] }, problem: null };
});
handle("answer", (input) => {
  yes = input.yes;
  if (!input.yes) no.add(input.name);
  return null;
});
handle("open", ({ evenPlaying }) => ({ opened: evenPlaying, playing: !evenPlaying, problem: null }));
handle("show", () => null);
handle("propose", () => ({ problem: null }));
await baking.ready();
