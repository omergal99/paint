import assert from 'node:assert/strict';
import { browser, browserTest, paint } from './p1-browser-context.mjs';

const waitForSelectionX = (x) => browser.waitForFunction(`(() => {
  const canvas = document.querySelector('#paint-canvas')?.getBoundingClientRect();
  const handle = document.querySelector('[data-selection-handle="nw"]')?.getBoundingClientRect();
  return canvas && handle && Math.round(handle.left + handle.width / 2 - canvas.left) === ${x};
})()`);

browserTest({
  id: 'p1-selection-undo-redo',
  name: 'Undo and Redo restore an editable selection with its image pixels',
  category: 'e2e-feature',
  device: 'Desktop',
  viewport: { width: 1280, height: 800, deviceScaleFactor: 1 },
}, async ({ browser: session, step }) => {
  await step('Restore selection geometry and pixels through Undo and Redo', async () => {
    await paint.open({ width: 1280, height: 800, deviceScaleFactor: 1 });
    await paint.selectBrush();
    const blankPixels = await paint.sampleHash();
    await paint.drawStroke();
    await paint.waitForHashChange(blankPixels);
    const originalPixels = await paint.sampleHash();

    await paint.selectTool('select');
    await paint.selectCanvasRectangle({
      left: 0.35,
      top: 0.35,
      right: 0.65,
      bottom: 0.65,
    });
    const originalSelection = await paint.selectionState();
    assert.equal(originalSelection.handlesVisible, true);

    const canvas = await paint.canvasGeometry();
    await session.mouseDrag({
      fromX: canvas.left + canvas.width / 2,
      fromY: canvas.top + canvas.height / 2,
      toX: canvas.left + canvas.width / 2 + 40,
      toY: canvas.top + canvas.height / 2,
    });
    await session.waitForFunction(
      `document.querySelector('[data-selection-handle="nw"]')?.hidden === false`,
    );
    const movedSelection = await paint.selectionState();
    const movedPixels = await paint.sampleHash();
    assert.equal(movedSelection.bounds.x, originalSelection.bounds.x + 40);
    assert.notEqual(movedPixels, originalPixels, 'moving the selected image should change the sampled pixels');

    await paint.undo();
    await waitForSelectionX(originalSelection.bounds.x);
    const undoneSelection = await paint.selectionState();
    assert.deepEqual(undoneSelection.bounds, originalSelection.bounds);
    assert.equal(await paint.sampleHash(), originalPixels);

    await paint.redo();
    await waitForSelectionX(movedSelection.bounds.x);
    const redoneSelection = await paint.selectionState();
    assert.deepEqual(redoneSelection.bounds, movedSelection.bounds);
    assert.notEqual(await paint.sampleHash(), originalPixels, 'Redo should restore the moved image pixels');

    await session.mouseDrag({
      fromX: canvas.left + redoneSelection.bounds.x + redoneSelection.bounds.width / 2,
      fromY: canvas.top + redoneSelection.bounds.y + redoneSelection.bounds.height / 2,
      toX: canvas.left + redoneSelection.bounds.x + redoneSelection.bounds.width / 2 + 20,
      toY: canvas.top + redoneSelection.bounds.y + redoneSelection.bounds.height / 2,
    });
    const movedAgain = await paint.selectionState();
    assert.equal(movedAgain.bounds.x, redoneSelection.bounds.x + 20);
  });
});
