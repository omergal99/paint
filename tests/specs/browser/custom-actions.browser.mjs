import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { createBrowserTest } from '../../core/browser/browser-test.mjs';
import { createBrowserSessionFromEnvironment } from '../../core/browser/browser-session.mjs';
import { createPaintAdapter } from '../../adapters/paint/application.mjs';
import { createTestConfig } from '../../config/test-config.mjs';

const browser = await createBrowserSessionFromEnvironment();
const config = createTestConfig();
const paint = await createPaintAdapter({
  browser,
  baseUrl: process.env.LOCAL_BROWSER_BASE_URL,
});
const browserTest = createBrowserTest({
  test,
  browser,
  runDirectory: process.env.LOCAL_BROWSER_RUN_DIR,
  config,
});

after(() => browser.close());

const controlPoint = (selector) => browser.waitForFunction(`(() => {
  const control = document.querySelector(${JSON.stringify(selector)});
  if (!control || control.hidden || control.disabled) return false;
  control.scrollIntoView({ block: 'center', inline: 'center' });
  const style = getComputedStyle(control);
  if (style.display === 'none' || style.visibility === 'hidden') return false;
  const rect = control.getBoundingClientRect();
  return rect.width > 0 && rect.height > 0
    ? { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 }
    : false;
})()`);

const clickControl = async (selector) => browser.mouseClick(await controlPoint(selector));

const rightClickControl = async (selector) => {
  const { x, y } = await controlPoint(selector);
  await browser.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y });
  await browser.send('Input.dispatchMouseEvent', {
    type: 'mousePressed',
    x,
    y,
    button: 'right',
    buttons: 2,
    clickCount: 1,
  });
  await browser.send('Input.dispatchMouseEvent', {
    type: 'mouseReleased',
    x,
    y,
    button: 'right',
    buttons: 0,
    clickCount: 1,
  });
};

const touchTap = async (selector) => {
  const { x, y } = await controlPoint(selector);
  const touchPoint = { id: 1, x, y, radiusX: 2, radiusY: 2, force: 1 };
  await browser.send('Input.dispatchTouchEvent', {
    type: 'touchStart',
    touchPoints: [touchPoint],
  });
  await browser.send('Input.dispatchTouchEvent', {
    type: 'touchEnd',
    touchPoints: [],
  });
};

const touchDrag = async (selector, from, to) => {
  const point = await controlPoint(selector);
  const start = { id: 1, x: point.x + from.x, y: point.y + from.y, radiusX: 2, radiusY: 2, force: 1 };
  const end = { id: 1, x: point.x + to.x, y: point.y + to.y, radiusX: 2, radiusY: 2, force: 1 };
  await browser.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [start] });
  await browser.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [end] });
  await browser.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
};

const setDirection = async (direction) => {
  await clickControl('#btn-settings');
  await browser.waitForFunction('document.querySelector("#settings-dialog")?.open === true');
  await browser.evaluate(`(() => {
    const control = document.querySelector("#setting-direction");
    if (!control) throw new Error("The interface direction setting is unavailable.");
    control.value = ${JSON.stringify(direction)};
    control.dispatchEvent(new Event("change", { bubbles: true }));
    return document.documentElement.dir;
  })()`);
  await clickControl('#settings-close');
  await browser.waitForFunction(`document.documentElement.dir === ${JSON.stringify(direction)}
    && document.querySelector("#settings-dialog")?.open === false`);
};

const changeRibbonPosition = async (position) => {
  await clickControl(`[data-ribbon-position="${position}"]`);
  await browser.waitForFunction(
    `document.querySelector("#app")?.dataset.ribbonPosition === ${JSON.stringify(position)}`,
  );
};

const currentActions = () => browser.evaluate(`Array.from(
  document.querySelectorAll('#custom-actions-toolbar [data-custom-action-id]'),
  (button) => button.dataset.customActionId,
)`);
let persistedMobileActions = [];

const openManager = async (tap = false) => {
  if (tap) await touchTap('#custom-actions-manage');
  else await clickControl('#custom-actions-manage');
  await browser.waitForFunction('document.querySelector("#custom-actions-dialog")?.open === true');
};

const saveManager = async (tap = false) => {
  if (tap) await touchTap('#custom-actions-save');
  else await clickControl('#custom-actions-save');
  await browser.waitForFunction('document.querySelector("#custom-actions-dialog")?.open === false');
};

const reloadPaint = async () => {
  await browser.navigate(process.env.LOCAL_BROWSER_BASE_URL);
  await browser.waitForApplication(
    'window.__paintLocalTestReady === true && document.querySelector("#paint-canvas")?.width > 0'
      + ' && document.querySelector("#ribbon")?.classList.contains("ribbon-loading") === false',
  );
  await browser.evaluate('new Promise((resolve) => requestAnimationFrame(() => resolve(true)))');
};

const closeSidebarIfOpen = async (tap = false) => {
  const isOpen = await browser.evaluate(
    'getComputedStyle(document.querySelector("#right-sidebar")).display !== "none"',
  );
  if (!isOpen) return;
  if (tap) await touchTap('#sidebar-close');
  else await clickControl('#sidebar-close');
  await browser.waitForFunction(
    'getComputedStyle(document.querySelector("#right-sidebar")).display === "none"',
  );
};

browserTest({
  id: 'custom-actions',
  name: 'Custom Actions persist, reorder, and work in RTL/mobile layouts',
  category: 'e2e-feature',
  device: 'Desktop and mobile emulation',
  viewport: { width: 1280, height: 800, deviceScaleFactor: 1 },
}, async ({ browser: session, step }) => {
  let baselineHash;
  await step('Open Paint and add, reorder, and save Desktop actions', async () => {
    await paint.open({ width: 1280, height: 800, deviceScaleFactor: 1 });
    assert.equal(
      await session.evaluate('document.querySelector(".ribbon-group-custom-actions")?.hidden'),
      true,
      'the empty Custom group starts hidden',
    );
    await rightClickControl('#btn-new');
    await session.waitForFunction(
      'document.querySelector("#custom-actions-context-menu")?.classList.contains("open") === true',
    );
    await clickControl('#custom-actions-context-toggle');
    await session.waitForFunction(
      'document.querySelector(".ribbon-group-custom-actions")?.hidden === false'
        + ' && document.querySelector("#custom-actions-toolbar [data-custom-action-id=\\"newFile\\"]") !== null',
    );
    await rightClickControl('#btn-new');
    await clickControl('#custom-actions-context-toggle');
    await session.waitForFunction(
      'document.querySelector("#custom-actions-toolbar [data-custom-action-id=\\"newFile\\"]") === null',
    );
    assert.equal(
      await session.evaluate('document.querySelector(".ribbon-group-custom-actions .ribbon-group-title [data-i18n=\\"ui.custom\\"]")?.textContent.trim()'),
      'Custom',
    );
    assert.equal(await session.evaluate('document.querySelector("#custom-actions-title")?.textContent'), 'Custom actions');
    assert.equal(
      await session.evaluate(`(() => {
        const title = document.querySelector('.ribbon-group-custom-actions .ribbon-group-title');
        const manage = document.querySelector('#custom-actions-manage');
        const label = title?.querySelector('.ribbon-group-title-label');
        const manageRect = manage.getBoundingClientRect();
        return title?.contains(manage) === true
          && title?.contains(label) === true
          && manageRect.width === 16
          && manageRect.height === 16
          && document.querySelector('#custom-actions-manage svg path')?.getAttribute('d')
            !== document.querySelector('#btn-settings svg path')?.getAttribute('d');
      })()`),
      true,
    );
    baselineHash = await paint.sampleHash();
    await openManager();
    await clickControl('[data-custom-action-add="brushTool"]');
    await clickControl('[data-custom-action-add="pencilTool"]');
    const dragBounds = await session.evaluate(`(() => {
      const source = document.querySelector('#custom-actions-selected [data-custom-action-item="brushTool"]');
      const target = document.querySelector('#custom-actions-selected [data-custom-action-item="pencilTool"]');
      source.scrollIntoView({ block: 'center' });
      target.scrollIntoView({ block: 'center' });
      const from = source.getBoundingClientRect();
      const to = target.getBoundingClientRect();
      return {
        fromX: from.left + from.width / 2,
        fromY: from.top + from.height / 2,
        toX: to.left + to.width / 2,
        toY: to.bottom - 2,
      };
    })()`);
    await session.mouseDrag(dragBounds);
    await session.waitForFunction(`JSON.stringify(Array.from(
      document.querySelectorAll('#custom-actions-selected [data-custom-action-item]'),
      (item) => item.dataset.customActionItem,
    )) === '["pencilTool","brushTool"]'`);
    await saveManager();
    assert.deepEqual(await currentActions(), ['pencilTool', 'brushTool']);
  });
  await step('Run a pinned command and verify it does not change canvas pixels', async () => {
    await clickControl('#custom-actions-toolbar [data-custom-action-id="pencilTool"]');
    await session.waitForFunction(
      'document.querySelector(\'.tool-btn[data-tool="pencil"]\')?.classList.contains("active") === true',
    );
    assert.equal(await paint.sampleHash(), baselineHash);
  });
  await step('Reload and verify the saved action order survives', async () => {
    await reloadPaint();
    assert.deepEqual(await currentActions(), ['pencilTool', 'brushTool']);
  });
  await step('Check RTL desktop rendering across top, left, right, bottom, and floating ribbon layouts', async () => {
    await setDirection('rtl');
    await clickControl('#btn-settings');
    await browser.waitForFunction('document.querySelector("#settings-dialog")?.open === true');
    await clickControl('[data-settings-tab="ribbon"]');
    for (const position of ['top', 'left', 'right', 'bottom', 'float']) {
      await changeRibbonPosition(position);
      const bounds = await session.evaluate(`(() => {
        const group = document.querySelector('.ribbon-group-custom-actions');
        group.scrollIntoView({ block: 'nearest', inline: 'nearest' });
        const rect = group.getBoundingClientRect();
        return {
          position: document.querySelector('#app').dataset.ribbonPosition,
          width: rect.width,
          height: rect.height,
          left: rect.left,
          right: rect.right,
          top: rect.top,
          bottom: rect.bottom,
          viewportWidth: window.innerWidth,
          viewportHeight: window.innerHeight,
        };
      })()`);
      assert.equal(bounds.position, position);
      assert.ok(bounds.width > 0 && bounds.height > 0);
      assert.ok(bounds.left >= 0 && bounds.right <= bounds.viewportWidth);
      assert.ok(bounds.top >= 0 && bounds.bottom <= bounds.viewportHeight);
    }
    await changeRibbonPosition('top');
    await clickControl('#settings-close');
    await browser.waitForFunction('document.querySelector("#settings-dialog")?.open === false');
  });
  await step('Cancel an uncommitted edit, then remove a saved action', async () => {
    await openManager();
    await clickControl('[data-custom-action-add="undo"]');
    await clickControl('#custom-actions-cancel');
    await session.waitForFunction('document.querySelector("#custom-actions-dialog")?.open === false');
    assert.deepEqual(await currentActions(), ['pencilTool', 'brushTool']);
    assert.equal(await session.evaluate('document.activeElement?.id'), 'custom-actions-manage');

    await openManager();
    await clickControl('[data-custom-action-control="remove"][data-custom-action-id="pencilTool"]');
    await saveManager();
    assert.deepEqual(await currentActions(), ['brushTool']);
  });
  await step('Use keyboard and touch controls in a narrow RTL layout with scrollable overflow', async () => {
    await session.setViewport({ width: 390, height: 844, mobile: true, deviceScaleFactor: 1 });
    await session.waitForFunction(
      'window.innerWidth === 390 && window.matchMedia("(max-width: 768px)").matches',
    );
    assert.equal(await session.evaluate('document.documentElement.dir'), 'rtl');
    const cornerIndicators = await session.evaluate(`[
      '#btn-new',
      '#btn-resize-quick',
      '#btn-settings',
      '#custom-actions-manage',
    ].map((selector) => {
      const button = document.querySelector(selector);
      const indicator = button?.querySelector(':scope > .dialog-arrow-icon-corner');
      if (!button || !indicator) return false;
      const buttonRect = button.getBoundingClientRect();
      const indicatorRect = indicator.getBoundingClientRect();
      return getComputedStyle(indicator).position === 'absolute'
        && indicatorRect.top <= buttonRect.top + 2
        && indicatorRect.right <= buttonRect.left + 10;
    })`);
    assert.ok(
      cornerIndicators.every(Boolean),
      'RTL dialog cues stay at the top inline-end without taking button layout space',
    );
    const panControl = await session.evaluate(`(() => {
      const button = document.querySelector('#tool-pan');
      const rect = button.getBoundingClientRect();
      return {
        display: getComputedStyle(button).display,
        iconVisible: rect.width > 0 && rect.height > 0 && Boolean(button.querySelector('svg.icon')),
        accessibleName: button.getAttribute('aria-label'),
        textContent: button.textContent.trim(),
      };
    })()`);
    assert.notEqual(panControl.display, 'none');
    assert.equal(panControl.iconVisible, true);
    assert.equal(panControl.accessibleName, 'Hand / Pan');
    assert.equal(panControl.textContent, '');
    assert.equal(await session.evaluate(
      'getComputedStyle(document.querySelector("#canvas-viewport")).paddingInlineStart',
    ), '0px');
    await closeSidebarIfOpen(true);
    await openManager(true);
    const initialFocusAction = await session.evaluate('document.activeElement?.dataset.customActionAdd || null');
    assert.equal(initialFocusAction, 'newFile');
    await session.send('Input.dispatchKeyEvent', {
      type: 'keyDown',
      key: ' ',
      code: 'Space',
      text: ' ',
      windowsVirtualKeyCode: 32,
    });
    await session.send('Input.dispatchKeyEvent', {
      type: 'keyUp',
      key: ' ',
      code: 'Space',
      windowsVirtualKeyCode: 32,
    });
    await session.waitForFunction(
      'document.querySelector(\'[data-custom-action-item="newFile"]\') !== null',
    );
    for (const actionId of ['undo', 'redo', 'pencilTool', 'selectTool', 'panTool', 'zoomTool', 'eraserTool']) {
      await clickControl(`[data-custom-action-add="${actionId}"]`);
    }
    const beforeMove = await session.evaluate(`Array.from(
      document.querySelectorAll('#custom-actions-selected [data-custom-action-item]'),
      (item) => item.dataset.customActionItem,
    )`);
    const panIndex = beforeMove.indexOf('panTool');
    assert.ok(panIndex > 0);
    await touchTap('[data-custom-action-control="up"][data-custom-action-id="panTool"]');
    await clickControl('[data-custom-action-control="up"][data-custom-action-id="selectTool"]');
    assert.deepEqual(await session.evaluate(`({
      actionId: document.activeElement?.dataset.customActionId,
      control: document.activeElement?.dataset.customActionControl,
    })`), { actionId: 'selectTool', control: 'down' });
    await touchTap('#custom-actions-save');
    await session.waitForFunction('document.querySelector("#custom-actions-dialog")?.open === false');
    const afterMove = await currentActions();
    persistedMobileActions = afterMove;
    assert.deepEqual(afterMove, [
      'brushTool', 'newFile', 'undo', 'redo', 'pencilTool', 'selectTool', 'panTool', 'zoomTool', 'eraserTool',
    ]);
    assert.equal(await session.evaluate('document.documentElement.dir'), 'rtl');
    const layout = await session.evaluate(`(() => {
      const ribbon = document.querySelector('.ribbon');
      const group = document.querySelector('.ribbon-group-custom-actions');
      const toolbar = document.querySelector('#custom-actions-toolbar');
      group.scrollIntoView({ block: 'nearest', inline: 'nearest' });
      const rect = toolbar.getBoundingClientRect();
      const groupRect = group.getBoundingClientRect();
      const ribbonRect = ribbon.getBoundingClientRect();
      return {
        viewportWidth: window.innerWidth,
        documentWidth: document.documentElement.scrollWidth,
        ribbonRect: { left: ribbonRect.left, right: ribbonRect.right },
        ribbonScroll: { left: ribbon.scrollLeft, width: ribbon.scrollWidth, clientWidth: ribbon.clientWidth },
        groupRect: { left: groupRect.left, right: groupRect.right, width: groupRect.width },
        toolbarWidth: toolbar.clientWidth,
        toolbarContentWidth: toolbar.scrollWidth,
        toolbarLeft: rect.left,
        toolbarRight: rect.right,
      };
    })()`);
    assert.ok(layout.toolbarContentWidth > layout.toolbarWidth);
    assert.ok(layout.documentWidth <= layout.viewportWidth);
    assert.ok(
      layout.toolbarLeft >= 0 && layout.toolbarRight <= layout.viewportWidth,
      `Custom Actions toolbar escaped the viewport: ${JSON.stringify(layout)}`,
    );
    assert.ok(await session.evaluate('Boolean(document.querySelector(".ribbon") && !document.querySelector(".ribbon").hidden)'));
    await session.setViewport({ width: 320, height: 844, mobile: true, deviceScaleFactor: 1 });
    await session.waitForFunction(
      'window.innerWidth === 320 && window.matchMedia("(max-width: 768px)").matches',
    );
    assert.equal(await session.evaluate(
      'getComputedStyle(document.querySelector("#canvas-viewport")).paddingInlineStart',
    ), '0px');
    await touchTap('#tool-pan');
    await session.waitForFunction(
      'document.querySelector("#canvas-viewport")?.classList.contains("pan-mode") === true',
    );
    const beforePan = await session.evaluate(`(() => ({
      left: document.querySelector("#canvas-viewport").scrollLeft,
      top: document.querySelector("#canvas-viewport").scrollTop,
    }))()`);
    await touchDrag('#overlay-canvas', { x: -40, y: 20 }, { x: 40, y: 20 });
    const afterPan = await session.evaluate(`(() => ({
      left: document.querySelector("#canvas-viewport").scrollLeft,
      top: document.querySelector("#canvas-viewport").scrollTop,
    }))()`);
    assert.notDeepEqual(afterPan, beforePan);
  });
  await step('Reload the mobile configuration and confirm local order and clean diagnostics', async () => {
    await reloadPaint();
    assert.deepEqual(await currentActions(), persistedMobileActions);
    assert.equal(await session.evaluate('document.documentElement.dir'), 'rtl');
    assert.equal(await paint.sampleHash(), baselineHash);
    session.assertNoBrowserErrors();
  });
});
