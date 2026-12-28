// The small script that everybody gets (AD-3). Nothing of the application may be imported here.
import { openFrame } from '../../packages/browser/frame.mjs';
import { html } from '../../packages/browser/html.mjs';

// Until the pages for signing in are built.
const page = () => ({
  title: 'Sign in to SIA',
  content: html`<div class="card"><p>This page is not built yet.</p></div>`,
});
openFrame({ name: 'SIA', longName: 'SDLC In Action', routes: [[/^/, page]] });
