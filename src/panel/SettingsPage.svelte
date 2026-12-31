<script lang="ts">
  import type { OwnAccount, Settings } from "../../contract/index.d.ts";
  import Dialog from "./Dialog.svelte";
  import { countMatches } from "./format.ts";
  import { Asked, type History } from "./history.svelte.ts";
  import { t } from "./language.ts";
  import Problem from "./Problem.svelte";

  const { history }: { history: History } = $props();

  let problem = $state<string>();

  let removing = $state<OwnAccount>();

  const accounts = new Asked(async () => {
    void history.revision;
    return history.call("accounts", null);
  });

  /** The one that BakingCore has may be there before any match. */
  const nameOf = ({ id, name }: OwnAccount) =>
    name || history.kept?.mine.find((kept) => `${kept.id}|0`.toLowerCase() === id.toLowerCase())?.name || id;

  const configure = (changes: Partial<Settings>) => attempt(() => history.call("configure", changes));

  async function attempt(action: () => Promise<unknown>) {
    try {
      await action();
      problem = undefined;
    } catch (error) {
      problem = error instanceof Error ? error.message : String(error);
    }
  }
</script>

{#if history.settings}
  <main class="stack">
    <h1>{t("title")}</h1>
    <div>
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
      <label>
        <span>{t("addReplays")}<small>{t("addReplaysHelp")}</small></span>
        <input
          type="checkbox"
          checked={history.settings.addReplays}
          onchange={({ currentTarget }) => void configure({ addReplays: currentTarget.checked })}
        />
      </label>
    </div>
    <section class="card">
      <h2>{t("pcs")}</h2>
      <p class="soft">{t("pcsHelp")}</p>
      <div>
        {#each history.pcs as { source, name, record, mine } (source)}
          {const title = $derived(source === "local" ? t("thisPc") : name || t("otherPc"))}
          <div class="line" role="group" aria-label={title}>
            <strong>{title}</strong>
            <label>
              <input
                type="checkbox"
                checked={record}
                onchange={({ currentTarget }) =>
                  attempt(() => history.call("configurePc", { source, record: currentTarget.checked }))}
              />
              {t("recordPc")}
            </label>
            <label>
              <input
                type="checkbox"
                checked={record && mine}
                disabled={!record}
                onchange={({ currentTarget }) =>
                  attempt(() => history.call("configurePc", { source, mine: currentTarget.checked }))}
              />
              {t("minePc")}
            </label>
          </div>
        {/each}
      </div>
    </section>
    {#if accounts.value?.length}
      <section class="card">
        <h2>{t("accounts")}</h2>
        <p class="soft">{t(history.kept ? "accountsKept" : "accountsHelp")}</p>
        <div>
          {#each accounts.value as account (account.id)}
            <div class="line">
              <strong>{nameOf(account)}</strong>
              <span class="soft">{countMatches(account.matches)}</span>
              {#if !history.kept}
                <button class="plain" onclick={() => (removing = account)}>{t("notMe")}</button>
              {/if}
            </div>
          {/each}
        </div>
      </section>
    {/if}
    <Problem message={problem ?? accounts.error} />
    <p class="soft">{t("privacy")}</p>
  </main>
{/if}

{#if removing}
  {const { id, name } = $derived(removing)}
  <Dialog
    title={t("notMeAsk", { name: name || id })}
    help={t("notMeHelp")}
    action={t("remove")}
    danger
    confirm={() => void attempt(() => history.call("removeAccount", { id }))}
    close={() => (removing = undefined)}
  />
{/if}

<style>
  main {
    max-width: 1200px;
    padding: 9px 24px 24px;
  }
  section {
    display: grid;
    gap: 2px;
  }
  section > div {
    margin-top: 4px;
  }
  .line {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 8px 24px;
    min-height: 40px;
    padding: 5px 0;
  }
  .line strong {
    flex: 1;
    font-weight: 600;
  }
  .line label {
    display: flex;
    align-items: center;
    gap: 8px;
  }
  .stack > div > label {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 24px;
    padding: 8px 0;
  }
  .line + .line,
  label + label:not(.line label) {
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
