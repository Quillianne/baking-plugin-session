<script lang="ts">
  import { t } from "./language.ts";

  interface Props {
    title: string;
    help: string;
    action: string;
    danger?: boolean;
    confirm: () => void;
    close: () => void;
  }
  const { title, help, action, danger = false, confirm, close }: Props = $props();

  const open = (dialog: HTMLDialogElement) => dialog.showModal();
</script>

<dialog {@attach open} onclose={close} aria-labelledby="dialog-title">
  <form method="dialog">
    <h2 id="dialog-title">{title}</h2>
    <p class="soft">{help}</p>
    <div>
      <button class="plain">{t("cancel")}</button>
      <button class="plain {danger ? 'danger' : 'main'}" onclick={confirm}>{action}</button>
    </div>
  </form>
</dialog>

<style>
  dialog {
    width: min(420px, calc(100% - 48px));
    padding: 24px;
    border: 1px solid var(--line);
    border-radius: 12px;
    background: var(--surface);
    color: var(--text);
  }
  dialog::backdrop {
    background: #0008;
  }
  form {
    display: grid;
    gap: 12px;
  }
  div {
    display: flex;
    justify-content: flex-end;
    gap: 8px;
    margin-top: 8px;
  }
</style>
