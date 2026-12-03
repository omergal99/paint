import assert from 'node:assert/strict';
import { browser, browserTest, paint } from './p1-browser-context.mjs';

const handleSelector = '[data-ribbon-drag-handle][data-ribbon-group-key="file"]';
const menuSelector = '#ribbon-drag-context-menu';
const settingsActionSelector = '[data-settings-context-action="ribbon-drag-settings"]';

const pressKey = async (session, key, code, windowsVirtualKeyCode) => {
  const event = {
    key,
    code,
    windowsVirtualKeyCode,
    nativeVirtualKeyCode: windowsVirtualKeyCode,
    ...(key === 'Enter' ? { text: '\r' } : {}),
    ...(key === ' ' ? { text: ' ' } : {}),
  };
  await session.send('Input.dispatchKeyEvent', { type: 'keyDown', ...event });
  await session.send('Input.dispatchKeyEvent', { type: 'keyUp', ...event });
};

const clickCurrentCenter = async (session, selector) => {
  let point = await session.evaluate(`(() => {
    const element = document.querySelector(${JSON.stringify(selector)});
    const rect = element?.getBoundingClientRect();
    return rect && { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
  })()`);
  for (let attempt = 0; point && attempt < 3; attempt += 1) {
    await session.send('Input.dispatchMouseEvent', { type: 'mouseMoved', ...point });
    const current = await session.evaluate(`(() => {
      const element = document.querySelector(${JSON.stringify(selector)});
      const rect = element?.getBoundingClientRect();
      if (!rect) return null;
      const center = { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
      return {
        ...center,
        hit: document.elementFromPoint(${point.x}, ${point.y})?.closest(${JSON.stringify(selector)}) === element,
      };
    })()`);
    if (current?.hit) {
      await session.send('Input.dispatchMouseEvent', {
        type: 'mousePressed',
        ...point,
        button: 'left',
        buttons: 1,
        clickCount: 1,
      });
      await session.send('Input.dispatchMouseEvent', {
        type: 'mouseReleased',
        ...point,
        button: 'left',
        buttons: 0,
        clickCount: 1,
      });
      return;
    }
    point = current && { x: current.x, y: current.y };
  }
  throw new Error(`Unable to click the current center of ${selector}`);
};

const assertMenuVisible = async (session, width) => {
  await session.waitForFunction(
    `document.querySelector(${JSON.stringify(menuSelector)})?.classList.contains('open') === true`,
  );
  const bounds = await session.evaluate(`(() => {
    const item = document.querySelector(${JSON.stringify(menuSelector)} + ' .action-menu-items');
    const rect = item?.getBoundingClientRect();
    return rect && {
      left: rect.left,
      right: rect.right,
      top: rect.top,
      bottom: rect.bottom,
      width: rect.width,
      height: rect.height,
      viewportHeight: innerHeight,
    };
  })()`);
  assert.ok(
    bounds?.width > 0 && bounds.height > 0,
    `settings menu item has rendered bounds: ${JSON.stringify(bounds)}`,
  );
  assert.ok(bounds.left >= 0 && bounds.right <= width, 'context menu stays horizontally visible');
  assert.ok(bounds.top >= 0 && bounds.bottom <= bounds.viewportHeight, 'context menu stays vertically visible');
};

const assertSettingsTarget = async (session) => {
  await session.waitForFunction('document.querySelector("#settings-dialog")?.open === true');
  await session.waitForFunction(`(() => {
    const control = document.querySelector('#setting-ribbon-drag-handle-visible');
    return document.querySelector('[data-settings-tab="ribbon"]')?.getAttribute('aria-selected') === 'true'
      && document.activeElement === control
      && control?.closest('.checkbox-row')?.classList.contains('settings-target-highlight');
  })()`);
};

browserTest({
  id: 'p1-ribbon-handle-management',
  name: 'Ribbon drag handles open accessible settings by keyboard and context menu',
  category: 'e2e-feature',
  device: 'Desktop and mobile emulation',
  viewport: { width: 1280, height: 800, deviceScaleFactor: 1 },
}, async ({ browser: session, step }) => {
  await step('Expose the handle menu through native Enter and Space activation', async () => {
    await paint.open({ width: 1280, height: 800, deviceScaleFactor: 1 });
    const handle = await session.evaluate(`(() => {
      const button = document.querySelector(${JSON.stringify(handleSelector)});
      button?.focus();
      return button && {
        role: button.getAttribute('role') || button.tagName.toLowerCase(),
        popup: button.getAttribute('aria-haspopup'),
        expanded: button.getAttribute('aria-expanded'),
        label: button.getAttribute('aria-label'),
      };
    })()`);
    assert.equal(handle.role, 'button');
    assert.equal(handle.popup, 'menu');
    assert.equal(handle.expanded, 'false');
    assert.match(handle.label, /press Enter to manage/i);

    await pressKey(session, 'Enter', 'Enter', 13);
    await assertMenuVisible(session, 1280);
    await session.waitForFunction(
      `document.querySelector(${JSON.stringify(handleSelector)})?.getAttribute('aria-expanded') === 'true'`,
    );
    await pressKey(session, 'Escape', 'Escape', 27);
    await session.waitForFunction(
      `document.querySelector(${JSON.stringify(handleSelector)})?.getAttribute('aria-expanded') === 'false'`,
    );
    await session.waitForFunction(
      `document.activeElement?.matches(${JSON.stringify(handleSelector)})`,
    );

    await pressKey(session, ' ', 'Space', 32);
    await assertMenuVisible(session, 1280);
    const menuFocus = await session.evaluate(`(() => {
      const item = document.querySelector(${JSON.stringify(settingsActionSelector)});
      item?.focus();
      return {
        focused: document.activeElement === item,
        visibility: item && getComputedStyle(item).visibility,
      };
    })()`);
    assert.ok(menuFocus.focused && menuFocus.visibility === 'visible', 'visible menu item can receive focus');
    await pressKey(session, 'Enter', 'Enter', 13);
    await assertSettingsTarget(session);
    const highlightStartedAt = await session.evaluate('performance.now()');
    await session.waitForFunction(
      `!document.querySelector('#setting-ribbon-drag-handle-visible')
        ?.closest('.checkbox-row')?.classList.contains('settings-target-highlight')`,
    );
    const highlightDuration = await session.evaluate(`performance.now() - ${highlightStartedAt}`);
    assert.ok(
      highlightDuration >= 800 && highlightDuration < 4000,
      `deep-link highlight clears after about one second (${Math.round(highlightDuration)}ms)`,
    );
    await session.waitForFunction(
      `document.querySelector(${JSON.stringify(handleSelector)})?.getAttribute('aria-expanded') === 'false'`,
    );
  });

  await step('Persist the chosen handle icon and deep-link from a narrow RTL ribbon', async () => {
    await session.evaluate(`(() => {
      const select = document.querySelector('#setting-ribbon-drag-handle-icon');
      select.value = 'grip';
      select.dispatchEvent(new Event('change', { bubbles: true }));
    })()`);
    const icon = await session.evaluate(`document.querySelector(${JSON.stringify(handleSelector)})?.querySelector('path')?.getAttribute('d')`);
    assert.match(icon, /M5 5h\.1/);
    await clickCurrentCenter(session, '#settings-dialog .settings-close');
    await session.waitForFunction('document.querySelector("#settings-dialog")?.open === false');
    await session.evaluate(`(() => {
      history.replaceState({}, '', location.pathname);
      window.__ribbonHandleReloadMarker = true;
    })()`);
    await session.send('Page.reload');
    await session.waitForFunction(
      'window.__ribbonHandleReloadMarker === undefined && window.__paintLocalTestReady === true',
    );
    await session.waitForFunction('document.querySelector("#settings-dialog")?.open === false');
    await session.waitForFunction(
      `document.querySelector(${JSON.stringify(handleSelector)})?.dataset.ribbonDragHandleIcon === 'grip'`,
    );

    for (const width of [320]) {
      await session.send('Emulation.setDeviceMetricsOverride', {
        width,
        height: 844,
        deviceScaleFactor: 1,
        mobile: false,
        screenWidth: width,
        screenHeight: 844,
      });
      await session.evaluate(`document.documentElement.dir = 'rtl'`);
      await session.evaluate('new Promise((resolve) => requestAnimationFrame(() => resolve()))');
      await session.evaluate(`(() => {
        const handle = document.querySelector(${JSON.stringify(handleSelector)});
        const rect = handle.getBoundingClientRect();
        handle.dispatchEvent(new MouseEvent('contextmenu', {
          bubbles: true,
          cancelable: true,
          clientX: rect.left,
          clientY: rect.bottom,
        }));
      })()`);
      await assertMenuVisible(session, width);
      await session.waitForFunction(
        `document.querySelector(${JSON.stringify(handleSelector)})?.getAttribute('aria-expanded') === 'true'`,
      );
      await session.waitForFunction(
        `document.activeElement?.matches(${JSON.stringify(settingsActionSelector)})`,
      );
      await pressKey(session, 'Enter', 'Enter', 13);
      await assertSettingsTarget(session);
      await session.waitForFunction(
        `document.querySelector(${JSON.stringify(handleSelector)})?.getAttribute('aria-expanded') === 'false'`,
      );
      await clickCurrentCenter(session, '#settings-dialog .settings-close');
      await session.waitForFunction('document.querySelector("#settings-dialog")?.open === false');
    }
  });

  await step('Open the same route by right-click and persist hiding the handles', async () => {
    const point = await session.evaluate(`(() => {
      const rect = document.querySelector(${JSON.stringify(handleSelector)}).getBoundingClientRect();
      return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
    })()`);
    await session.send('Input.dispatchMouseEvent', {
      type: 'mousePressed',
      ...point,
      button: 'right',
      buttons: 2,
    });
    await session.send('Input.dispatchMouseEvent', {
      type: 'mouseReleased',
      ...point,
      button: 'right',
      buttons: 0,
    });
    await assertMenuVisible(session, 390);
    await session.waitForFunction(
      `document.activeElement?.matches(${JSON.stringify(settingsActionSelector)})`,
    );
    await pressKey(session, 'Enter', 'Enter', 13);
    await assertSettingsTarget(session);
    await session.evaluate(`(() => {
      const checkbox = document.querySelector('#setting-ribbon-drag-handle-visible');
      checkbox.checked = false;
      checkbox.dispatchEvent(new Event('change', { bubbles: true }));
    })()`);
    await session.waitForFunction(
      `document.querySelectorAll('#ribbon [data-ribbon-drag-handle]').length === 0`,
    );
    await clickCurrentCenter(session, '#settings-dialog .settings-close');
    await session.waitForFunction('document.querySelector("#settings-dialog")?.open === false');
    await session.send('Page.reload');
    await session.waitForFunction(
      `document.querySelectorAll('#ribbon [data-ribbon-drag-handle]').length === 0`,
    );
  });
});
