import assert from 'node:assert/strict';
import { browser, browserTest, paint } from './p1-browser-context.mjs';

browserTest({
  id: 'p1-resize-layout',
  name: 'Resize presets and dimension controls remain usable across viewport widths',
  category: 'e2e-feature',
  device: 'Desktop',
  viewport: { width: 1280, height: 800, deviceScaleFactor: 1 },
}, async ({ browser: session, step }) => {
  await step('Open the dialog and verify seven preset columns with paired dimensions on desktop', async () => {
    await paint.open({ width: 1280, height: 800, deviceScaleFactor: 1 });
    await paint.openCanvasResizeDialog();
    const layout = await session.evaluate(`(() => {
      const presets = document.querySelector('.resize-scale-presets');
      const dimensions = document.querySelector('.resize-dimensions');
      return {
        presetColumns: getComputedStyle(presets).gridTemplateColumns.trim().split(/\\s+/).length,
        presetCount: presets.querySelectorAll('button[data-resize-scale]').length,
        dimensionColumns: getComputedStyle(dimensions).gridTemplateColumns.trim().split(/\\s+/).length,
      };
    })()`);
    assert.deepEqual(layout, { presetColumns: 7, presetCount: 7, dimensionColumns: 2 });
  });

  await step('Keep all controls in bounds with stacked dimensions on narrow LTR and RTL layouts', async () => {
    for (const width of [390, 320]) {
      await session.send('Emulation.setDeviceMetricsOverride', {
        width,
        height: 844,
        deviceScaleFactor: 1,
        mobile: true,
        screenWidth: width,
        screenHeight: 844,
      });
      await session.evaluate(`new Promise((resolve) => requestAnimationFrame(() => resolve()))`);
      for (const direction of ['ltr', 'rtl']) {
        await session.evaluate(`document.documentElement.dir = ${JSON.stringify(direction)}`);
        const layout = await session.evaluate(`(() => {
          const dialog = document.querySelector('#resize-dialog');
          const presets = dialog.querySelector('.resize-scale-presets');
          const dimensions = dialog.querySelector('.resize-dimensions');
          const targets = [
            ...presets.querySelectorAll('button[data-resize-scale]'),
            ...dimensions.querySelectorAll('input'),
          ];
          const rects = targets.map((target) => {
            const rect = target.getBoundingClientRect();
            return { left: rect.left, right: rect.right, width: rect.width };
          });
          return {
            presetColumns: getComputedStyle(presets).gridTemplateColumns.trim().split(/\\s+/).length,
            dimensionColumns: getComputedStyle(dimensions).gridTemplateColumns.trim().split(/\\s+/).length,
            rects,
            viewportWidth: window.innerWidth,
          };
        })()`);
        assert.equal(layout.presetColumns, 7, `${width}px ${direction}: all seven scale choices stay in one row`);
        assert.equal(layout.dimensionColumns, 1, `${width}px ${direction}: dimensions stack below the fit breakpoint`);
        assert.ok(
          layout.rects.every(({ left, right, width: targetWidth }) => (
            targetWidth >= 24 && left >= 0 && right <= layout.viewportWidth
          )),
          `${width}px ${direction}: targets stay reachable and at least 24px wide`,
        );
      }
    }
  });
});
