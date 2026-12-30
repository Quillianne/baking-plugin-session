// Stands in for the Replays plugin. It finds a replay once the user said which one.
import { connect } from "@bakingcore/sdk";

const baking = await connect();
const replay = { name: "ABC", title: "Final", savedAt: Date.now(), map: "Stadium_P", score: [1, 0] };
const no = new Set();
let yes = false;

/** A match on a console, the day before, once a test plays it. */
let isPlayed = false;
const startedAt = Date.now() - 24 * 60 * 60 * 1000;
const summary = { name: "PS5", guid: "FEED", startedAt, endedAt: startedAt + 360_000 };
const someone = { left: false, score: 100, goals: 0, assists: 0, saves: 0, shots: 0, demolitions: 0, touches: 0, epicSaves: 0 };
const played = {
  ...summary, map: "Park_P", playlist: 10, type: "Online", score: [2, 0], winner: 0, overtime: false, seconds: 300,
  players: [
    { ...someone, id: "PS4|9", name: "Brioche", team: 0, isMe: true, goals: 2, epicSaves: 1 },
    { ...someone, id: "Epic|a", name: "Flan", team: 1, isMe: false },
  ],
  goals: [], complete: true,
};

/** The tests look at what was asked last. */
const handle = (name, answer) =>
  baking.handle(`baking.replays@1/${name}`, async (input) => {
    if (!["find", "seen", "played", "playedMatch", "playOnConsole"].includes(name)) await baking.publish("baking.replays@1/asked", { name, input });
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
handle("played", () => ({ knowsMe: true, matches: isPlayed ? [summary] : [] }));
handle("playedMatch", () => played);
handle("playOnConsole", async () => {
  isPlayed = true;
  await baking.publish("baking.replays@1/playedRevision", 2);
  return null;
});
await baking.publish("baking.replays@1/playedRevision", 1);
await baking.ready();
