import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { createBrushStudioHarness } from './brush-studio.helpers.mjs';

const {
  browserTest,
  fullCanvasHash,
  openStudio,
  paint,
  setBrushControl,
} = await createBrushStudioHarness({ test, after });

browserTest({
  id: 'brush-studio-spacing-canvas',
  name: 'Spacing changes affect actual strokes and survive a return to 100 percent',
  category: 'feature-regression',
  device: 'Desktop',
  viewport: { width: 1280, height: 800, deviceScaleFactor: 1 },
}, async ({ step }) => {
  await step('Open Brush Studio with a deterministic brush configuration', async () => {
    await openStudio();
    await setBrushControl('size', 16);
    await setBrushControl('alpha', 100);
    await setBrushControl('flow', 100);
    await setBrushControl('spacing', 100);
  });
  let continuousStroke;
  let blankCanvas;
  await step('Draw and capture the 100 percent spaced stroke', async () => {
    blankCanvas = await fullCanvasHash();
    await paint.drawStroke();
    continuousStroke = await fullCanvasHash();
    assert.notEqual(continuousStroke, blankCanvas);
  });
  let sparseStroke;
  await step('Render on a clean canvas above 100 percent spacing', async () => {
    await openStudio();
    await setBrushControl('size', 16);
    await setBrushControl('alpha', 100);
    await setBrushControl('flow', 100);
    await setBrushControl('spacing', 200);
    assert.equal(await fullCanvasHash(), blankCanvas);
    await paint.drawStroke();
    sparseStroke = await fullCanvasHash();
    assert.notEqual(sparseStroke, continuousStroke);
  });
  await step('Return to 100 percent and compare the entire restored canvas', async () => {
    await openStudio();
    await setBrushControl('size', 16);
    await setBrushControl('alpha', 100);
    await setBrushControl('flow', 100);
    await setBrushControl('spacing', 100);
    assert.equal(await fullCanvasHash(), blankCanvas);
    await paint.drawStroke();
    const restoredStroke = await fullCanvasHash();
    assert.notEqual(restoredStroke, sparseStroke);
    assert.equal(restoredStroke, continuousStroke);
  });
});
