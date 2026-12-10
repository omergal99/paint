import assert from 'node:assert/strict';
import { browser, browserTest, clickVisible, paint } from './p1-browser-context.mjs';

const expectedTips = [
  'round', 'soft', 'square', 'diamond', 'ellipse', 'line', 'star', 'octopus',
  'heart', 'flower', 'clover', 'cloud', 'moon', 'lightning', 'leaf',
  'teardrop', 'hexagon', 'cross', 'paw', 'sun',
];

browserTest({
  id: 'p1-brush-tip-shapes',
  name: 'Brush Studio exposes the expanded, labelled tip-shape gallery',
  category: 'e2e-feature',
  device: 'Desktop',
  viewport: { width: 1280, height: 800, deviceScaleFactor: 1 },
}, async ({ step }) => {
  await step('Open Brush Studio and verify all tip shapes have accessible names', async () => {
    await paint.open({ width: 1280, height: 800, deviceScaleFactor: 1 });
    await paint.selectTool('select');
    const brushButton = await browser.evaluate(`(() => {
      const button = document.querySelector('[data-tag="tool-brush"]');
      const rect = button.getBoundingClientRect();
      return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
    })()`);
    await browser.send('Input.dispatchMouseEvent', { type: 'mouseMoved', ...brushButton });
    await browser.send('Input.dispatchMouseEvent', {
      type: 'mousePressed',
      ...brushButton,
      button: 'right',
      buttons: 2,
      clickCount: 1,
    });
    await browser.send('Input.dispatchMouseEvent', {
      type: 'mouseReleased',
      ...brushButton,
      button: 'right',
      buttons: 0,
      clickCount: 1,
    });
    await browser.waitForFunction(
      'document.querySelector("#custom-actions-context-menu")?.classList.contains("open") === true',
    );
    await browser.waitForFunction(
      'document.querySelector("#custom-actions-context-brush-options")?.hidden === false',
    );
    assert.equal(
      await browser.evaluate('document.querySelector("#btn-brush-menu")?.getAttribute("aria-expanded")'),
      'false',
      'right-click must not also open the brush slider menu',
    );
    await clickVisible('#custom-actions-context-brush-options');
    await paint.assertActiveTool('brush');
    await browser.waitForFunction(
      'document.querySelectorAll("[data-brush-tip]").length === 20',
    );
    const gallery = await browser.evaluate(`Array.from(
      document.querySelectorAll('[data-brush-tip]'),
      (button) => ({
        shape: button.dataset.brushTip,
        label: button.getAttribute('aria-label'),
        icon: button.querySelector('svg path, svg circle, svg rect, svg ellipse, svg line') !== null,
      }),
    )`);
    assert.deepEqual(gallery.map(({ shape }) => shape), expectedTips);
    assert.ok(gallery.every(({ label, icon }) => label && icon));

    const advancedState = await browser.evaluate(`(() => {
      const button = document.querySelector('[data-tag="brush-studio-advanced-toggle"]');
      const bounds = button.getBoundingClientRect();
      const section = button.parentElement.getBoundingClientRect();
      return {
        expanded: button.getAttribute('aria-expanded'),
        width: bounds.width,
        sectionWidth: section.width,
        display: getComputedStyle(button).display,
      };
    })()`);
    assert.equal(advancedState.expanded, 'false');
    assert.equal(advancedState.display, 'flex');
    assert.ok(Math.abs(advancedState.width - advancedState.sectionWidth) <= 2);
    await clickVisible('[data-tag="brush-studio-advanced-toggle"]');
    await browser.waitForFunction(
      'document.querySelector("[data-tag=\\"brush-studio-advanced-toggle\\"]")?.getAttribute("aria-expanded") === "true"',
    );
    assert.equal(
      await browser.evaluate('document.querySelector("#brush-studio-advanced-rows")?.hidden'),
      false,
    );
    await clickVisible('[data-tag="brush-studio-advanced-toggle"]');
  });

  await step('Select an added shape and confirm its selected state updates', async () => {
    await paint.selectTool('select');
    await browser.evaluate(`(() => {
      const input = document.getElementById('brush-studio-size');
      input.value = '220';
      input.dispatchEvent(new Event('input', { bubbles: true }));
    })()`);
    await paint.assertActiveTool('brush');
    await clickVisible('[data-brush-tip="flower"]');
    assert.equal(await browser.evaluate(
      'document.querySelector(\'[data-brush-tip="flower"]\')?.classList.contains("active")',
    ), true);
  });

  await step('Multiple shape choices and Random shape preference survive mode changes', async () => {
    await browser.evaluate(`(() => {
      const multiple = document.querySelector('[data-brush-multiple-shapes]');
      multiple.checked = true;
      multiple.dispatchEvent(new Event('input', { bubbles: true }));
    })()`);
    await clickVisible('[data-brush-tip="round"]');
    await clickVisible('[data-brush-tip="square"]');
    await browser.evaluate(`(() => {
      const random = document.querySelector('[data-brush-random-shape]');
      random.checked = true;
      random.dispatchEvent(new Event('input', { bubbles: true }));
    })()`);
    await browser.evaluate(`(() => {
      const multiple = document.querySelector('[data-brush-multiple-shapes]');
      multiple.checked = false;
      multiple.dispatchEvent(new Event('input', { bubbles: true }));
      multiple.checked = true;
      multiple.dispatchEvent(new Event('input', { bubbles: true }));
    })()`);

    const restoredSelection = await browser.evaluate(`(() => ({
      selected: Array.from(document.querySelectorAll('[data-brush-tip].active'), (button) => button.dataset.brushTip),
      randomChecked: document.querySelector('[data-brush-random-shape]').checked,
      randomDisabled: document.querySelector('[data-brush-random-shape]').disabled,
    }))()`);
    assert.deepEqual(restoredSelection.selected, ['round', 'square']);
    assert.equal(restoredSelection.randomChecked, true);
    assert.equal(restoredSelection.randomDisabled, false);

    await clickVisible('[data-brush-tip="square"]');
    const singleSelection = await browser.evaluate(`(() => {
      const random = document.querySelector('[data-brush-random-shape]');
      return {
        selected: Array.from(document.querySelectorAll('[data-brush-tip].active'), (button) => button.dataset.brushTip),
        randomChecked: random.checked,
        randomDisabled: random.disabled,
        randomHelp: random.parentElement.title,
      };
    })()`);
    assert.deepEqual(singleSelection.selected, ['round']);
    assert.equal(singleSelection.randomChecked, true);
    assert.equal(singleSelection.randomDisabled, true);
    assert.match(singleSelection.randomHelp, /at least two shapes/i);
  });

  await step('Tip order supports drag-and-drop and persists after reload', async () => {
    const positions = await browser.evaluate(`(() => ['square', 'round'].map((shape) => {
      const button = document.querySelector('[data-brush-tip="' + shape + '"]');
      button.scrollIntoView({ block: 'center', inline: 'center' });
      const rect = button.getBoundingClientRect();
      return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
    }))()`);
    await browser.mouseDrag({
      fromX: positions[0].x,
      fromY: positions[0].y,
      toX: positions[1].x,
      toY: positions[1].y,
    });
    const orderedBeforeReload = await browser.evaluate(
      'Array.from(document.querySelectorAll("[data-brush-tip]"), (button) => button.dataset.brushTip).slice(0, 3)',
    );
    assert.deepEqual(orderedBeforeReload, ['square', 'round', 'soft']);
    await browser.reload();
    await browser.waitForApplication(
      'window.__paintLocalTestReady === true && document.querySelector("#ribbon")?.classList.contains("ribbon-loading") === false',
    );
    await paint.selectTool('brush');
    await clickVisible('#btn-brush-menu');
    await browser.waitForFunction(
      'document.querySelector("#btn-brush-menu")?.getAttribute("aria-expanded") === "true"',
    );
    await clickVisible('[data-brush-open-studio]');
    await browser.waitForFunction(
      'document.querySelectorAll("[data-brush-tip]").length === 20',
    );
    const orderedAfterReload = await browser.evaluate(
      'Array.from(document.querySelectorAll("[data-brush-tip]"), (button) => button.dataset.brushTip).slice(0, 3)',
    );
    assert.deepEqual(orderedAfterReload, ['square', 'round', 'soft']);
  });
});
