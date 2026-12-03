import assert from 'node:assert/strict';
import { browser, browserTest, paint } from './p1-browser-context.mjs';

browserTest({
  id: 'p1-off-canvas-text-recovery',
  name: 'Committed text remains keyboard reachable beyond canvas edges',
  category: 'e2e-feature',
  device: 'Desktop',
  viewport: { width: 1280, height: 800, deviceScaleFactor: 1 },
}, async ({ browser: session, step }) => {
  await step('Commit a text object and enable its keyboard focus target', async () => {
    await paint.open({ width: 1280, height: 800, deviceScaleFactor: 1 });
    await paint.selectTool('text');
    const canvas = await paint.canvasGeometry();
    await session.mouseClick({
      x: canvas.left + canvas.width * 0.1,
      y: canvas.top + canvas.height * 0.25,
    });
    await session.waitForFunction('document.querySelector("#text-editor-input")');
    await session.send('Input.insertText', { text: 'Recover me' });
    await session.evaluate(`(() => {
      window.__textEditorOkClickCount = 0;
      window.__textEditorPointerEvents = [];
      for (const type of ['pointerdown', 'mousedown', 'pointerup', 'mouseup', 'click']) {
        window.addEventListener(type, (event) => {
          window.__textEditorPointerEvents.push({ type, target: event.target?.className });
        }, { capture: true });
      }
      document.querySelector('.text-editor-ok')?.addEventListener('click', () => {
        window.__textEditorOkClickCount += 1;
      }, { capture: true });
    })()`);
    const okHitTest = await session.evaluate(`(() => {
      const button = document.querySelector('.text-editor-ok');
      const rect = button.getBoundingClientRect();
      const x = rect.left + rect.width / 2;
      const y = rect.top + rect.height / 2;
      const describe = (element) => {
        const bounds = element.getBoundingClientRect();
        const style = getComputedStyle(element);
        return {
          tag: element.tagName,
          className: element.className,
          bounds: [bounds.left, bounds.top, bounds.width, bounds.height],
          position: style.position,
          zIndex: style.zIndex,
          pointerEvents: style.pointerEvents,
          hidden: element.hidden,
        };
      };
      return {
        button: describe(button),
        point: { x, y },
        hitStack: document.elementsFromPoint(x, y).slice(0, 8).map(describe),
      };
    })()`);
    assert.equal(
      okHitTest.hitStack[0]?.className,
      'text-editor-ok',
      `editor OK control must be the top DOM hit before pointer input: ${JSON.stringify(okHitTest)}`,
    );
    await session.mouseClick(okHitTest.point);
    await session.waitForFunction('document.querySelector("#text-editor-input") === null');
    const clickEvidence = await session.evaluate(`(() => {
      const button = document.querySelector('.text-editor-ok');
      const rect = button?.getBoundingClientRect();
      const hit = rect && document.elementFromPoint(rect.left + rect.width / 2, rect.top + rect.height / 2);
      return {
        count: window.__textEditorOkClickCount,
        events: window.__textEditorPointerEvents,
        button: button?.outerHTML,
        hit: hit?.outerHTML?.slice(0, 180),
        rect: rect && [rect.left, rect.top, rect.width, rect.height],
      };
    })()`);
    assert.equal(clickEvidence.count, 1, `text editor OK button did not receive the click: ${JSON.stringify({ okHitTest, clickEvidence })}`);
    await session.waitForFunction(
      'document.querySelector(".text-object-focus-layer .text-object-focus-target")',
    );
    await session.evaluate(`(() => {
      const checkbox = document.querySelector('#text-layer-visible');
      checkbox.checked = true;
      checkbox.dispatchEvent(new Event('change', { bubbles: true }));
    })()`);
    await session.waitForFunction(
      'document.querySelector(".text-object-focus-layer")?.getAttribute("aria-hidden") === "false"',
    );
  });
  await step('Move the text focus target beyond the left edge with keyboard input', async () => {
    const targetPoint = await session.evaluate(`(() => {
      const rect = document.querySelector('.text-object-focus-target')?.getBoundingClientRect();
      return rect ? { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 } : null;
    })()`);
    assert.ok(targetPoint, 'committed text should expose a visible focus target');
    await session.mouseClick(targetPoint);
    await session.waitForFunction(
      'document.querySelector("#text-editor-input") === null'
        + ' && document.activeElement?.classList.contains("text-object-focus-target")',
    );
    for (let index = 0; index < 12; index += 1) {
      await session.send('Input.dispatchKeyEvent', {
        type: 'keyDown',
        key: 'ArrowLeft',
        code: 'ArrowLeft',
        windowsVirtualKeyCode: 37,
        modifiers: 8,
      });
      await session.send('Input.dispatchKeyEvent', {
        type: 'keyUp',
        key: 'ArrowLeft',
        code: 'ArrowLeft',
        windowsVirtualKeyCode: 37,
        modifiers: 8,
      });
    }
    const offCanvas = await session.evaluate(`(() => {
      const layer = document.querySelector('.text-object-focus-layer');
      const target = layer?.querySelector('.text-object-focus-target');
      const canvas = document.querySelector('#paint-canvas');
      window.__offCanvasTextTargetLeft = target?.getBoundingClientRect().left;
      return {
        hidden: layer?.getAttribute('aria-hidden'),
        role: target?.getAttribute('role'),
        tabIndex: target?.tabIndex,
        left: target?.getBoundingClientRect().left,
        canvasLeft: canvas?.getBoundingClientRect().left,
        active: document.activeElement?.dataset.textObjectId === target?.dataset.textObjectId,
      };
    })()`);
    assert.equal(offCanvas.hidden, 'false');
    assert.equal(offCanvas.role, 'button');
    assert.equal(offCanvas.tabIndex, 0);
    assert.equal(offCanvas.active, true, 'keyboard movement must retain focus without a refocus');
    assert.ok(
      offCanvas.left < offCanvas.canvasLeft,
      `focused keyboard target should move past the canvas edge: ${JSON.stringify(offCanvas)}`,
    );
  });
  await step('Use the focused target to nudge the text back toward the canvas', async () => {
    await session.send('Input.dispatchKeyEvent', {
      type: 'keyDown', key: 'ArrowRight', code: 'ArrowRight', windowsVirtualKeyCode: 39,
    });
    await session.send('Input.dispatchKeyEvent', {
      type: 'keyUp', key: 'ArrowRight', code: 'ArrowRight', windowsVirtualKeyCode: 39,
    });
    const recovered = await session.evaluate(`(() => {
      const target = document.querySelector('.text-object-focus-target');
      return {
        left: target?.getBoundingClientRect().left,
        active: document.activeElement?.dataset.textObjectId === target?.dataset.textObjectId,
      };
    })()`);
    assert.equal(recovered.active, true);
    assert.equal(recovered.left, await session.evaluate('window.__offCanvasTextTargetLeft + 1'));
    assert.ok(recovered.left > -100);
  });
});
