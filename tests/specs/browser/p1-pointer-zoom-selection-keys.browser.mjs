import assert from 'node:assert/strict';
import { browser, browserTest, paint } from './p1-browser-context.mjs';

browserTest({
  id: 'p1-pointer-zoom-selection-keys',
  name: 'Pointer zoom stays anchored and focused selection arrows do not scroll',
  category: 'e2e-feature',
  device: 'Desktop',
  viewport: { width: 1280, height: 800, deviceScaleFactor: 1 },
}, async ({ browser: session, step }) => {
  let anchor;
  let pixelHash;
  await step('Open Paint with a clean desktop canvas', async () => {
    await paint.open({ width: 1280, height: 800, deviceScaleFactor: 1 });
    await paint.selectTool('select');
    anchor = await session.evaluate(`(() => {
      const canvas = document.querySelector('#paint-canvas');
      const rect = canvas.getBoundingClientRect();
      const clientX = rect.left + rect.width * 0.27;
      const clientY = rect.top + rect.height * 0.31;
      return {
        clientX,
        clientY,
        x: (clientX - rect.left) * canvas.width / rect.width,
        y: (clientY - rect.top) * canvas.height / rect.height,
      };
    })()`);
    pixelHash = await paint.sampleHash();
  });
  await step('Zoom around the pointer with Ctrl+wheel', async () => {
    await session.send('Input.dispatchMouseEvent', {
      type: 'mouseWheel',
      x: anchor.clientX,
      y: anchor.clientY,
      deltaX: 0,
      deltaY: -100,
      modifiers: 2,
    });
    await session.waitForFunction('Number(document.querySelector("#zoom-input")?.value) > 100');
    const after = await session.evaluate(`(() => {
      const canvas = document.querySelector('#paint-canvas');
      const rect = canvas.getBoundingClientRect();
      return {
        x: ((${anchor.clientX} - rect.left) * canvas.width / rect.width),
        y: ((${anchor.clientY} - rect.top) * canvas.height / rect.height),
      };
    })()`);
    assert.ok(Math.abs(after.x - anchor.x) < 0.1, `x anchor drifted ${after.x - anchor.x} image px`);
    assert.ok(Math.abs(after.y - anchor.y) < 0.1, `y anchor drifted ${after.y - anchor.y} image px`);
    assert.equal(await paint.sampleHash(), pixelHash);
  });
  await step('Nudge the selection while a toolbar button owns focus', async () => {
    await paint.selectCanvasRectangle();
    const before = await paint.selectionState();
    const scrollBefore = await session.evaluate(`(() => {
      const viewport = document.querySelector('#canvas-viewport');
      return { left: viewport.scrollLeft, top: viewport.scrollTop };
    })()`);
    await session.evaluate('document.querySelector("#btn-undo").focus()');
    await session.send('Input.dispatchKeyEvent', {
      type: 'keyDown', key: 'ArrowRight', code: 'ArrowRight', windowsVirtualKeyCode: 39,
    });
    await session.send('Input.dispatchKeyEvent', {
      type: 'keyUp', key: 'ArrowRight', code: 'ArrowRight', windowsVirtualKeyCode: 39,
    });
    const after = await paint.selectionState();
    const scrollAfter = await session.evaluate(`(() => {
      const viewport = document.querySelector('#canvas-viewport');
      return { left: viewport.scrollLeft, top: viewport.scrollTop };
    })()`);
    assert.ok(after.bounds.x > before.bounds.x);
    assert.deepEqual(scrollAfter, scrollBefore);
    assert.equal(await paint.sampleHash(), pixelHash);
  });
});
