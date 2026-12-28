// What all forms for a new password have in common.
import { field } from '../../../../../00_foundation/02_code/packages/browser/form.mjs';
import { html } from '../../../../../00_foundation/02_code/packages/browser/html.mjs';

/** name: of the new password in the API. */
export const newPasswordFields = (name) => html`
  ${field({
    ...{ name, label: 'New password', type: 'password', autocomplete: 'new-password' },
    hint: 'At least 12 characters. Several words are easy to remember.',
  })}
  ${field({ name: 'repeated', label: 'Repeat the new password', type: 'password', autocomplete: 'new-password' })}`;

export const checkRepeated = (password, repeated) =>
  password === repeated ? {} : { repeated: 'The two passwords are not the same.' };

/** So that a password manager knows for whom a password is. */
export const userNameField = (email) => html`<input class="sr" name="username" autocomplete="username"
  value="${email}" readonly tabindex="-1" aria-hidden="true">`;
