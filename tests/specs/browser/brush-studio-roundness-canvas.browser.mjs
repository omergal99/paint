import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { createBrushStudioHarness } from './brush-studio.helpers.mjs';

const {
  browserTest,
  clickVisible,
  fullCanvasHash,
  openStudio,
  paint,
  setBrushControl,
} = await createBrushStudioHarness({ test, after });

browserTest({
  id: 'brush-studio-roundness-canvas',
  name: 'Roundness changes full-canvas pixels for a square brush tip',
  category: 'feature-regression',
  device: 'Desktop',
  viewport: { width: 1280, height: 800, deviceScaleFactor: 1 },
}, async ({ step }) => {
  let blankCanvas;
  let fullRoundnessCanvas;
  await step('Draw a square-tip stroke at 100 percent roundness', async () => {
    await openStudio();
    await clickVisible('[data-brush-tip="square"]');
    await setBrushControl('size', 30);
    await setBrushControl('alpha', 100);
    await setBrushControl('flow', 100);
    await setBrushControl('hardness', 100);
    await setBrushControl('spacing', 100);
    await setBrushControl('roundness', 100);
    blankCanvas = await fullCanvasHash();
    await paint.drawStroke();
    fullRoundnessCanvas = await fullCanvasHash();
    assert.notEqual(fullRoundnessCanvas, blankCanvas);
  });
  await step('Draw the same stroke with only roundness reduced', async () => {
    await openStudio();
    await clickVisible('[data-brush-tip="square"]');
    await setBrushControl('size', 30);
    await setBrushControl('alpha', 100);
    await setBrushControl('flow', 100);
    await setBrushControl('hardness', 100);
    await setBrushControl('spacing', 100);
    await setBrushControl('roundness', 50);
    assert.equal(await fullCanvasHash(), blankCanvas);
    await paint.drawStroke();
    const reducedRoundnessCanvas = await fullCanvasHash();
    assert.notEqual(reducedRoundnessCanvas, blankCanvas);
    assert.notEqual(reducedRoundnessCanvas, fullRoundnessCanvas);
  });
});
