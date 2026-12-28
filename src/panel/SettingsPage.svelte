<script lang="ts">
  import type { Settings } from "../../contract/index.d.ts";
  import type { History } from "./history.svelte.ts";
  import { t } from "./language.ts";
  import Problem from "./Problem.svelte";

  const { history }: { history: History } = $props();

  let problem = $state<string>();

  async function configure(changes: Partial<Settings>) {
    try {
      await history.call("configure", changes);
      problem = undefined;
    } catch (error) {
      problem = error instanceof Error ? error.message : String(error);
    }
  }
</script>

{#if history.settings}
  <div class="stack">
    <div class="card">
      <label>
        <span>{t("pause")}<small>{t("pauseHelp")}</small></span>
        <span class="value">
          <input
            type="number"
            min="0.5"
            max="48"
            step="0.5"
            value={history.settings.pauseHours}
            onchange={({ currentTarget: input }) => {
              if (input.checkValidity() && input.value) void configure({ pauseHours: input.valueAsNumber });
              else input.value = String(history.settings?.pauseHours);
            }}
          />
          {t("hours")}
        </span>
      </label>
      <label>
        <span>{t("countOffline")}<small>{t("countOfflineHelp")}</small></span>
        <input
          type="checkbox"
          checked={history.settings.countOffline}
          onchange={({ currentTarget }) => void configure({ countOffline: currentTarget.checked })}
        />
      </label>
    </div>
    <Problem message={problem} />
    <p class="soft">{t("privacy")}</p>
  </div>
{/if}

<style>
  .card {
    padding: 4px 20px;
  }
  label {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 24px;
    padding: 16px 0;
  }
  label + label {
    border-top: 1px solid var(--line);
  }
  small {
    display: block;
    max-width: 60ch;
    color: var(--soft);
    font-size: 13px;
  }
  .value {
    display: flex;
    align-items: center;
    gap: 8px;
  }
  input[type="number"] {
    width: 80px;
  }
</style>
