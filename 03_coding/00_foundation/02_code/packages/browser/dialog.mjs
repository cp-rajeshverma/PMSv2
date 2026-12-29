// One dialog on top of the page, for a short form or a confirmation. Esc and Cancel close it without a change.
import { noticePlace, startForm } from './form.mjs';
import { html, show } from './html.mjs';

/**
 * Gives true when it was confirmed and "send" went well, false when it was closed.
 * content: what stands above the buttons. confirm: the words of its button, red with isDanger. check and send: see startForm.
 * signal: closes it when the question has become pointless. start(dialog): makes its content work, once it is shown.
 */
export function openDialog({ title, content, confirm, isDanger = false, check, send, signal, start = () => {} }) {
  const dialog = document.createElement('dialog');
  dialog.setAttribute('aria-labelledby', 'dialog-title');
  show(
    dialog,
    html`<h2 id="dialog-title">${title}</h2>${noticePlace}<form novalidate>${content}
      <div class="row"><button type="button" data-cancel>Cancel</button><button class="${isDanger ? 'danger' : 'primary'}">${confirm}</button></div></form>`,
  );
  document.body.append(dialog);

  let sending; // while it runs, the dialog stays: closing it could not take back what is on its way
  let isDone = false;
  const cancel = () => sending || dialog.close();
  dialog.querySelector('[data-cancel]').onclick = cancel;
  dialog.addEventListener('cancel', (event) => {
    if (sending) event.preventDefault();
  });
  // Another page came behind it, for example with the back button.
  const leave = () => dialog.close();
  addEventListener('hashchange', leave);
  signal?.addEventListener('abort', leave);
  startForm(dialog, {
    check,
    async send(values) {
      sending = send(values);
      try {
        await sending;
        isDone = true;
      } finally {
        sending = undefined;
      }
      dialog.close();
    },
  });
  return new Promise((closed) => {
    dialog.addEventListener('close', async () => {
      removeEventListener('hashchange', leave);
      dialog.remove();
      await sending?.catch(() => {}); // a browser closes it at the second Esc in any case
      closed(isDone);
    });
    dialog.showModal();
    // Not a field that only a password manager reads.
    dialog.querySelector('input:not([aria-hidden]), textarea')?.focus();
    start(dialog);
  });
}
