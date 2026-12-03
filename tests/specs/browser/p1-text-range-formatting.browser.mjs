import assert from 'node:assert/strict';
import { browser, browserTest, clickVisible, paint } from './p1-browser-context.mjs';

browserTest({
  id: 'p1-text-range-formatting',
  name: 'Text style toolbar preserves editing and formats only the selected range',
  category: 'e2e-feature',
  device: 'Desktop',
  viewport: { width: 1280, height: 800, deviceScaleFactor: 1 },
}, async ({ browser: session, step }) => {
  await step('Apply bold to one selected character without committing the active editor', async () => {
    await paint.open({ width: 1280, height: 800, deviceScaleFactor: 1 });
    await session.evaluate(`(() => {
      window.__textStyleDraws = [];
      const original = CanvasRenderingContext2D.prototype.fillText;
      CanvasRenderingContext2D.prototype.fillText = function (...args) {
        if (this.canvas?.id === 'text-layer-canvas') {
          window.__textStyleDraws.push({ text: String(args[0]), font: this.font });
        }
        return original.apply(this, args);
      };
    })()`);
    await paint.selectTool('text');
    const canvas = await paint.canvasGeometry();
    await session.mouseClick({
      x: canvas.left + canvas.width / 2,
      y: canvas.top + canvas.height / 2,
    });
    await session.waitForFunction('document.querySelector("#text-editor-input") !== null');
    await session.evaluate(`(() => {
      const editor = document.querySelector('#text-editor-input');
      editor.value = 'ABC';
      editor.dispatchEvent(new Event('input', { bubbles: true }));
      editor.setSelectionRange(1, 2);
    })()`);

    await clickVisible('#btn-text-menu');
    await clickVisible('.text-style-option[data-text-style="bold"]');
    await clickVisible('#btn-text-menu');
    assert.deepEqual(await session.evaluate(`(() => {
      const editor = document.querySelector('#text-editor-input');
      return editor ? {
        value: editor.value,
        selectionStart: editor.selectionStart,
        selectionEnd: editor.selectionEnd,
        styleRanges: editor._styleRanges,
      } : null;
    })()`), {
      value: 'ABC',
      selectionStart: 1,
      selectionEnd: 2,
      styleRanges: [{ start: 1, end: 2, styles: ['bold'] }],
    });

    assert.deepEqual(await session.evaluate(`(() => {
      const editor = document.querySelector('#text-editor-input');
      editor.setRangeText('X', 0, 0, 'end');
      editor.dispatchEvent(new Event('input', { bubbles: true }));
      return {
        value: editor.value,
        selectionStart: editor.selectionStart,
        styleRanges: editor._styleRanges,
      };
    })()`), {
      value: 'XABC',
      selectionStart: 1,
      styleRanges: [{ start: 2, end: 3, styles: ['bold'] }],
    });

    await clickVisible('.text-editor-ok');
    await session.waitForFunction('document.querySelector("#text-editor-input") === null');
    const draws = await session.evaluate('window.__textStyleDraws');
    assert.deepEqual(draws.map(({ text, font }) => [text, /bold/i.test(font)]), [
      ['XA', false],
      ['B', true],
      ['C', false],
    ]);
  });

  await step('Apply a whole-text style when there is no selected range', async () => {
    await session.evaluate('window.__textStyleDraws = []');
    await paint.selectTool('text');
    const canvas = await paint.canvasGeometry();
    await session.mouseClick({
      x: canvas.left + canvas.width / 3,
      y: canvas.top + canvas.height / 3,
    });
    await session.waitForFunction('document.querySelector("#text-editor-input") !== null');
    await session.evaluate(`(() => {
      const editor = document.querySelector('#text-editor-input');
      editor.value = 'DEF';
      editor.dispatchEvent(new Event('input', { bubbles: true }));
      editor.setSelectionRange(3, 3);
    })()`);
    await clickVisible('#btn-text-menu');
    await clickVisible('.text-style-option[data-text-style="bold"]');
    await clickVisible('#btn-text-menu');
    assert.deepEqual(await session.evaluate(`(() => {
      const editor = document.querySelector('#text-editor-input');
      return editor ? [editor.value, editor.selectionStart, editor.selectionEnd] : null;
    })()`), ['DEF', 3, 3]);
    await clickVisible('.text-editor-ok');
    await session.waitForFunction('document.querySelector("#text-editor-input") === null');
    assert.deepEqual(await session.evaluate('window.__textStyleDraws.filter(({ text }) => text.includes("DEF")).map(({ text, font }) => [text, /bold/i.test(font)])'), [
      ['DEF', false],
    ]);
  });
});
