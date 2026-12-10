import assert from 'node:assert/strict';
import { browserTest, clickVisible, paint } from './p1-browser-context.mjs';

browserTest({
  id: 'p1-recent-text-selection-settings',
  name: 'Recent text selection keeps Text and Settings responsive',
  category: 'e2e-feature',
  device: 'Desktop',
  viewport: { width: 1280, height: 800, deviceScaleFactor: 1 },
}, async ({ browser: session, step }) => {
  await step('Select Recent text and toggle the direction control', async () => {
    await paint.open({ width: 1280, height: 800, deviceScaleFactor: 1 });
    await paint.selectTool('text');
    const canvas = await paint.canvasGeometry();
    await session.mouseClick({
      x: canvas.left + canvas.width * 0.7,
      y: canvas.top + canvas.height * 0.4,
    });
    await session.waitForFunction('document.querySelector("#text-editor-input") !== null');
    const selected = await session.evaluate(`(() => {
      window.__selectionFreezeErrors = [];
      window.addEventListener('error', (event) => window.__selectionFreezeErrors.push(event.message));
      window.addEventListener('unhandledrejection', (event) => window.__selectionFreezeErrors.push(String(event.reason)));
      const trigger = document.querySelector('#text-history-select-trigger');
      trigger.style.userSelect = 'all';
      const range = document.createRange();
      range.selectNodeContents(trigger);
      const selection = window.getSelection();
      selection.removeAllRanges();
      selection.addRange(range);
      return selection.toString();
    })()`);
    assert.equal(selected, 'Recent text');

    await clickVisible('.text-editor-direction');
    await clickVisible('.text-editor-direction');
    assert.equal(
      await session.evaluate('document.querySelector("#text-editor-input") !== null'),
      true,
    );
  });

  await step('Open and close Settings repeatedly without freezing the editor', async () => {
    for (let cycle = 0; cycle < 2; cycle += 1) {
      await clickVisible('#btn-settings');
      await session.waitForFunction('document.querySelector("#settings-dialog")?.open === true');
      await clickVisible('#settings-dialog .settings-close');
      await session.waitForFunction('document.querySelector("#settings-dialog")?.open === false');
    }

    assert.deepEqual(await session.evaluate(`({
      readyState: document.readyState,
      canvasPresent: Boolean(document.querySelector('#paint-canvas')),
      editorPresent: Boolean(document.querySelector('#text-editor-input')),
      settingsClosed: document.querySelector('#settings-dialog')?.open === false,
      errors: window.__selectionFreezeErrors,
    })`), {
      readyState: 'complete',
      canvasPresent: true,
      editorPresent: true,
      settingsClosed: true,
      errors: [],
    });
  });
});
