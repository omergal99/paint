import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { createBrushStudioHarness } from './brush-studio.helpers.mjs';

const {
  browserTest,
  openStudio,
  previewHash,
  previewInkHeight,
  previewGeometry,
  resizeSidebar,
  setBrushControl,
} = await createBrushStudioHarness({ test, after });

const assertPreviewFitsFrame = (geometry) => {
  assert.ok(geometry.preview.left >= geometry.frame.left);
  assert.ok(geometry.preview.top >= geometry.frame.top);
  assert.ok(geometry.preview.right <= geometry.frame.right);
  assert.ok(geometry.preview.bottom <= geometry.frame.bottom);
  assert.ok(Math.abs((geometry.frame.bottom - geometry.frame.top) - 120) <= 1);
  assert.ok(Math.abs(geometry.preview.width - geometry.frame.clientWidth) <= 1);
  assert.ok(Math.abs(geometry.preview.height - geometry.frame.clientHeight) <= 1);
};

browserTest({
  id: 'brush-studio-spacing-preview',
  name: 'Spacing preview updates through 100 percent and the full slider range',
  category: 'feature-regression',
  device: 'Desktop',
  viewport: { width: 1280, height: 800, deviceScaleFactor: 1 },
}, async ({ step }) => {
  await step('Open Brush Studio and configure a visible stamp preview', async () => {
    await openStudio();
    assertPreviewFitsFrame(await previewGeometry());
    await resizeSidebar(520);
    await setBrushControl('size', 30);
    await setBrushControl('flow', 50);
    await setBrushControl('spacing', 100);
  });
  await step('Preview canvas stays within its frame at the largest brush size', async () => {
    const smallBrushPreview = await previewHash();
    let previousInkHeight = await previewInkHeight();
    for (const size of [75, 150, 300]) {
      await setBrushControl('size', size);
      assertPreviewFitsFrame(await previewGeometry());
      const inkHeight = await previewInkHeight();
      assert.ok(inkHeight > previousInkHeight, `brush size ${size} continues growing in the preview`);
      previousInkHeight = inkHeight;
    }
    assert.notEqual(await previewHash(), smallBrushPreview);
    await setBrushControl('size', 30);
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
