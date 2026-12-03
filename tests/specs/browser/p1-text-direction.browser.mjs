import assert from 'node:assert/strict';
import { browser, browserTest, clickVisible, paint } from './p1-browser-context.mjs';

browserTest({
  id: 'p1-text-direction',
  name: 'Text direction follows strong text and keeps manual overrides editable',
  category: 'e2e-feature',
  device: 'Desktop',
  viewport: { width: 1280, height: 800, deviceScaleFactor: 1 },
}, async ({ browser: session, step }) => {
  await step('Open Text editor and enter digits followed by Hebrew', async () => {
    await paint.open({ width: 1280, height: 800, deviceScaleFactor: 1 });
    await paint.selectTool('text');
    const canvas = await paint.canvasGeometry();
    await session.mouseClick({
      x: canvas.left + canvas.width * 0.25,
      y: canvas.top + canvas.height * 0.25,
    });
    await session.waitForFunction('document.querySelector("#text-editor-input")');
    await session.send('Input.insertText', { text: '123 שלום' });
    assert.equal(await session.evaluate(
      'getComputedStyle(document.querySelector("#text-editor-input")).direction',
    ), 'rtl');
    assert.equal(
      await session.evaluate('document.querySelector(".text-editor-direction").textContent.trim()'),
      '⇄ Right to left',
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
      '⇄ Left to right',
      'automatic direction and the chip update after editing the first strong character',
    );
    await session.evaluate(`(() => {
      const input = document.querySelector('#text-editor-input');
      input.setSelectionRange(0, input.value.length);
    })()`);
    await session.send('Input.insertText', { text: '123 שלום' });
    assert.equal(
      await session.evaluate('document.querySelector(".text-editor-direction").textContent.trim()'),
      '⇄ Right to left',
    );
  });
  await step('Focus the header direction select and preserve the live edit range', async () => {
    await session.evaluate(`(() => {
      const input = document.querySelector('#text-editor-input');
      input.setSelectionRange(2, 6);
      window.__directionEditorBefore = {
        value: input.value,
        start: input.selectionStart,
        end: input.selectionEnd,
      };
    })()`);
    await clickVisible('#btn-text-menu');
    await clickVisible('#text-direction-mode');
    await session.waitForFunction(
      'document.activeElement === document.querySelector("#text-direction-mode")',
    );
    await session.evaluate(`(() => {
      const select = document.querySelector('#text-direction-mode');
      select.value = 'ltr';
      select.dispatchEvent(new Event('change', { bubbles: true }));
      return new Promise((resolve) => setTimeout(resolve, 20));
    })()`);
    let after = await session.evaluate(`(() => {
      const input = document.querySelector('#text-editor-input');
      return {
        value: input?.value,
        start: input?.selectionStart,
        end: input?.selectionEnd,
        direction: input ? getComputedStyle(input).direction : null,
        editorPresent: Boolean(input),
      };
    })()`);
    assert.deepEqual(after, {
      ...await session.evaluate('window.__directionEditorBefore'),
      direction: 'ltr',
      editorPresent: true,
    });
    assert.equal(
      await session.evaluate('document.querySelector(".text-editor-direction").textContent.trim()'),
      '⇄ Left to right',
      'the chip follows a manual direction-mode change',
    );

    await session.evaluate(`(() => {
      const select = document.querySelector('#text-direction-mode');
      select.value = 'auto';
      select.dispatchEvent(new Event('change', { bubbles: true }));
      return new Promise((resolve) => setTimeout(resolve, 20));
    })()`);
    after = await session.evaluate(`(() => {
      const input = document.querySelector('#text-editor-input');
      return {
        value: input?.value,
        start: input?.selectionStart,
        end: input?.selectionEnd,
        direction: input ? getComputedStyle(input).direction : null,
      };
    })()`);
    assert.equal(after.value, (await session.evaluate('window.__directionEditorBefore')).value);
    assert.equal(after.start, 2);
    assert.equal(after.end, 6);
    assert.equal(after.direction, 'rtl');
    assert.equal(
      await session.evaluate('document.querySelector(".text-editor-direction").textContent.trim()'),
      '⇄ Right to left',
      'the chip follows the resolved direction when automatic mode is restored',
    );
    await clickVisible('#btn-text-menu');
  });
  await step('Manually override direction and retain the active text/caret', async () => {
    const before = await session.evaluate(`(() => {
      const input = document.querySelector('#text-editor-input');
      return { value: input.value, start: input.selectionStart, end: input.selectionEnd };
    })()`);
    await clickVisible('.text-editor-direction');
    const after = await session.evaluate(`(() => {
      const input = document.querySelector('#text-editor-input');
      return {
        value: input?.value,
        start: input?.selectionStart,
        end: input?.selectionEnd,
        direction: input ? getComputedStyle(input).direction : null,
        focused: document.activeElement === input,
      };
    })()`);
    assert.equal(after.value, before.value);
    assert.equal(after.start, before.start);
    assert.equal(after.end, before.end);
    assert.equal(after.direction, 'ltr');
    assert.equal(after.focused, true);
    assert.equal(
      await session.evaluate('document.querySelector(".text-editor-direction").textContent.trim()'),
      '⇄ Left to right',
    );
    await session.evaluate(`(() => {
      const input = document.querySelector('#text-editor-input');
      input.setSelectionRange(input.value.length, input.value.length);
    })()`);
    await session.send('Input.insertText', { text: ' English' });
    assert.equal(await session.evaluate(
      'getComputedStyle(document.querySelector("#text-editor-input")).direction',
    ), 'ltr');
  });
  await step('Restore automatic direction and cancel without committing', async () => {
    await session.evaluate(`(() => {
      const select = document.querySelector('#text-direction-mode');
      select.value = 'auto';
      select.dispatchEvent(new Event('change', { bubbles: true }));
    })()`);
    assert.equal(await session.evaluate(
      'getComputedStyle(document.querySelector("#text-editor-input")).direction',
    ), 'rtl');
    await session.send('Input.dispatchKeyEvent', {
      type: 'keyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27,
    });
    assert.equal(await session.evaluate('Boolean(document.querySelector("#text-editor-input"))'), false);
  });
});
