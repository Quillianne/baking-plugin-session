/** Runs the plugin in the real BakingCore, with simulated matches. */

import { spawn } from "node:child_process";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { test as base, expect } from "@playwright/test";
import { Baking } from "@bakingcore/sdk";
import type { Functions } from "../../contract/index.d.ts";

export interface App {
  /** Address of the panel. */
  panel: string;
  /** Address of the page of settings. */
  settings: string;
  call<N extends keyof Functions>(name: N, input: Functions[N][0]): Promise<Functions[N][1]>;
  /** What the stand-in for the Replays plugin was asked last. */
  asked(): { name: string; input: Record<string, unknown> } | undefined;
  /** A match that only its replay tells about. */
  playOnConsole(): Promise<unknown>;
  /** Waits until this many matches are over. */
  matches(count: number): Promise<Functions["matches"][1]["matches"]>;
}

/** The match to simulate: the name of a scenario, or what is in its file. */
export const test = base.extend<{ scenario: string | object; withReplays: boolean; app: App }>({
  scenario: ["player", { option: true }],
  /** With the stand-in for the Replays plugin. */
  withReplays: [true, { option: true }],

  app: async ({ scenario, withReplays, page }, use) => {
    const home = await mkdtemp(join(tmpdir(), "baking-session-"));
    let match = scenario;
    if (typeof match !== "string") {
      const file = join(home, "scenario.json");
      await writeFile(file, JSON.stringify(match));
      match = file;
    }
    const plugin = fileURLToPath(new URL("../..", import.meta.url));
    const replays = fileURLToPath(new URL("../replays", import.meta.url));
    const child = spawn(
      process.env.BAKING ?? "baking",
      ["dev", "--port", "0", "--speed", "30", "--scenario", match as string, plugin, ...(withReplays ? [replays] : [])],
      { env: { ...process.env, HOME: home, USERPROFILE: home } },
    );
    let output = "";
    const address = new Promise<[panel: string, settings: string]>((resolve, reject) => {
      const read = (chunk: Buffer) => {
        output += String(chunk);
        const [panel, settings] = ["Panel", "Settings"].map(
          (kind) => new RegExp(`${kind} "My matches": (\\S+)`).exec(output)?.[1],
        );
        if (panel && settings) resolve([panel, settings]);
      };
      child.stdout.on("data", read);
      child.stderr.on("data", read);
      child.on("error", reject);
      child.on("exit", () => reject(new Error(`BakingCore stopped:\n${output}`)));
    });
    const errors: Error[] = [];
    page.on("pageerror", (error) => errors.push(error));
    try {
      const [panel, settings] = await address;
      const { host, hash } = new URL(panel);
      const token = new URLSearchParams(hash.slice(1)).get("token") ?? "";
      const baking = await Baking.open(`ws://${host}/api`, token);
      const call: App["call"] = (name, input) => baking.call(`baking.session@1/${name}`, input);
      let asked: ReturnType<App["asked"]>;
      if (withReplays) baking.watch<NonNullable<typeof asked>>("baking.replays@1/asked", (next) => (asked = next));
      await use({
        panel,
        settings,
        call,
        asked: () => asked,
        playOnConsole: () => baking.call("baking.replays@1/playOnConsole", null),
        async matches(count) {
          await expect
            .poll(async () => (await call("matches", null)).matches.length, { timeout: 30_000 })
            .toBeGreaterThanOrEqual(count);
          return (await call("matches", null)).matches;
        },
      });
    } finally {
      if (child.pid !== undefined && child.exitCode === null) {
        const stopped = new Promise((resolve) => child.once("exit", resolve));
        // `baking dev` misses a signal that comes while it is busy.
        const insist = setInterval(() => child.kill("SIGINT"), 500);
        child.kill("SIGINT");
        await stopped;
        clearInterval(insist);
      }
      await rm(home, { recursive: true, force: true });
    }
    expect(errors).toEqual([]);
  },
});

export { expect };
