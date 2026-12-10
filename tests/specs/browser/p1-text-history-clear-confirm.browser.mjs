import assert from 'node:assert/strict';
import { browser, browserTest, clickVisible, paint } from './p1-browser-context.mjs';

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

browserTest({
  id: 'p1-text-history-clear-confirm',
  name: 'Clearing recent text history requires an app confirmation',
  category: 'e2e-feature',
  device: 'Desktop',
  viewport: { width: 1280, height: 800, deviceScaleFactor: 1 },
}, async ({ browser: session, step }) => {
  await step('Save text and open a new editor with a recent entry', async () => {
    await paint.open({ width: 1280, height: 800, deviceScaleFactor: 1 });
    await paint.selectTool('text');
    const canvas = await paint.canvasGeometry();
    await session.mouseClick({
      x: canvas.left + canvas.width * 0.25,
      y: canvas.top + canvas.height * 0.25,
    });
    await session.waitForFunction('document.querySelector("#text-editor-input")');
    await session.send('Input.insertText', { text: 'Recent phrase for confirmation' });
    await clickCurrentCenter(session, '.text-editor-ok');
    await session.waitForFunction('document.querySelector("#text-editor-input") === null');

    await session.mouseClick({
      x: canvas.left + canvas.width * 0.35,
      y: canvas.top + canvas.height * 0.35,
    });
    await session.waitForFunction('document.querySelector("#text-history-select-native")?.options.length === 1');
    assert.deepEqual(await session.evaluate(`(() => ({
      legacyLabelAbsent: document.querySelector('.text-editor-toolbar-label') === null,
      triggerLabel: document.querySelector('[data-tag="text-history-select-trigger"]')?.textContent.trim(),
      searchPresent: Boolean(document.querySelector('.text-history-search')),
      clearPresent: Boolean(document.querySelector('.text-history-clear')),
      popupOwnsControls: document.querySelector('#text-history-select-options')
        ?.contains(document.querySelector('.text-history-management-row')) === true,
      popupOwnsListbox: document.querySelector('#text-history-select-options')
        ?.contains(document.querySelector('#text-history-select-listbox')) === true,
      popupDataTag: document.querySelector('[data-tag="text-history-select-options"]')?.id,
      toolbarLimit: document.querySelector('#text-history-limit-toolbar')?.value ?? null,
      settingsLimit: document.querySelector('#setting-text-history-limit')?.value,
    }))()`), {
      legacyLabelAbsent: true,
      triggerLabel: 'Recent text',
      searchPresent: true,
      clearPresent: true,
      popupOwnsControls: true,
      popupOwnsListbox: true,
      popupDataTag: 'text-history-select-options',
      toolbarLimit: null,
      settingsLimit: '20',
    });
    await clickCurrentCenter(session, '[data-tag="text-history-select-trigger"]');
    await session.waitForFunction(
      'document.querySelector("#text-history-select-options")?.hidden === false',
    );
    await clickVisible('[data-tag="text-history-settings-button"]');
    await session.waitForFunction('document.querySelector("#settings-dialog")?.open === true');
    const textSettings = await session.evaluate(`(() => {
      const select = document.querySelector('#setting-text-history-limit');
      const choice = document.querySelector('#setting-text-history-limit-choice');
      const buttons = Array.from(choice.querySelectorAll('button[data-choice]'));
      const trigger = document.querySelector('[data-tag="text-history-select-trigger"]');
      return {
        options: Array.from(select.options, (option) => option.value),
        selected: select.value,
        equalWidthButtons: Math.max(...buttons.map((button) => button.getBoundingClientRect().width))
          - Math.min(...buttons.map((button) => button.getBoundingClientRect().width)) <= 1,
        triggerWidthIsNatural: trigger.getBoundingClientRect().width
          < trigger.parentElement.getBoundingClientRect().width,
        toolsTabTransform: getComputedStyle(document.querySelector('[data-settings-tab="tools"]')).textTransform,
        helpGroups: ['text-enter-saves', 'text-layer-visible', 'text-auto-scroll'].every((id) => {
          const input = document.getElementById(id);
          const group = input?.closest('.settings-checkbox-help-group');
          const descriptionId = input?.getAttribute('aria-describedby');
          return Boolean(group && descriptionId
            && group.querySelector('[id="' + descriptionId + '"]'));
        }),
      };
    })()`);
    assert.deepEqual(textSettings, {
      options: ['5', '10', '20', '50', '75', '100'],
      selected: '20',
      equalWidthButtons: true,
      triggerWidthIsNatural: true,
      toolsTabTransform: 'uppercase',
      helpGroups: true,
    });
    await clickVisible('#settings-dialog .settings-close');
    await session.waitForFunction('document.querySelector("#settings-dialog")?.open === false');
    await session.evaluate(`(() => {
      const input = document.querySelector('.text-history-search');
      input.value = 'confirmation';
      input.dispatchEvent(new Event('input', { bubbles: true }));
    })()`);
    await session.waitForFunction(`(() => {
      const option = document.querySelector('.persistent-dropdown-options .persistent-dropdown-option');
      return document.querySelector('#text-history-select-native')?.options.length === 1
        && option?.classList.contains('dialog-search-match') === true;
    })()`);
    await session.evaluate(`(() => {
      const input = document.querySelector('.text-history-search');
      input.value = 'no matching phrase';
      input.dispatchEvent(new Event('input', { bubbles: true }));
    })()`);
    await session.waitForFunction(
      'document.querySelector("#text-history-select-native")?.options.length === 0',
    );
    await session.evaluate(`(() => {
      const input = document.querySelector('.text-history-search');
      input.value = '';
      input.dispatchEvent(new Event('input', { bubbles: true }));
    })()`);
    await session.waitForFunction(
      'document.querySelector("#text-history-select-native")?.options.length === 1',
    );
    const indicator = await session.evaluate(`(() => {
      const button = document.querySelector('.text-history-clear');
      return {
        hasCornerIndicator: Boolean(button?.querySelector('.dialog-arrow-icon-corner')),
        markup: button?.outerHTML,
      };
    })()`);
    assert.equal(
      indicator.hasCornerIndicator,
      true,
      `the destructive clear control has the shared corner dialog indicator: ${indicator.markup}`,
    );
  });

  await step('Cancel confirmation and retain the saved phrase', async () => {
    if (await session.evaluate('document.querySelector("#text-history-select-options")?.hidden')) {
      await clickCurrentCenter(session, '#text-history-select-trigger');
    }
    await clickVisible('.text-history-clear');
    await session.waitForFunction('document.querySelector("#app-dialog")?.open === true');
    assert.match(
      await session.evaluate('document.querySelector("#app-dialog-message")?.textContent || ""'),
      /clear all recent text history/i,
    );
    await clickCurrentCenter(session, '#app-dialog-cancel');
    await session.waitForFunction('document.querySelector("#app-dialog")?.open === false');
    await session.waitForFunction(
      'document.activeElement === document.querySelector("#text-editor-input")',
    );
    assert.deepEqual(await session.evaluate(`(() => ({
      editorPresent: Boolean(document.querySelector('#text-editor-input')),
      historyEntries: document.querySelector('#text-history-select-native')?.options.length,
      editorFocused: document.activeElement === document.querySelector('#text-editor-input'),
    }))()`), {
      editorPresent: true,
      historyEntries: 1,
      editorFocused: true,
    });
  });

  await step('Confirm clearing and remove the saved phrase', async () => {
    if (await session.evaluate('document.querySelector("#text-history-select-options")?.hidden')) {
      await clickCurrentCenter(session, '#text-history-select-trigger');
    }
    await clickVisible('.text-history-clear');
    await session.waitForFunction('document.querySelector("#app-dialog")?.open === true');
    await clickCurrentCenter(session, '#app-dialog-confirm');
    await session.waitForFunction('document.querySelector("#app-dialog")?.open === false');
    await session.waitForFunction('document.querySelector("#text-history-select-native")?.options.length === 0');
    assert.equal(
      await session.evaluate('document.querySelector("#text-history-select-trigger")?.disabled'),
      false,
      'Recent text remains actionable when the history is empty',
    );
    assert.equal(
      await session.evaluate('document.querySelector(".text-history-empty-message")?.hidden'),
      false,
    );
    assert.equal(
      await session.evaluate('document.querySelector(".text-history-clear")?.disabled'),
      true,
      'Clear is disabled when there is no recent text to remove',
    );
  });
});
