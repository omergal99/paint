import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { createBrushStudioHarness } from './brush-studio.helpers.mjs';

const {
  browserTest,
  openStudio,
  previewHash,
  setBrushControl,
} = await createBrushStudioHarness({ test, after });

browserTest({
  id: 'brush-studio-spacing-preview',
  name: 'Spacing preview updates through 100 percent and the full slider range',
  category: 'feature-regression',
  device: 'Desktop',
  viewport: { width: 1280, height: 800, deviceScaleFactor: 1 },
}, async ({ step }) => {
  await step('Open Brush Studio and configure a visible stamp preview', async () => {
    await openStudio();
    await setBrushControl('size', 30);
    await setBrushControl('flow', 50);
    await setBrushControl('spacing', 100);
  });
  let hundredPercentPreview;
  await step('Capture the 100 percent spacing preview', async () => {
    hundredPercentPreview = await previewHash();
  });
  let doubleSpacingPreview;
  await step('Move above 100 percent and verify the preview updates', async () => {
    await setBrushControl('spacing', 200);
    doubleSpacingPreview = await previewHash();
    assert.notEqual(doubleSpacingPreview, hundredPercentPreview);
  });
  await step('Return to 100 percent and verify the preview is restored', async () => {
    await setBrushControl('spacing', 100);
    assert.equal(await previewHash(), hundredPercentPreview);
  });
  await step('Verify the minimum supported values remain distinguishable', async () => {
    await setBrushControl('spacing', 5);
    const fivePercentPreview = await previewHash();
    await setBrushControl('spacing', 10);
    assert.notEqual(await previewHash(), fivePercentPreview);
    assert.notEqual(doubleSpacingPreview, hundredPercentPreview);
  });
});
