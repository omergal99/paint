import assert from 'node:assert/strict';
import { browser, browserTest, clickVisible, paint } from './p1-browser-context.mjs';

const expectedTips = [
  'round', 'soft', 'square', 'diamond', 'ellipse', 'line', 'star', 'octopus',
  'heart', 'flower', 'clover', 'cloud', 'moon', 'lightning', 'leaf',
  'teardrop', 'hexagon', 'cross', 'paw', 'sun',
];

browserTest({
  id: 'p1-brush-tip-shapes',
  name: 'Brush Studio exposes the expanded, labelled tip-shape gallery',
  category: 'e2e-feature',
  device: 'Desktop',
  viewport: { width: 1280, height: 800, deviceScaleFactor: 1 },
}, async ({ step }) => {
  await step('Open Brush Studio and verify all tip shapes have accessible names', async () => {
    await paint.open({ width: 1280, height: 800, deviceScaleFactor: 1 });
    await paint.selectTool('select');
    await clickVisible('#btn-brush-menu');
    await browser.waitForFunction(
      'document.querySelector("#btn-brush-menu")?.getAttribute("aria-expanded") === "true"',
    );
    await clickVisible('[data-brush-open-studio]');
    await paint.assertActiveTool('brush');
    await browser.waitForFunction(
      'document.querySelectorAll("[data-brush-tip]").length === 20',
    );
    const gallery = await browser.evaluate(`Array.from(
      document.querySelectorAll('[data-brush-tip]'),
      (button) => ({
        shape: button.dataset.brushTip,
        label: button.getAttribute('aria-label'),
        icon: button.querySelector('svg path, svg circle, svg rect, svg ellipse, svg line') !== null,
      }),
    )`);
    assert.deepEqual(gallery.map(({ shape }) => shape), expectedTips);
    assert.ok(gallery.every(({ label, icon }) => label && icon));
  });

  await step('Select an added shape and confirm its selected state updates', async () => {
    await paint.selectTool('select');
    await browser.evaluate(`(() => {
      const input = document.getElementById('brush-studio-size');
      input.value = '220';
      input.dispatchEvent(new Event('input', { bubbles: true }));
    })()`);
    await paint.assertActiveTool('brush');
    await clickVisible('[data-brush-tip="flower"]');
    assert.equal(await browser.evaluate(
      'document.querySelector(\'[data-brush-tip="flower"]\')?.classList.contains("active")',
    ), true);
  });
});
