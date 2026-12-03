import assert from 'node:assert/strict';
import path from 'node:path';
import { browser, browserTest, paint } from './p1-browser-context.mjs';

browserTest({
  id: 'p1-rendering-zoom-dpr',
  name: 'Selection rendering remains aligned across five zooms and two DPRs',
  category: 'e2e-rendering',
  device: 'Desktop',
  viewport: { width: 1280, height: 800, deviceScaleFactor: 1 },
}, async ({ browser: session }) => {
  await paint.open({ width: 1280, height: 800, deviceScaleFactor: 1 });
  await paint.selectBrush();
  await paint.drawStroke();
  await paint.selectTool('select');
  await paint.selectCanvasRectangle({
    left: 0.3,
    top: 0.3,
    right: 0.7,
    bottom: 0.7,
  });
  const expectedPixels = await paint.sampleHash();
  assert.equal((await paint.selectionState()).handlesVisible, true);
  const runDirectory = process.env.LOCAL_BROWSER_RUN_DIR;
  assert.ok(runDirectory, 'the local browser runner should provide its artifact directory');

  for (const deviceScaleFactor of [1, 2]) {
    for (const zoom of [50, 90, 100, 110, 200]) {
      await session.setViewport({
        width: 1280,
        height: 800,
        deviceScaleFactor,
      });
      await session.evaluate(`(() => {
        const input = document.querySelector('#zoom-input');
        input.value = ${zoom};
        input.dispatchEvent(new Event('change', { bubbles: true }));
      })()`);
      await session.waitForFunction(
        `document.querySelector('#zoom-input')?.value === '${zoom}'`
          + ` && Math.abs(Number.parseFloat(document.querySelector('#canvas-scale')?.style.transform.match(/[\\d.]+/)?.[0]) - ${zoom / 100}) < 0.001`,
      );
      await session.evaluate('new Promise((resolve) => requestAnimationFrame(() => resolve(true)))');
      const state = await session.evaluate(`(() => ({
        deviceScaleFactor: window.devicePixelRatio,
        canvas: {
          width: document.querySelector('#paint-canvas').width,
          height: document.querySelector('#paint-canvas').height,
        },
      }))()`);
      assert.equal(state.deviceScaleFactor, deviceScaleFactor);
      assert.deepEqual(state.canvas, { width: 800, height: 600 });
      assert.equal((await paint.selectionState()).handlesVisible, true);
      assert.equal(await paint.sampleHash(), expectedPixels, 'zoom or DPR changed source canvas pixels');
      await session.captureScreenshot(path.join(
        runDirectory,
        'screenshots',
        `selection-frame-zoom-${zoom}-dpr-${deviceScaleFactor}.png`,
      ));
    }
  }
});
