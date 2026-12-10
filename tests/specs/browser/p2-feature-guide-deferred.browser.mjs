import assert from 'node:assert/strict';
import { browser, browserTest, paint } from './p1-browser-context.mjs';

browserTest({
  id: 'p2-feature-guide-deferred',
  name: 'First-use help remains hidden until its P2 redesign',
  category: 'e2e-accessibility',
  device: 'Desktop',
  viewport: { width: 1280, height: 800, deviceScaleFactor: 1 },
}, async ({ browser: session, step }) => {
  await step('Keep the deferred feature guide out of the P1 interface', async () => {
    await paint.open({ width: 1280, height: 800, deviceScaleFactor: 1 });
    const state = await session.evaluate(`(() => {
      const help = document.querySelector('#first-use-help-button');
      const group = help?.closest('.ribbon-group-help');
      const dialog = document.querySelector('#feature-guide-dialog');
      return {
        groupHidden: group?.hidden === true,
        separatorHidden: document.querySelector('.separator-after-color-inspector')?.hidden === true,
        entrypointVisible: Boolean(help?.getClientRects().length),
        dialogOpen: dialog?.open === true,
      };
    })()`);
    assert.deepEqual(state, {
      groupHidden: true,
      separatorHidden: true,
      entrypointVisible: false,
      dialogOpen: false,
    });
  });
});
