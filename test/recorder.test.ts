import { describe, expect, test } from "vitest";
import type { Match } from "@bakingcore/sdk";
import { accountOf } from "../src/shared/account.ts";
import { Game, MINUTE, player } from "./game.ts";

describe("a match", () => {
  test("is recorded with what the player did", () => {
    const game = new Game();
    game.open("A").kickOff().play(60).goal(1, 90).play(60).goal(5).play(30).goal(1, 120).play(150);
    game.end(0);
    expect(game.last).toMatchObject({
      result: "win", ending: "finished", winner: 0, team: 0, seconds: 300, online: true, partial: false,
      score: { blue: 2, orange: 1 }, teamSize: 2, playlist: 11, overtime: false,
      me: { goals: 2, score: 200, mvp: true },
    });
    expect(game.last?.goals.map(({ clock, scorer, mine }) => [clock, scorer, mine])).toEqual([
      [240, "Me", true], [180, "Foe", false], [150, "Me", true],
    ]);
    expect(game.store.numbers({}).numbers).toMatchObject({ matches: 1, wins: 1, goals: 2, fastestGoal: 120 });
  });

  test("counts as soon as it ends, and keeps what comes after", () => {
    const game = new Game();
    game.open("A").kickOff();
    // Its playlist shows from the beginning.
    expect(game.changes).toBe(1);
    game.play(300);
    expect(game.changes).toBe(1);
    game.end(1);
    expect(game.changes).toBe(2);
    const ended = game.last?.endedAt;
    const [me] = game.match.players;
    if (me) me.stats.score = 77;
    game.wait(2000).state();
    game.recorder.tick(game.now);
    expect(game.last).toMatchObject({ result: "loss", endedAt: ended, me: { score: 77 } });
    game.wait(9000).leave();
    expect(game.store.matches({}, 10).matches).toHaveLength(1);
  });

  test("ignores goals and actions seen in a replay", () => {
    const game = new Game();
    game.open("A").kickOff().goal(1);
    game.event({ type: "statEarned", data: { stat: "EpicSave", label: "Epic Save", player: { shortcut: 1, name: "Me", team: 0 }, other: null } }, true);
    game.event({ type: "goalReplayed", data: { scorer: null, assister: null, lastTouch: null, speed: 0, roundSeconds: 0, location: { x: 0, y: 0, z: 0 } } }, true);
    game.end(0);
    expect(game.last?.goals).toHaveLength(1);
    expect(game.last?.players[0]?.actions).toEqual([]);
  });

  test("keeps the rarer actions with their name", () => {
    const game = new Game();
    game.open("A").kickOff();
    const who = { shortcut: 1, name: "Me", team: 0 };
    for (const stat of ["EpicSave", "Save", "EpicSave"]) {
      game.event({ type: "statEarned", data: { stat, label: `${stat}!`, player: who, other: null } });
    }
    game.end(0);
    expect(game.last?.players[0]?.actions).toEqual([{ stat: "EpicSave", label: "EpicSave!", count: 2 }]);
  });

  test("goes to overtime", () => {
    const game = new Game();
    game.open("A").kickOff().play(300);
    game.match.clock = { seconds: 0, overtime: true };
    game.event({ type: "clockChanged", data: game.match.clock }).play(20).goal(5).end(1);
    expect(game.last).toMatchObject({ overtime: true, seconds: 320, result: "loss" });
    expect(game.last?.goals[0]).toMatchObject({ clock: 20, overtime: true, team: 1 });
  });

  test("keeps players who left, and knows who stayed until the end", () => {
    const game = new Game();
    game.open("A").kickOff().play(10);
    const [gone] = game.match.players.splice(3, 1);
    game.state();
    game.match.players.push(player(7, "Late", 1));
    game.state().end(0);
    game.match.players = [];
    game.state();
    expect(gone?.name).toBe("Rival");
    expect(game.last?.players.map(({ name, left }) => [name, left])).toEqual([
      ["Me", false], ["Mate", false], ["Foe", false], ["Rival", true], ["Late", false],
    ]);
    expect(game.last?.teamSize).toBe(2);
  });
});

describe("a match left before the end is a loss", () => {
  const lost = { ending: "left", winner: null, result: "loss" };

  test("even when the player was ahead", () => {
    const game = new Game();
    game.full("A", 0).open("B").kickOff().goal(1).play(30).leave();
    expect(game.last).toMatchObject({ ...lost, me: { mvp: false } });
    expect(game.store.numbers({})).toMatchObject({ numbers: { matches: 2, wins: 1, losses: 1 }, streak: { result: "loss", count: 1 } });
  });

  test("when the game closes", () => {
    const game = new Game();
    game.open("A").kickOff().play(30).leave("connectionLost");
    expect(game.last).toMatchObject(lost);
  });

  test("when another match shows", () => {
    const game = new Game();
    game.open("A").kickOff().play(30).leave("replaced");
    expect(game.last).toMatchObject(lost);
    game.open("B").kickOff().play(30).open("C").kickOff().play(30).end(0);
    expect(game.store.matches({}, 10).matches.map(({ result }) => result)).toEqual(["win", "loss", "loss"]);
  });

  test("but not once it is over", () => {
    const game = new Game();
    game.open("A").kickOff().play(30).end(0).leave();
    expect(game.last).toMatchObject({ ending: "finished", result: "win" });
  });

  test("but not when it was only watched", () => {
    const game = new Game();
    game.open("A", { perspective: "spectator", localPlayer: null }).kickOff().play(30).leave();
    expect(game.last).toMatchObject({ ending: "left", result: null });
  });
});

describe("a player who comes back to the match", () => {
  /** The game may say that the match begins, as the first time, or show it under way. */
  const comeBack = (game: Game, joinedInProgress: boolean) => {
    const { players, teams, clock } = game.match;
    game.wait(MINUTE).open("A", { players, teams, clock, joinedInProgress });
    return game;
  };

  test.each([true, false])("gets the result of its end (joined under way: %s)", (joined) => {
    const game = new Game();
    game.full("Before", 0).open("A").kickOff().goal(5).play(100).leave();
    expect(game.store.current(game.now)).toMatchObject({ numbers: { wins: 1, losses: 1 }, streak: { result: "loss" } });

    // The loss goes away at once, and the others see it.
    const { changes } = game;
    comeBack(game, joined);
    expect(game.changes).toBeGreaterThan(changes);
    expect(game.store.current(game.now)).toMatchObject({ numbers: { wins: 1, losses: 0 }, streak: { result: "win", count: 1 } });

    game.kickOff().goal(1).goal(1).play(100).end(0).leave();
    expect(game.store.matches({}, 10).matches).toHaveLength(2);
    expect(game.last).toMatchObject({ ending: "finished", result: "win", seconds: 200, score: { blue: 2, orange: 1 } });
    expect(game.last?.goals).toHaveLength(3);
    expect(game.store.current(game.now)).toMatchObject({ numbers: { wins: 2, losses: 0 }, streak: { result: "win", count: 2 } });
  });

  test("loses if it leaves again", () => {
    const game = new Game();
    game.open("A").kickOff().play(30).leave();
    comeBack(game, false).kickOff().play(30).leave();
    expect(game.store.matches({}, 10).matches).toHaveLength(1);
    expect(game.last).toMatchObject({ ending: "left", result: "loss" });
  });

  test("only sees the final screen", () => {
    const game = new Game();
    game.open("A").kickOff().play(30).leave();
    game.wait(MINUTE).open("A", { joinedInProgress: true, phase: "ended", winner: 0 }).leave();
    expect(game.last).toMatchObject({ ending: "finished", result: "win" });
  });

  test("keeps the result that the user chose", () => {
    const game = new Game();
    game.open("A").kickOff().play(30).leave();
    game.store.setResult(game.last?.id ?? 0, "loss");
    comeBack(game, false).kickOff().end(0).leave();
    expect(game.last).toMatchObject({ ending: "finished", result: "loss", corrected: true });
  });

  test("but only opened its replay, which changes nothing", () => {
    const game = new Game();
    game.open("A").kickOff().play(30).leave();
    const before = game.last;
    comeBack(game, true).kickOff();
    expect(game.last).toBeNull();
    game.match.savedReplay = { fileName: "", date: "" };
    game.state().wait(5000).leave();
    expect(game.last).toEqual(before);
  });
});

describe("a match without a result", () => {
  test("when BakingCore stops, since the match goes on without it", () => {
    const game = new Game();
    game.open("A").kickOff().play(30).restart();
    expect(game.last).toMatchObject({ ending: "interrupted", result: null });
  });

  test("when the link with another PC is cut", () => {
    const game = new Game(":memory:", "other");
    game.store.configurePc("other", { record: true, mine: true });
    game.open("A").kickOff().play(30).leave("connectionLost");
    expect(game.last).toMatchObject({ ending: "interrupted", result: null });
    game.open("B").kickOff().play(30).leave();
    expect(game.last).toMatchObject({ ending: "left", result: "loss" });
  });

  test("cancelled by the game", () => {
    const game = new Game();
    game.open("A").kickOff().play(30).end(null).leave();
    expect(game.last).toMatchObject({ ending: "cancelled", result: null });
  });

  test("never begun", () => {
    const game = new Game();
    game.open("A").wait(MINUTE).leave();
    expect(game.last).toBeNull();
  });
});

describe("what is not a match of the player", () => {
  test("free play is not recorded", () => {
    const game = new Game();
    game.open("local-1", { guid: null, players: [player(1, "Me", 0)] }).kickOff().goal(1).play(600).leave();
    expect(game.last).toBeNull();
  });

  test("a replay file is not recorded", () => {
    const game = new Game();
    game.open("local-1", { guid: null, savedReplay: { fileName: "x", date: "" } });
    game.event({ type: "replayLoaded", data: { fileName: "x", date: "" } }, true).event({ type: "matchEnded", data: { winner: 0 } }, true);
    game.wait(5000).leave();
    expect(game.last).toBeNull();
  });

  test("a replay file recognised late leaves nothing behind", () => {
    const file = { fileName: "", date: "" };
    const inReplay: Partial<Match> = { phase: "goalReplay", joinedInProgress: true, perspective: "unknown" };
    const game = new Game();
    game.open("A", inReplay).wait(20_000);
    game.recorder.tick(game.now);
    expect(game.last).toBeNull();
    game.match.savedReplay = file;
    game.state().wait(5000).leave();
    expect(game.last).toBeNull();

    // Or left before that.
    game.open("B", inReplay).wait(5000).leave();
    expect(game.last).toBeNull();

    // It looked like a match for a moment, which a crash would have left.
    for (const savedReplay of [null, file]) {
      const game = new Game();
      game.open("C", { joinedInProgress: true }).kickOff();
      game.match.savedReplay = savedReplay;
      game.state().store.closeOpen();
      expect(game.last === null).toBe(savedReplay !== null);
    }
  });

  test("the replay of a recorded match leaves it as it was", () => {
    const game = new Game();
    game.full("A", 0);
    const before = game.last;
    game.open("A", { phase: "goalReplay", joinedInProgress: true });
    game.match.savedReplay = { fileName: "", date: "" };
    game.state().wait(5000).leave();
    expect(game.last).toEqual(before);
  });

  test("a match joined during the replay of a goal is recorded", () => {
    const game = new Game();
    game.open("A", { phase: "goalReplay", joinedInProgress: true });
    expect(game.last).toBeNull();
    game.match.phase = "countdown";
    game.state().kickOff().play(60).end(1).leave();
    expect(game.last).toMatchObject({ winner: 1, ending: "finished" });
  });

  test("a watched match is kept but does not count", () => {
    const game = new Game();
    game.full("A", 0, { perspective: "spectator", localPlayer: null });
    expect(game.last).toMatchObject({ team: null, me: null, result: null, counted: false, winner: 0 });
    expect(game.store.numbers({}).numbers.matches).toBe(0);
  });

  test("an offline match counts only if the user wants it", () => {
    const game = new Game();
    const bots = [player(5, "Bot", 1, "Unknown|0|0"), player(6, "Bot 2", 1, "Unknown|0|0")];
    game.full("local-1", 0, { guid: null, players: [player(1, "Me", 0), ...bots] });
    expect(game.last?.players.map(({ id }) => id)).toEqual(["Steam|100|0", null, null]);
    expect(game.store.numbers({}).numbers.matches).toBe(0);
    game.store.configure({ countOffline: true });
    expect(game.store.numbers({}).numbers.matches).toBe(1);
  });
});

test("recognises the player's account when the game does not say who plays", () => {
  const game = new Game();
  game.full("A", 0);
  game.full("B", 1, { perspective: "unknown", localPlayer: null });
  expect(game.last).toMatchObject({ team: 0, result: "loss" });
});

describe("after a cut", () => {
  test("a match goes on when the plugin starts again", () => {
    const game = new Game();
    game.open("A").kickOff().play(100).goal(1);
    game.restart();
    expect(game.last?.ending).toBe("interrupted");
    game.state().play(200).goal(1).end(0);
    expect(game.store.matches({}, 10).matches).toHaveLength(1);
    expect(game.last).toMatchObject({ result: "win", seconds: 300, partial: false, players: { length: 4 } });
    expect(game.last?.goals).toHaveLength(2);
  });

  test("a match goes on when the connection comes back later", () => {
    const game = new Game();
    game.open("A").kickOff().play(100).leave("connectionLost").wait(MINUTE);
    game.match = { ...game.match, joinedInProgress: true, startedAt: game.now };
    game.state().event({ type: "matchStarted" }).state().play(50).end(1);
    expect(game.store.matches({}, 10).matches).toHaveLength(1);
    expect(game.last).toMatchObject({ result: "loss", seconds: 150 });
  });

  test("a finished match found again on its final screen does not change", () => {
    const game = new Game();
    game.open("A").kickOff().play(100).goal(1).end(0);
    const before = game.last;
    game.restart();
    game.wait(3000).state().wait(1000);
    game.recorder.tick(game.now);
    game.leave();
    expect(game.last).toEqual(before);
  });

  test("another match with the same key is a new one", () => {
    const game = new Game();
    game.full("A", 0).wait(MINUTE).full("A", 1);
    expect(game.store.matches({}, 10).matches.map(({ result }) => result)).toEqual(["loss", "win"]);
  });

  test("a match that disappears without a word is closed", () => {
    const game = new Game();
    game.open("A").kickOff().play(20).state({ connection: "searching", match: null }).wait(4000);
    game.recorder.tick(game.now);
    expect(game.last?.ending).toBe("interrupted");
  });

  test("moving to another game and coming back gives two matches", () => {
    const game = new Game();
    game.open("A").kickOff().play(20);
    const first = game.match;
    game.open("B").kickOff().play(20);
    const second = game.match;
    game.match = first;
    game.state().play(20).end(0);
    game.match = second;
    game.state().end(1);
    expect(game.store.matches({}, 10).matches.map(({ result }) => result)).toEqual(["loss", "win"]);
  });
});

test("a match removed while it is played does not come back", () => {
  const game = new Game();
  game.open("A").kickOff().play(20).end(0);
  const id = game.last?.id as number;
  game.recorder.forget("A");
  game.store.deleteMatch(id);
  game.state().leave();
  expect(game.last).toBeNull();
});

test("knows accounts from bots", () => {
  expect(accountOf("Steam|76561198000000000|0")).toBe("Steam|76561198000000000|0");
  expect(accountOf("Epic|a1b2|0")).toBe("Epic|a1b2|0");
  expect(accountOf("Unknown|0|0")).toBeNull();
  expect(accountOf("")).toBeNull();
});
