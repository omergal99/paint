import assert from 'node:assert/strict';
import { browser, browserTest, clickVisible, paint } from './p1-browser-context.mjs';

const clickCurrentCenter = async (session, selector) => {
  let point = await session.evaluate(`(() => {
    const rect = document.querySelector(${JSON.stringify(selector)})?.getBoundingClientRect();
    return rect ? { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 } : null;
  })()`);
  for (let attempt = 0; point && attempt < 4; attempt += 1) {
    await session.send('Input.dispatchMouseEvent', { type: 'mouseMoved', ...point });
    const current = await session.evaluate(`(() => {
      const element = document.querySelector(${JSON.stringify(selector)});
      const rect = element?.getBoundingClientRect();
      if (!rect) return null;
      return {
        x: rect.left + rect.width / 2,
        y: rect.top + rect.height / 2,
        hit: document.elementFromPoint(${point.x}, ${point.y})?.closest(${JSON.stringify(selector)}) === element,
      };
    })()`);
    if (current?.hit) {
      await session.send('Input.dispatchMouseEvent', {
        type: 'mousePressed', ...point, button: 'left', buttons: 1, clickCount: 1,
      });
      await session.send('Input.dispatchMouseEvent', {
        type: 'mouseReleased', ...point, button: 'left', buttons: 0, clickCount: 1,
      });
      return;
    }
    point = current && { x: current.x, y: current.y };
  }
  throw new Error(`Unable to click the current center of ${selector}`);
};

browserTest({
  id: 'p1-text-direction',
  name: 'Text direction persists without moving the editor or misaligning committed RTL text',
  category: 'e2e-feature',
  device: 'Desktop',
  viewport: { width: 1280, height: 800, deviceScaleFactor: 1 },
}, async ({ browser: session, step }) => {
  await step('Open Text editor and enter digits followed by Hebrew', async () => {
    await paint.open({ width: 1280, height: 800, deviceScaleFactor: 1 });
    await paint.selectTool('text');
    const canvas = await paint.canvasGeometry();
    const point = {
      x: canvas.left + canvas.width * 0.25,
      y: canvas.top + canvas.height * 0.25,
    };
    await session.mouseClick(point);
    await session.waitForFunction('document.querySelector("#text-editor-input")');
    const emptyInputBounds = await session.evaluate(`(() => {
      const rect = document.querySelector('#text-editor-input').getBoundingClientRect();
      return { left: rect.left, top: rect.top, width: rect.width, height: rect.height };
    })()`);
    const toolbarDragHandle = await session.evaluate(`(() => {
      const toolbar = document.querySelector('.text-editor-toolbar');
      const indicator = toolbar?.firstElementChild;
      return {
        tag: indicator?.dataset.tag,
        icon: indicator?.querySelector('svg.icon') !== null,
      };
    })()`);
    assert.deepEqual(toolbarDragHandle, {
      tag: 'text-editor-drag-handle-icon',
      icon: true,
    });
    await session.evaluate(`(() => {
      window.__textDirectionDraws = [];
      const original = CanvasRenderingContext2D.prototype.fillText;
      CanvasRenderingContext2D.prototype.fillText = function (text, x, y, ...rest) {
        if (this.canvas?.id === 'text-layer-canvas') {
          window.__textDirectionDraws.push({
            text: String(text),
            x,
            y,
            direction: this.direction,
            textAlign: this.textAlign,
          });
        }
        return original.call(this, text, x, y, ...rest);
      };
    })()`);
    await session.send('Input.insertText', { text: '123 שלום' });
    const rtlInputBounds = await session.evaluate(`(() => {
      const rect = document.querySelector('#text-editor-input').getBoundingClientRect();
      return { left: rect.left, top: rect.top, width: rect.width, height: rect.height };
    })()`);
    for (const key of ['left', 'top', 'width', 'height']) {
      assert.ok(
        Math.abs(rtlInputBounds[key] - emptyInputBounds[key]) <= 1,
        `automatic RTL direction keeps the editor ${key} stable`,
      );
    }
    assert.equal(await session.evaluate(
      'getComputedStyle(document.querySelector("#text-editor-input")).direction',
    ), 'rtl');
    assert.equal(
      await session.evaluate('document.querySelector(".text-editor-direction").textContent.trim()'),
      'RTL',
    );
    assert.deepEqual(await session.evaluate(`(() => {
      const chip = document.querySelector('.text-editor-direction');
      return {
        label: chip.getAttribute('aria-label'),
        description: chip.getAttribute('aria-description'),
        pressed: chip.getAttribute('aria-pressed'),
      };
    })()`), {
      label: 'Text direction: Right to left',
      description: 'Automatic',
      pressed: 'false',
    });
    await session.evaluate(`(() => {
      const input = document.querySelector('#text-editor-input');
      input.setSelectionRange(0, input.value.length);
    })()`);
    await session.send('Input.insertText', { text: '123 English' });
    assert.equal(
      await session.evaluate('document.querySelector(".text-editor-direction").textContent.trim()'),
      'LTR',
      'automatic direction and the chip update after editing the first strong character',
    );
    await session.evaluate(`(() => {
      const input = document.querySelector('#text-editor-input');
      input.setSelectionRange(0, input.value.length);
    })()`);
    await session.send('Input.insertText', { text: '123 שלום' });
    assert.equal(
      await session.evaluate('document.querySelector(".text-editor-direction").textContent.trim()'),
      'RTL',
    );
    await session.evaluate(`(() => {
      const input = document.querySelector('#text-editor-input');
      input.setSelectionRange(2, 6);
      window.__directionEditorBefore = {
        value: input.value,
        start: input.selectionStart,
        end: input.selectionEnd,
      };
    })()`);
  });
  await step('Change direction in Tools settings without losing the live edit', async () => {
    const selected = await session.evaluate(`(() => {
      window.__selectionFreezeErrors = [];
      window.addEventListener('error', (event) => window.__selectionFreezeErrors.push(event.message));
      window.addEventListener('unhandledrejection', (event) => window.__selectionFreezeErrors.push(String(event.reason)));
      const trigger = document.querySelector('#text-history-select-trigger');
      trigger.style.userSelect = 'all';
      const range = document.createRange();
      range.selectNodeContents(trigger);
      const selection = window.getSelection();
      selection.removeAllRanges();
      selection.addRange(range);
      return selection.toString();
    })()`);
    assert.equal(selected, 'Recent text');
    for (let cycle = 0; cycle < 2; cycle += 1) {
      await clickVisible('#btn-settings');
      await session.waitForFunction('document.querySelector("#settings-dialog")?.open === true');
      await clickVisible('#settings-dialog .settings-close');
      await session.waitForFunction('document.querySelector("#settings-dialog")?.open === false');
    }
    assert.deepEqual(await session.evaluate(`({
      readyState: document.readyState,
      canvasPresent: Boolean(document.querySelector('#paint-canvas')),
      editorPresent: Boolean(document.querySelector('#text-editor-input')),
      errors: window.__selectionFreezeErrors,
    })`), {
      readyState: 'complete',
      canvasPresent: true,
      editorPresent: true,
      errors: [],
    });
    await clickVisible('#btn-text-menu');
    assert.equal(await session.evaluate(
      'document.querySelector("#text-tool-settings-link") !== null'
        + ' && document.querySelector("#text-direction-mode") === null',
    ), true);
    await clickVisible('#text-tool-settings-link');
    await session.waitForFunction(
      'document.querySelector("#settings-dialog")?.open === true'
        + ' && document.querySelector("#setting-text-direction-mode") !== null',
    );
    assert.equal(await session.evaluate(
      'document.querySelector("#settings-tab-tools")?.getAttribute("aria-selected")',
    ), 'true');
    await session.waitForFunction(
      'document.querySelector("#text-tool-settings-group")?.classList.contains("settings-target-highlight")',
    );
    assert.equal(await session.evaluate(
      'document.querySelector("#text-tool-settings-group")?.classList.contains("settings-target-highlight")',
    ), true);
    await session.evaluate(`(() => {
      const select = document.querySelector('#setting-text-direction-mode');
      select.value = 'rtl';
      select.dispatchEvent(new Event('change', { bubbles: true }));
      return new Promise((resolve) => setTimeout(resolve, 20));
    })()`);
    const after = await session.evaluate(`(() => {
      const input = document.querySelector('#text-editor-input');
      return {
        value: input?.value,
        start: input?.selectionStart,
        end: input?.selectionEnd,
        direction: input ? getComputedStyle(input).direction : null,
        editorPresent: Boolean(input),
        preferredDirection: document.querySelector('#setting-text-direction-mode')?.value,
      };
    })()`);
    assert.deepEqual(after, {
      ...await session.evaluate('window.__directionEditorBefore'),
      direction: 'rtl',
      editorPresent: true,
      preferredDirection: 'rtl',
    });
    await clickVisible('#settings-dialog .settings-close');
    await session.waitForFunction('document.querySelector("#settings-dialog")?.open === false');
    const expectedRtlAnchor = await session.evaluate(`(() => {
      const input = document.querySelector('#text-editor-input');
      return Number.parseFloat(input.parentElement.style.left) + input.offsetWidth;
    })()`);
    await clickVisible('.text-editor-ok');
    await session.waitForFunction('document.querySelector("#text-editor-input") === null');
    const draws = await session.evaluate('window.__textDirectionDraws');
    assert.ok(draws.length > 0, 'the committed RTL text is painted');
    assert.equal(draws[0].direction, 'rtl');
    assert.equal(draws[0].textAlign, 'right');
    assert.equal(
      draws[0].x,
      expectedRtlAnchor,
      'the text renderer places its right edge at the stable editor field edge',
    );
    const rightmostPixel = await session.evaluate(`(() => {
      const canvas = document.querySelector('#text-layer-canvas');
      const { data } = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height);
      let rightmost = -1;
      for (let y = 0; y < canvas.height; y += 1) {
        for (let x = canvas.width - 1; x >= 0; x -= 1) {
          if (data[(y * canvas.width + x) * 4 + 3] !== 0) {
            rightmost = Math.max(rightmost, x);
            break;
          }
        }
      }
      return rightmost;
    })()`);
    assert.ok(
      rightmostPixel <= expectedRtlAnchor && expectedRtlAnchor - rightmostPixel < 12,
      `rendered RTL glyphs end near the editor edge (rightmost=${rightmostPixel}, anchor=${expectedRtlAnchor})`,
    );
  });

  await step('Manual direction toggles update the persisted preference', async () => {
    await paint.selectTool('text');
    const canvas = await paint.canvasGeometry();
    await session.mouseClick({
      x: canvas.left + canvas.width * 0.5,
      y: canvas.top + canvas.height * 0.5,
    });
    await session.waitForFunction('document.querySelector("#text-editor-input") !== null');
    assert.equal(await session.evaluate(
      'getComputedStyle(document.querySelector("#text-editor-input")).direction',
    ), 'rtl');
    await session.evaluate(`(() => {
      const input = document.querySelector('#text-editor-input');
      input.value = '123 שלום';
      input.dispatchEvent(new Event('input', { bubbles: true }));
      input.setSelectionRange(2, 6);
    })()`);
    await session.waitForFunction(`(() => {
      const button = document.querySelector('.text-editor-direction');
      if (!button) return false;
      const rect = button.getBoundingClientRect();
      return document.elementFromPoint(
        rect.left + rect.width / 2,
        rect.top + rect.height / 2,
      )?.closest('.text-editor-direction') === button;
    })()`);
    const before = await session.evaluate(`(() => {
      const input = document.querySelector('#text-editor-input');
      const editor = input.getBoundingClientRect();
      const toolbar = document.querySelector('.text-editor-toolbar').getBoundingClientRect();
      return {
        value: input.value,
        start: input.selectionStart,
        end: input.selectionEnd,
        editorBounds: {
          left: editor.left,
          top: editor.top,
          width: editor.width,
          height: editor.height,
        },
        toolbarLeft: toolbar.left,
        toolbarRight: toolbar.right,
      };
    })()`);
    const directionTarget = await session.evaluate(`(() => {
      const button = document.querySelector('.text-editor-direction');
      const rect = button.getBoundingClientRect();
      const toolbar = button.closest('.text-editor-toolbar');
      const center = { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
      const hitElement = document.elementFromPoint(center.x, center.y);
      const toolbarRect = toolbar.getBoundingClientRect();
      return {
        bounds: { left: rect.left, right: rect.right, top: rect.top, bottom: rect.bottom },
        toolbarBounds: {
          left: toolbarRect.left,
          right: toolbarRect.right,
          top: toolbarRect.top,
          bottom: toolbarRect.bottom,
        },
        hitTag: hitElement?.tagName,
        hitClass: hitElement?.className,
        hit: hitElement?.closest('.text-editor-direction') === button,
      };
    })()`);
    assert.ok(directionTarget.hit, `direction control receives its center click: ${JSON.stringify(directionTarget)}`);
    await session.evaluate(`(() => {
      window.__directionControlEvents = [];
      for (const type of ['pointerdown', 'click']) {
        document.addEventListener(type, (event) => {
          window.__directionControlEvents.push({
            type,
            target: event.target?.className || event.target?.id || event.target?.tagName,
          });
        }, true);
      }
    })()`);
    await clickCurrentCenter(session, '.text-editor-direction');
    const after = await session.evaluate(`(() => {
      const input = document.querySelector('#text-editor-input');
      const editor = input?.getBoundingClientRect();
      return {
        value: input?.value,
        start: input?.selectionStart,
        end: input?.selectionEnd,
        direction: input ? getComputedStyle(input).direction : null,
        editorBounds: editor && {
          left: editor.left,
          top: editor.top,
          width: editor.width,
          height: editor.height,
        },
        focused: document.activeElement === input,
        preferredDirection: document.querySelector('#setting-text-direction-mode')?.value,
        events: window.__directionControlEvents,
        toolbar: (() => {
          const rect = document.querySelector('.text-editor-toolbar').getBoundingClientRect();
          return { left: rect.left, right: rect.right };
        })(),
      };
    })()`);
    assert.ok(
      after.events.some((event) => event.type === 'click'
        && String(event.target).split(/\s+/).includes('text-editor-direction')),
      `the pointer click reaches the direction control: ${JSON.stringify(after.events)}`,
    );
    assert.equal(after.value, before.value, JSON.stringify(after));
    assert.equal(after.start, before.start);
    assert.equal(after.end, before.end);
    assert.equal(after.direction, 'ltr');
    assert.equal(after.focused, true);
    assert.equal(after.preferredDirection, 'ltr');
    for (const key of ['left', 'top', 'width', 'height']) {
      assert.ok(
        Math.abs(after.editorBounds[key] - before.editorBounds[key]) <= 1,
        `manual direction changes keep the editor ${key} stable`,
      );
    }
    assert.ok(Math.abs(after.toolbar.left - before.toolbarLeft) <= 1);
    assert.ok(Math.abs(after.toolbar.right - before.toolbarRight) <= 1);
    await session.send('Input.dispatchKeyEvent', {
      type: 'keyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27,
    });
    await session.waitForFunction('document.querySelector("#text-editor-input") === null');
  });
  await step('Reload and verify the saved direction preference', async () => {
    await session.reload();
    await session.waitForApplication(
      'window.__paintLocalTestReady === true && document.querySelector("#paint-canvas")?.width > 0',
    );
    await paint.selectTool('text');
    const canvas = await paint.canvasGeometry();
    await session.mouseClick({
      x: canvas.left + canvas.width * 0.65,
      y: canvas.top + canvas.height * 0.65,
    });
    await session.waitForFunction('document.querySelector("#text-editor-input") !== null');
    assert.equal(await session.evaluate(
      'document.querySelector("#setting-text-direction-mode")?.value',
    ), 'ltr');
    assert.equal(await session.evaluate(
      'getComputedStyle(document.querySelector("#text-editor-input")).direction',
    ), 'ltr');
    await session.send('Input.dispatchKeyEvent', {
      type: 'keyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27,
    });
    await session.waitForFunction('document.querySelector("#text-editor-input") === null');
  });
});
