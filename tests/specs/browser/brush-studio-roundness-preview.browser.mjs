import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { createBrushStudioHarness } from './brush-studio.helpers.mjs';

const {
  browserTest,
  clickVisible,
  openStudio,
  previewHash,
  setBrushControl,
} = await createBrushStudioHarness({ test, after });

browserTest({
  id: 'brush-studio-roundness-preview',
  name: 'Roundness visibly changes non-circular brush tips in the preview',
  category: 'feature-regression',
  device: 'Desktop',
  viewport: { width: 1280, height: 800, deviceScaleFactor: 1 },
}, async ({ step }) => {
  await step('Open Brush Studio and select the square tip', async () => {
    await openStudio();
    await clickVisible('[data-brush-tip="square"]');
    await setBrushControl('size', 30);
    await setBrushControl('roundness', 100);
  });
  let roundPreview;
  await step('Capture the full-width square-tip preview', async () => {
    roundPreview = await previewHash();
  });
  await step('Reduce roundness and verify the stamp preview changes', async () => {
    await setBrushControl('roundness', 50);
    assert.notEqual(await previewHash(), roundPreview);
  });
});
