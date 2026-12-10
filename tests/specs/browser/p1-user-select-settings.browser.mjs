import assert from 'node:assert/strict';
import { browser, browserTest, clickVisible, paint } from './p1-browser-context.mjs';

browserTest({
  id: 'p1-user-select-settings',
  name: 'Applying user-select all to a Settings heading keeps navigation responsive',
  category: 'e2e-feature',
  device: 'Desktop',
  viewport: { width: 1280, height: 800, deviceScaleFactor: 1 },
}, async ({ browser: session, step }) => {
  await step('Select Settings heading text with user-select all enabled', async () => {
    await paint.open({ width: 1280, height: 800, deviceScaleFactor: 1 });
    await clickVisible('#btn-settings');
    await session.waitForFunction('document.querySelector("#settings-dialog")?.open === true');

    const target = await session.evaluate(`(() => {
      const reported = document.querySelector('[data-tag="dom-h3-settings-panel"]');
      const heading = reported
        || document.querySelector('#settings-dialog .settings-body:not([hidden]) > h3');
      if (!heading) return null;
      heading.style.setProperty('user-select', 'all', 'important');
      heading.style.setProperty('-webkit-user-select', 'all', 'important');
      const range = document.createRange();
      range.selectNodeContents(heading);
      const selection = window.getSelection();
      selection.removeAllRanges();
      selection.addRange(range);
      return {
        selector: reported ? '[data-tag="dom-h3-settings-panel"]' : 'active Settings panel heading',
        text: heading.textContent.trim(),
        selectedText: selection.toString(),
        bounds: (() => {
          const rect = heading.getBoundingClientRect();
          return {
            left: rect.left,
            right: rect.right,
            top: rect.top,
            bottom: rect.bottom,
          };
        })(),
      };
    })()`);
    assert.ok(target, 'a visible Settings heading exists');
    assert.ok(target.text, 'the heading has selectable text');
    assert.equal(target.selectedText, target.text, 'the complete heading text is selected');
    await session.evaluate('window.getSelection()?.removeAllRanges()');
    await session.mouseDrag({
      fromX: target.bounds.left + 1,
      fromY: (target.bounds.top + target.bounds.bottom) / 2,
      toX: target.bounds.right - 1,
      toY: (target.bounds.top + target.bounds.bottom) / 2,
    });
    assert.equal(
      await session.evaluate('window.getSelection()?.toString()'),
      target.text,
      'mouse selection on the styled heading remains available',
    );
  });

  await step('Switch Settings tabs and close the dialog after selection', async () => {
    await clickVisible('#settings-tab-tools');
    await session.waitForFunction(
      'document.querySelector("#settings-tab-tools")?.getAttribute("aria-selected") === "true"',
    );
    assert.equal(
      await session.evaluate('document.querySelector("#settings-dialog")?.open'),
      true,
    );
    await clickVisible('#settings-dialog .settings-close');
    await session.waitForFunction('document.querySelector("#settings-dialog")?.open === false');

    await paint.selectTool('text');
    await paint.assertActiveTool('text');
    const responsive = await session.evaluate(`(() => ({
      canvasReady: document.querySelector('#paint-canvas')?.width > 0,
      settingsClosed: document.querySelector('#settings-dialog')?.open === false,
    }))()`);
    assert.deepEqual(responsive, {
      canvasReady: true,
      settingsClosed: true,
    });
  });
});
