import { expect, test } from "./setup.ts";

/** Short matches, so that several fit in a test. */
test.use({ scenario: { matchSeconds: 60, steps: [{ at: 10, do: "goal", team: 0 }] } });

test("shows the session, which follows the matches", async ({ app, page }) => {
  await page.goto(app.panel);
  await app.matches(2);
  const rows = page.getByRole("button", { name: /Ranked 2v2/ });
  await expect.poll(() => rows.count()).toBeGreaterThanOrEqual(2);
  await expect(page.getByRole("strong").filter({ hasText: "100%" })).toBeVisible();

  await page.getByRole("button", { name: "New session" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Begin" }).click();
  await expect.poll(async () => (await app.call("sessions", null)).sessions.length).toBe(2);
});

test("opens a match, corrects it and deletes it", async ({ app, page }) => {
  const id = (await app.matches(1)).at(-1)?.id ?? 0;
  await page.goto(app.panel);
  await page.getByRole("button", { name: "History" }).click();
  await page.getByRole("button", { name: /Ranked 2v2/ }).last().click();
  await expect(page.getByRole("cell", { name: "Croissant" })).toBeVisible();

  await page.getByRole("button", { name: "Loss" }).click();
  await expect(page.getByRole("button", { name: "Loss" })).toHaveAttribute("aria-pressed", "true");
  expect(await app.call("match", { id })).toMatchObject({ result: "loss", corrected: true });

  await page.getByRole("button", { name: "Delete this match" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Delete" }).click();
  await expect(page.getByRole("button", { name: "Delete this match" })).toBeHidden();
  expect(await app.call("match", { id })).toBeNull();
});

test("goes from a player to their matches", async ({ app, page }) => {
  await app.matches(1);
  await page.goto(app.panel);
  await page.getByRole("button", { name: "Players" }).click();
  await page.getByRole("searchbox").fill("pret");
  await expect(page.getByRole("row")).toHaveCount(2);
  await page.getByRole("button", { name: "Pretzel" }).click();
  await expect(page.getByRole("button", { name: /With Pretzel/ })).toBeVisible();
  await expect(page.getByRole("button", { name: /Ranked 2v2/ }).first()).toBeVisible();
  await page.getByLabel("Result", { exact: true }).selectOption("loss");
  await expect(page.getByText("No match fits these filters")).toBeVisible();
});

test("draws the statistics", async ({ app, page }) => {
  await app.matches(1);
  await page.goto(app.panel);
  await page.getByRole("button", { name: "Statistics" }).click();
  await expect(page.getByRole("img", { name: /Wins \d+, Losses 0/ })).toBeVisible();
  await expect(page.getByRole("cell", { name: "DFH Stadium" })).toBeVisible();
});

test("keeps the settings", async ({ app, page }) => {
  await page.goto(app.panel);
  await page.getByRole("button", { name: "Settings" }).click();
  await page.getByLabel("Begin a new session after").fill("2.5");
  await page.getByLabel("Count offline matches").check();
  await page.reload();
  await page.getByRole("button", { name: "Settings" }).click();
  await expect(page.getByLabel("Begin a new session after")).toHaveValue("2.5");
  await expect(page.getByLabel("Count offline matches")).toBeChecked();
});

test("finds the replay of a match, shows it and opens it", async ({ app, page }) => {
  await app.matches(1);
  await page.goto(app.panel);
  await page.getByRole("button", { name: "History" }).click();
  await page.getByRole("button", { name: /Ranked 2v2/ }).last().click();
  const card = page.getByRole("region", { name: "Replay of this match" });
  await expect(card).toContainText("Is it the right one?");
  await card.getByRole("button", { name: "Yes" }).click();
  await card.getByRole("button", { name: "See the analysis" }).click();
  await expect.poll(() => app.asked()).toEqual({ name: "show", input: { source: "local", name: "ABC" } });

  await card.getByRole("button", { name: "Open in the game" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Open in the game" }).click();
  await expect(card).toContainText("Opened in the game");
  expect(app.asked()?.input).toMatchObject({ evenPlaying: true });
});

test("shows what was seen of a match without a replay", async ({ app, page }) => {
  await app.matches(1);
  await page.goto(app.panel);
  await page.getByRole("button", { name: "History" }).click();
  await page.getByRole("button", { name: /Ranked 2v2/ }).last().click();
  const card = page.getByRole("region", { name: "Replay of this match" });
  await card.getByRole("button", { name: "No", exact: true }).click();
  await expect(card).toContainText("No replay yet");
  await card.getByRole("button", { name: "See the analysis" }).click();
  await expect.poll(() => app.asked()?.input).toMatchObject({ analysis: { touches: [[0.5, 0.5, 0]] } });
});

test("reminds of the matches without a replay", async ({ app, page }) => {
  await app.matches(1);
  await page.goto(app.panel);
  await page.getByRole("button", { name: /Ranked 2v2/ }).first().click();
  const card = page.getByRole("region", { name: "Replay of this match" });
  await card.getByRole("button", { name: "No", exact: true }).click();
  await expect(card).toContainText("No replay yet");
  await page.goto(app.panel);
  await page.reload();
  const reminder = page.getByRole("group").filter({ hasText: /without (its|their) replay/ });
  await reminder.getByText(/without (its|their) replay/).click();
  await reminder.getByRole("button", { name: /Ranked 2v2/ }).first().click();
  await expect(card).toContainText("No replay yet");
});

test.describe(() => {
  test.use({ withReplays: false });
  test("works without the Replays plugin", async ({ app, page }) => {
    await app.matches(1);
    await page.goto(app.panel);
    await page.getByRole("button", { name: /Ranked 2v2/ }).first().click();
    await expect(page.getByRole("cell", { name: "Croissant" })).toBeVisible();
    const card = page.getByRole("region", { name: "Replay of this match" });
    await expect(card).toContainText("With the Replays plugin");
    await expect(card.getByRole("button")).toHaveCount(0);
  });
});

test("adds a console match, unless the user does not want it", async ({ app, page }) => {
  await page.goto(app.panel);
  await app.playOnConsole();
  await page.getByRole("button", { name: "History" }).click();
  await page.getByRole("button", { name: /Ranked 1v1.*From a replay/ }).click();
  await expect(page.getByRole("row", { name: /Brioche/ })).toContainText("Epic save");
  await page.getByRole("button", { name: "Delete this match" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Delete" }).click();
  await page.getByRole("button", { name: "Settings" }).click();
  // Each choice makes the plugin look again.
  await page.getByLabel("Add the matches of my replays").uncheck();
  await page.getByLabel("Add the matches of my replays").check();
  await app.matches(1);
  expect((await app.call("matches", null)).matches.filter(({ replay }) => replay)).toEqual([]);
});
