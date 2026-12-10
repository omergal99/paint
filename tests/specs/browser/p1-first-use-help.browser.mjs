import assert from 'node:assert/strict';
import { browser, browserTest, clickVisible, paint } from './p1-browser-context.mjs';

browserTest({
  id: 'p1-first-use-help',
  name: 'First-use help follows Color Inspector and remains reachable in narrow RTL ribbons',
  category: 'e2e-accessibility',
  device: 'Desktop and mobile emulation',
  viewport: { width: 1280, height: 800, deviceScaleFactor: 1 },
}, async ({ browser: session, step }) => {
  await step('Keep the help action ordered after the Color Inspector and keyboard reachable', async () => {
    await paint.open({ width: 1280, height: 800, deviceScaleFactor: 1 });
    assert.equal(
      await session.evaluate('document.querySelector("#status-flash")?.textContent'),
      '',
      'the loading message should clear when the editor is ready',
    );
    const followsInspector = await session.evaluate(`(() => {
      const inspector = document.querySelector('#color-inspector');
      const help = document.querySelector('#first-use-help-button');
      return Boolean(inspector && help
        && (inspector.compareDocumentPosition(help) & Node.DOCUMENT_POSITION_FOLLOWING));
    })()`);
    assert.equal(followsInspector, true);

    for (const width of [320, 390, 1280]) {
      for (const direction of ['ltr', 'rtl']) {
        await session.setViewport({
          width,
          height: 844,
          mobile: width < 500,
          deviceScaleFactor: 1,
        });
        await session.evaluate(`document.documentElement.dir = ${JSON.stringify(direction)};
          document.querySelector('[data-tag="ci-copy-rgb"]')?.focus();`);
        await session.send('Input.dispatchKeyEvent', {
          type: 'keyDown',
          key: 'Tab',
          code: 'Tab',
          windowsVirtualKeyCode: 9,
        });
        await session.send('Input.dispatchKeyEvent', {
          type: 'keyUp',
          key: 'Tab',
          code: 'Tab',
          windowsVirtualKeyCode: 9,
        });
        const reachable = await session.evaluate(`(() => {
          const help = document.querySelector('#first-use-help-button');
          const button = help.getBoundingClientRect();
          const ribbon = document.querySelector('#ribbon').getBoundingClientRect();
          const inspector = document.querySelector('#color-inspector').getBoundingClientRect();
          return {
            focused: document.activeElement === help,
            named: Boolean(help.textContent.trim() || help.getAttribute('aria-label') || help.title),
            effectiveDirection: getComputedStyle(document.querySelector('#ribbon')).direction,
            flexDirection: getComputedStyle(document.querySelector('#ribbon')).flexDirection,
            buttonX: [Math.round(button.left), Math.round(button.right)],
            inspectorX: [Math.round(inspector.left), Math.round(inspector.right)],
            ribbonX: [Math.round(ribbon.left), Math.round(ribbon.right)],
            ribbonScrollLeft: document.querySelector('#ribbon').scrollLeft,
            ribbonScrollWidth: document.querySelector('#ribbon').scrollWidth,
            visible: button.right > ribbon.left && button.left < ribbon.right
              && button.bottom > ribbon.top && button.top < ribbon.bottom,
            followsInspector: ${JSON.stringify(direction)} === 'rtl'
              ? button.right <= inspector.left
              : button.left >= inspector.right,
          };
        })()`);
        assert.equal(reachable.focused, true, `${width}px ${direction}: help should receive keyboard focus`);
        assert.equal(reachable.named, true, `${width}px ${direction}: help should have an accessible name`);
        assert.equal(reachable.visible, true, `${width}px ${direction}: focusing help should scroll it into view (${JSON.stringify(reachable)})`);
        assert.equal(reachable.followsInspector, true, `${width}px ${direction}: help should follow the Color Inspector visually (${JSON.stringify(reachable)})`);
      }
    }

    await clickVisible('#first-use-help-button');
    await session.waitForFunction('document.querySelector("#feature-guide-dialog")?.open === true');
    assert.equal(
      await session.evaluate('document.querySelectorAll("#feature-guide-dialog .feature-guide-card").length'),
      3,
    );
    assert.equal(
      await session.evaluate('document.querySelectorAll("#feature-guide-dialog .feature-guide-card h3").length'),
      3,
      'each feature card should have a localized heading',
    );
    assert.equal(
      await session.evaluate('document.querySelectorAll("#feature-guide-dialog .feature-guide-visual").length'),
      3,
      'each feature card should have a decorative visual',
    );
    assert.ok(await session.evaluate(`document.querySelector('#feature-guide-dialog [data-tag="dom-div-feature-guide-body"]')`));
    assert.ok(await session.evaluate('document.querySelector("#feature-guide-title")?.textContent.trim()'));
    await session.setViewport({ width: 390, height: 844, mobile: true, deviceScaleFactor: 1 });
    const narrowDialog = await session.evaluate(`(() => {
      const dialog = document.querySelector('#feature-guide-dialog').getBoundingClientRect();
      const body = document.querySelector('#feature-guide-dialog [data-tag="dom-div-feature-guide-body"]');
      return {
        columns: getComputedStyle(body).gridTemplateColumns.split(' ').length,
        fitsViewport: dialog.left >= 0 && dialog.right <= innerWidth
          && dialog.top >= 0 && dialog.bottom <= innerHeight,
      };
    })()`);
    assert.equal(narrowDialog.columns, 1, 'feature cards should stack on narrow viewports');
    assert.equal(narrowDialog.fitsViewport, true, 'feature guide should stay within the mobile viewport');
    await clickVisible('#feature-guide-dialog .settings-close');
    await session.waitForFunction('document.querySelector("#feature-guide-dialog")?.open === false');
  });
});
