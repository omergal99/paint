import assert from 'node:assert/strict';
import { browser, browserTest, paint } from './p1-browser-context.mjs';

const textLayerPixelCount = () => browser.waitForFunction(`(() => {
  const canvas = document.querySelector('#text-layer-canvas');
  if (!canvas) return false;
  const { data } = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height);
  let count = 0;
  for (let index = 3; index < data.length; index += 4) {
    if (data[index] > 0) count += 1;
  }
  return count;
})()`);

browserTest({
  id: 'p1-text-history-undo-redo',
  name: 'Undo and Redo restore committed text metadata and rendered pixels',
  category: 'e2e-feature',
  device: 'Desktop',
  viewport: { width: 1280, height: 800, deviceScaleFactor: 1 },
}, async ({ browser: session, step }) => {
  await step('Commit text and verify its separate rendering layer', async () => {
    await paint.open({ width: 1280, height: 800, deviceScaleFactor: 1 });
    await paint.selectTool('text');
    const canvas = await paint.canvasGeometry();
    await session.mouseClick({
      x: canvas.left + canvas.width / 2,
      y: canvas.top + canvas.height / 2,
    });
    await session.waitForFunction('document.querySelector("#text-editor-input")');
    await session.send('Input.insertText', { text: 'History text' });
    await session.evaluate('document.querySelector(".text-editor-ok")?.click()');
    await session.waitForFunction(
      'document.querySelector("#text-editor-input") === null && document.querySelector("#text-layer-canvas")?.width > 0',
    );
    assert.ok(await textLayerPixelCount() > 0);
    await session.waitForFunction(
      'document.querySelector(".text-object-focus-layer .text-object-focus-target")',
    );
    await session.evaluate(`(() => {
      const checkbox = document.querySelector('#text-layer-visible');
      checkbox.checked = true;
      checkbox.dispatchEvent(new Event('change', { bubbles: true }));
      window.__restoredTextFocusEvents = [];
      document.querySelector('.text-object-focus-layer')?.addEventListener(
        'paint:text-object-focus',
        (event) => window.__restoredTextFocusEvents.push(event.detail?.id),
      );
    })()`);
    await session.waitForFunction(
      'document.querySelector(".text-object-focus-layer")?.getAttribute("aria-hidden") === "false"',
    );
    await session.evaluate('document.querySelector(".text-object-focus-target")?.click()');
    await session.waitForFunction(
      'document.querySelector(".text-object-focus-target")?.classList.contains("selected")',
    );
    assert.equal(await session.evaluate(
      'document.querySelector(".text-object-focus-target")?.classList.contains("selected")',
    ), true);
    await session.waitForFunction('document.querySelector("#btn-undo")?.disabled === false');
  });

  await step('Undo removes text and Redo restores editable metadata with pixels', async () => {
    await paint.undo();
    await session.waitForFunction(`(() => {
      const canvas = document.querySelector('#text-layer-canvas');
      if (!canvas) return false;
      const { data } = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height);
      for (let index = 3; index < data.length; index += 4) {
        if (data[index] > 0) return false;
      }
      return true;
    })()`);
    assert.equal(await session.evaluate(
      'document.querySelector(".text-object-focus-layer")?.querySelectorAll(".text-object-focus-target").length || 0',
    ), 0);

    await paint.redo();
    assert.ok(await textLayerPixelCount() > 0);
    await session.waitForFunction(
      'document.querySelector(".text-object-focus-layer")?.querySelector(".text-object-focus-target")',
    );
    const restoredText = await session.evaluate(`(() => {
      const target = document.querySelector('.text-object-focus-target');
      const layer = document.querySelector('.text-object-focus-layer');
      return {
        label: target?.getAttribute('aria-label') || target?.textContent || '',
        selected: target?.classList.contains('selected'),
        layerHidden: layer?.getAttribute('aria-hidden'),
        visibilityPreference: document.querySelector('#text-layer-visible')?.checked,
        focusEvents: window.__restoredTextFocusEvents,
      };
    })()`);
    assert.match(restoredText.label, /History text/i);
    assert.equal(restoredText.selected, true, JSON.stringify(restoredText));
    assert.equal(restoredText.layerHidden, 'false', JSON.stringify(restoredText));
  });
});
