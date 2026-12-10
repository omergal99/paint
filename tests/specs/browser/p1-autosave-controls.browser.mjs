import assert from 'node:assert/strict';
import { browser, browserTest, clickVisible, paint } from './p1-browser-context.mjs';

browserTest({
  id: 'p1-autosave-controls',
  name: 'History and Session autosave values are editable, quick-selectable, and persistent',
  category: 'e2e-feature',
  device: 'Desktop',
  viewport: { width: 1280, height: 800, deviceScaleFactor: 1 },
}, async ({ step }) => {
  const openHistorySettings = async () => {
    await clickVisible('#btn-settings');
    await browser.waitForFunction(
      'document.querySelector("#settings-dialog")?.open === true',
    );
    await clickVisible('[data-settings-tab="history"]');
    await browser.waitForFunction(
      'document.querySelector(\'[data-settings-panel="history"]\')?.hidden === false',
    );
  };
  const setNumber = async (id, value) => browser.evaluate(`(() => {
    const input = document.getElementById(${JSON.stringify(id)});
    if (!input) return null;
    input.value = ${JSON.stringify(String(value))};
    input.dispatchEvent(new Event('input', { bubbles: true }));
    input.dispatchEvent(new Event('change', { bubbles: true }));
    return input.value;
  })()`);

  await step('Set History quick actions and a custom interval', async () => {
    await paint.open({ width: 1280, height: 800, deviceScaleFactor: 1 });
    await openHistorySettings();
    assert.equal(await browser.evaluate(
      'document.getElementById("setting-history-auto-save-actions").value',
    ), '10');
    await clickVisible('#setting-history-auto-save-mode-choice button[data-choice="actions10"]');
    await clickVisible('[data-history-autosave-actions-preset="20"]');
    assert.deepEqual(await browser.evaluate(`(() => ({
      value: document.getElementById('setting-history-auto-save-actions').value,
      label: document.querySelector('#setting-history-auto-save-mode option[value="actions10"]').textContent,
      selected: document.querySelector('[data-history-autosave-actions-preset="20"]').getAttribute('aria-pressed'),
    }))()`), {
      value: '20',
      label: 'Every 20 actions',
      selected: 'true',
    });
    await clickVisible('#setting-history-auto-save-mode-choice button[data-choice="interval"]');
    assert.equal(await setNumber('setting-history-auto-save-interval', 37), '37');
  });

  await step('Set Session controls independently, then verify both survive reload', async () => {
    await browser.evaluate(
      'document.getElementById("setting-session-auto-save-mode-choice").scrollIntoView({ block: "center" })',
    );
    const sessionControls = await browser.evaluate(`(() => {
      const dialog = document.querySelector('#settings-dialog');
      const panel = document.querySelector('[data-settings-panel="history"]');
      const buttons = [...document.querySelectorAll('[data-session-autosave-actions-preset]')];
      return {
        dialogOpen: dialog?.open,
        panelHidden: panel?.hidden,
        buttonCount: buttons.length,
        buttonBounds: buttons.map((button) => {
          const rect = button.getBoundingClientRect();
          return { width: rect.width, height: rect.height, display: getComputedStyle(button).display };
        }),
      };
    })()`);
    assert.equal(sessionControls.buttonCount, 4, JSON.stringify(sessionControls));
    assert.equal(sessionControls.dialogOpen, true, JSON.stringify(sessionControls));
    await clickVisible('#setting-session-auto-save-mode-choice button[data-choice="actions10"]');
    const activePreset = await browser.evaluate(`(() => {
      const button = document.querySelector('[data-session-autosave-actions-preset="50"]');
      const rect = button?.getBoundingClientRect();
      return {
        exists: Boolean(button),
        hidden: button?.hidden,
        disabled: button?.disabled,
        width: rect?.width,
        height: rect?.height,
        display: button ? getComputedStyle(button).display : null,
        dialogOpen: document.querySelector('#settings-dialog')?.open,
      };
    })()`);
    assert.ok(activePreset.exists && activePreset.width > 0 && activePreset.height > 0, JSON.stringify(activePreset));
    await clickVisible('[data-session-autosave-actions-preset="50"]');
    assert.equal(await browser.evaluate(
      'document.getElementById("setting-session-auto-save-actions").value',
    ), '50');
    await clickVisible('#setting-session-auto-save-mode-choice button[data-choice="interval"]');
    assert.equal(await setNumber('setting-session-auto-save-interval', 42), '42');
    await browser.reload();
    await openHistorySettings();

    assert.deepEqual(await browser.evaluate(`(() => ({
      historyActions: document.getElementById('setting-history-auto-save-actions').value,
      historyInterval: document.getElementById('setting-history-auto-save-interval').value,
      historyActionLabel: document.querySelector('#setting-history-auto-save-mode option[value="actions10"]').textContent,
      sessionActions: document.getElementById('setting-session-auto-save-actions').value,
      sessionInterval: document.getElementById('setting-session-auto-save-interval').value,
      sessionActionLabel: document.querySelector('#setting-session-auto-save-mode option[value="actions10"]').textContent,
    }))()`), {
      historyActions: '20',
      historyInterval: '37',
      historyActionLabel: 'Every 20 actions',
      sessionActions: '50',
      sessionInterval: '42',
      sessionActionLabel: 'Every 50 actions',
    });
  });
});
