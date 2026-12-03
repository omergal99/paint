import assert from 'node:assert/strict';
import { browser, browserTest, clickVisible, paint } from './p1-browser-context.mjs';

browserTest({
  id: 'p1-selection-preview-persistence',
  name: 'Selection menu preview visibility persists across reload',
  category: 'e2e-feature',
  device: 'Desktop',
  viewport: { width: 1280, height: 800, deviceScaleFactor: 1 },
}, async ({ browser: session, step }) => {
  await step('Open a clean app and enable the Selection menu option', async () => {
    await paint.open({ width: 1280, height: 800, deviceScaleFactor: 1 });
    await clickVisible('#btn-image-more');
    await clickVisible('.image-more-menu-items .action-submenu-trigger[aria-label="Selection"]');
    await clickVisible('#selection-preview-toggle');
    await session.waitForFunction(
      'JSON.parse(localStorage.getItem("omerpaint:settings"))?.selectionPreviewWithoutFrame === true',
    );
  });
  await step('Reload and verify the Selection control remains enabled', async () => {
    await session.reload();
    await session.waitForApplication(
      'window.__paintLocalTestReady === true && document.querySelector("#paint-canvas")?.width > 0'
        + ' && document.querySelector("#ribbon")?.classList.contains("ribbon-loading") === false',
    );
    await clickVisible('#btn-image-more');
    const menuState = await session.evaluate(`(() => {
      const menu = document.querySelector('.image-more-menu');
      const trigger = document.querySelector('#btn-image-more');
      return { open: menu?.classList.contains('open'), expanded: trigger?.getAttribute('aria-expanded') };
    })()`);
    assert.equal(menuState.open, true, `image menu did not open: ${JSON.stringify(menuState)}`);
    await clickVisible('.image-more-menu-items .action-submenu-trigger[aria-label="Selection"]');
    assert.equal(await session.evaluate(
      'document.querySelector("#selection-preview-toggle")?.checked',
    ), true);
    assert.equal(await session.evaluate(
      'JSON.parse(localStorage.getItem("omerpaint:settings"))?.selectionPreviewWithoutFrame',
    ), true);
  });
});
