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
    <h2 id="dialog-title" class="tall">{title}</h2>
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
    padding: 20px 22px;
    border: 0;
    background: var(--ground);
    color: var(--text);
  }
  dialog::backdrop {
    background: rgb(0 0 0 / 0.7);
  }
  form {
    display: grid;
    gap: 8px;
  }
  div {
    display: flex;
    justify-content: flex-end;
    gap: 6px;
    margin-top: 10px;
  }
</style>
