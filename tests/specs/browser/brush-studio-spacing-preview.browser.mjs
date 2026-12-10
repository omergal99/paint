import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { createBrushStudioHarness } from './brush-studio.helpers.mjs';

const {
  browserTest,
  clickVisible,
  openStudio,
  previewHash,
  previewInkBounds,
  previewInkHeight,
  previewGeometry,
  resizeSidebar,
  setDirection,
  setBrushControl,
  setRandomSize,
  setViewport,
} = await createBrushStudioHarness({ test, after });

const assertPreviewFitsFrame = (geometry) => {
  assert.ok(Math.abs((geometry.frame.bottom - geometry.frame.top) - 80) <= 1);
  assert.ok(geometry.preview.left >= geometry.frame.left);
  assert.ok(geometry.preview.top >= geometry.frame.top);
  assert.ok(geometry.preview.right <= geometry.frame.right);
  assert.ok(geometry.preview.bottom <= geometry.frame.bottom);
  assert.ok(Math.abs(geometry.preview.width - geometry.frame.clientWidth) <= 1);
  assert.ok(Math.abs(geometry.preview.height - geometry.frame.clientHeight) <= 1);
};

const assertPreviewInkStaysInsideCanvas = async () => {
  const bounds = await previewInkBounds();
  assert.ok(bounds, 'the preview should contain visible brush ink');
  const geometry = await previewGeometry();
  assert.ok(bounds.left >= 0 && bounds.top >= 0);
  assert.ok(bounds.right <= geometry.preview.pixelWidth - 1);
  assert.ok(bounds.bottom <= geometry.preview.pixelHeight - 1);
};

browserTest({
  id: 'brush-studio-spacing-preview',
  name: 'Brush preview shows the configured size and clips at its 80px frame',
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
  await step('Each larger configured size changes the visible preview', async () => {
    let previousPreview = await previewHash();
    for (const size of [40, 100, 200, 300]) {
      await setBrushControl('size', size);
      assertPreviewFitsFrame(await previewGeometry());
      const currentPreview = await previewHash();
      assert.notEqual(currentPreview, previousPreview, `brush size ${size} changes the clipped preview`);
      await assertPreviewInkStaysInsideCanvas();
      previousPreview = currentPreview;
    }
    assert.ok(await previewInkHeight() >= 70,
      'a round 300px brush should fill most of the clipped preview');
    const bounds = await previewInkBounds();
    const geometry = await previewGeometry();
    assert.equal(bounds.top, 0, 'the oversized stamp should clip at the top of the canvas');
    assert.equal(
      bounds.bottom,
      geometry.preview.pixelHeight - 1,
      'the oversized stamp should clip at the bottom of the canvas',
    );
    await setBrushControl('size', 30);
  });
  await step('Random size option toggles through Brush Studio', async () => {
    assert.equal(await setRandomSize(true), true);
    assert.equal(await setRandomSize(false), false);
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
  await step('Frame bounds hold in desktop RTL and narrow mobile RTL at DPR 2', async () => {
    await setDirection('rtl');
    await setBrushControl('scatter', 0);
    await setBrushControl('size', 300);
    assertPreviewFitsFrame(await previewGeometry());
    await assertPreviewInkStaysInsideCanvas();
    await setViewport({
      width: 390,
      height: 844,
      mobile: true,
      deviceScaleFactor: 2,
    });
    assertPreviewFitsFrame(await previewGeometry());
    await assertPreviewInkStaysInsideCanvas();
    assert.ok(await previewInkHeight() >= 100);
    await clickVisible('[data-brush-tip="square"]');
    await setBrushControl('angle', 45);
    await setBrushControl('scatter', 100);
    await setBrushControl('size', 300);
    assertPreviewFitsFrame(await previewGeometry());
    await assertPreviewInkStaysInsideCanvas();
  });
});
