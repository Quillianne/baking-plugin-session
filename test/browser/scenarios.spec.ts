import { expect, test } from "./setup.ts";

test("a played match", async ({ app }) => {
  const match = (await app.matches(1)).at(-1);
  expect(match).toMatchObject({
    ending: "finished", result: "win", team: 0, score: { blue: 3, orange: 2 }, teamSize: 2, online: true,
  });
  // At this speed, a few seconds go by while the plugin starts.
  expect(match?.seconds).toBeGreaterThan(270);
  expect(match?.seconds).toBeLessThanOrEqual(300);
  const details = await app.call("match", { id: match?.id ?? 0 });
  expect(details?.goals).toHaveLength(5);
  expect(details?.players.filter(({ me }) => me)).toHaveLength(1);
  const goals = details?.players.reduce((sum, player) => sum + player.goals, 0);
  expect(goals).toBe(5);
});

test.describe(() => {
  test.use({ scenario: "overtime" });
  test("a watched match with overtime", async ({ app }) => {
    const match = (await app.matches(1)).at(-1);
    expect(match).toMatchObject({ overtime: true, team: null, result: null, counted: false, score: { blue: 1, orange: 2 } });
    expect((await app.call("numbers", null)).numbers.matches).toBe(0);
  });
});

test.describe(() => {
  test.use({ scenario: "disconnect" });
  test("a match with a cut", async ({ app }) => {
    const match = (await app.matches(1)).at(-1);
    expect(match).toMatchObject({ ending: "finished", result: "win", score: { blue: 2, orange: 0 } });
  });
});

test.describe(() => {
  test.use({ scenario: "cancelled" });
  test("a cancelled match", async ({ app }) => {
    // Not the first: its player may leave while the plugin still starts.
    const match = (await app.matches(2)).at(-2);
    expect(match).toMatchObject({ ending: "cancelled", result: null });
    const details = await app.call("match", { id: match?.id ?? 0 });
    expect(details?.players.filter(({ left }) => left)).toHaveLength(1);
  });
});

test.describe(() => {
  test.use({ scenario: "offline" });
  test("an offline match", async ({ app }) => {
    const match = (await app.matches(1)).at(-1);
    expect(match).toMatchObject({ online: false, counted: false, teamSize: 1 });
    await app.call("configure", { countOffline: true });
    expect((await app.call("numbers", null)).numbers.matches).toBeGreaterThan(0);
  });
});

test.describe(() => {
  test.use({ scenario: "replay" });
  test("a replay file is not a match", async ({ app, page }) => {
    // Long enough for a whole replay at this speed.
    await page.waitForTimeout(15_000);
    expect((await app.call("matches", null)).matches).toEqual([]);
  });
});
