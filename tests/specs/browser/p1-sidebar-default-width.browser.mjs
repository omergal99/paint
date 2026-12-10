import assert from 'node:assert/strict';
import { browser, browserTest, clickVisible, paint } from './p1-browser-context.mjs';

browserTest({
  id: 'p1-sidebar-default-width',
  name: 'Sidebar opens at its default width and remains usable in RTL and narrow layouts',
  category: 'e2e-feature',
  device: 'Desktop and mobile emulation',
  viewport: { width: 1280, height: 800, deviceScaleFactor: 1 },
}, async ({ step }) => {
  await step('Verify the first-open desktop width and responsive RTL bounds', async () => {
    await paint.open({ width: 1280, height: 800, deviceScaleFactor: 1 });
    await paint.selectBrush();
    await clickVisible('#btn-brush-menu');
    await browser.waitForFunction(
      'document.querySelector("#btn-brush-menu")?.getAttribute("aria-expanded") === "true"',
    );
    await clickVisible('[data-brush-open-studio]');
    await browser.waitForFunction(
      'document.querySelector("#right-sidebar")?.getBoundingClientRect().width > 0',
    );
    assert.equal(await browser.evaluate(
      'Math.round(document.querySelector("#right-sidebar").getBoundingClientRect().width)',
    ), 412);

    await browser.evaluate('document.documentElement.dir = "rtl"');
    assert.equal(await browser.evaluate(
      'Math.round(document.querySelector("#right-sidebar").getBoundingClientRect().width)',
    ), 412);

    await browser.send('Emulation.setDeviceMetricsOverride', {
      width: 390,
      height: 844,
      deviceScaleFactor: 1,
      mobile: true,
      screenWidth: 390,
      screenHeight: 844,
    });
    const mobileBounds = await browser.evaluate(`(() => {
      const sidebar = document.querySelector('#right-sidebar');
      const resizer = document.querySelector('#sidebar-resizer');
      const rect = resizer.getBoundingClientRect();
      return {
        width: sidebar.getBoundingClientRect().width,
        resizerLeft: rect.left,
        resizerRight: rect.right,
        viewportWidth: window.innerWidth,
        direction: getComputedStyle(sidebar).direction,
      };
    })()`);
    assert.equal(mobileBounds.direction, 'rtl');
    assert.ok(mobileBounds.width <= mobileBounds.viewportWidth, JSON.stringify(mobileBounds));
    assert.ok(mobileBounds.resizerLeft >= 0 && mobileBounds.resizerRight <= mobileBounds.viewportWidth);
    assert.ok(mobileBounds.resizerRight > mobileBounds.resizerLeft);
  });
});
