import assert from 'node:assert/strict';
import { browser, browserTest, clickVisible, paint } from './p1-browser-context.mjs';

const readSettings = () => browser.evaluate(
  'JSON.parse(localStorage.getItem("omerpaint:settings"))',
);
browserTest({
  id: 'p1-theme-canvas-defaults',
  name: 'Theme defaults change only an uncustomized solid canvas color',
  category: 'e2e-feature',
  device: 'Desktop',
  viewport: { width: 1280, height: 800, deviceScaleFactor: 1 },
}, async ({ browser: session, step }) => {
  let pixelHash;
  await step('Switch the untouched canvas default through dark and light themes', async () => {
    await paint.open({ width: 1280, height: 800, deviceScaleFactor: 1 });
    pixelHash = await paint.sampleHash();
    await clickVisible('#btn-settings');
    assert.equal(await session.evaluate('document.querySelector("#settings-dialog")?.open'), true);
    await clickVisible('[data-settings-tab="general"]');
    await clickVisible('#setting-dark-mode');
    await session.waitForFunction(
      'JSON.parse(localStorage.getItem("omerpaint:settings"))?.solidBackgroundColor === "#1a1a1a"',
    );
    assert.equal((await readSettings()).solidBackgroundColorCustomized, false);
    await session.reload();
    await session.waitForApplication(
      'window.__paintLocalTestReady === true && document.querySelector("#paint-canvas")?.width > 0'
        + ' && document.querySelector("#ribbon")?.classList.contains("ribbon-loading") === false',
    );
    assert.equal((await readSettings()).solidBackgroundColor, '#1a1a1a');
    if (!await session.evaluate('document.querySelector("#settings-dialog")?.open')) {
      await clickVisible('#btn-settings');
    }
    assert.equal(await session.evaluate('document.querySelector("#settings-dialog")?.open'), true);
    await clickVisible('[data-settings-tab="general"]');
    await clickVisible('#setting-dark-mode');
    await session.waitForFunction(
      'JSON.parse(localStorage.getItem("omerpaint:settings"))?.solidBackgroundColor === "#ffffff"',
    );
    assert.equal((await readSettings()).solidBackgroundColorCustomized, false);
    assert.equal(await paint.sampleHash(), pixelHash);
    await session.reload();
    await session.waitForApplication(
      'window.__paintLocalTestReady === true && document.querySelector("#paint-canvas")?.width > 0'
        + ' && document.querySelector("#ribbon")?.classList.contains("ribbon-loading") === false',
    );
    assert.equal((await readSettings()).solidBackgroundColor, '#ffffff');
    assert.equal((await readSettings()).solidBackgroundColorCustomized, false);
  });
  await step('Preserve legacy explicit white through Light→Dark→Light and reload', async () => {
    await session.evaluate(`(() => {
      const settings = JSON.parse(localStorage.getItem('omerpaint:settings'));
      settings.darkMode = false;
      settings.canvasBackground = 'solid';
      settings.solidBackgroundColor = '#ffffff';
      delete settings.solidBackgroundColorCustomized;
      localStorage.setItem('omerpaint:settings', JSON.stringify(settings));
    })()`);
    await session.reload();
    await session.waitForApplication(
      'window.__paintLocalTestReady === true && document.querySelector("#paint-canvas")?.width > 0'
        + ' && document.querySelector("#ribbon")?.classList.contains("ribbon-loading") === false',
    );
    let settings = await readSettings();
    assert.equal(settings.solidBackgroundColor, '#ffffff');

    if (!await session.evaluate('document.querySelector("#settings-dialog")?.open')) {
      await clickVisible('#btn-settings');
    }
    await session.waitForFunction('document.querySelector("#settings-dialog")?.open === true');
    await clickVisible('[data-settings-tab="general"]');
    await clickVisible('#setting-dark-mode');
    settings = await readSettings();
    assert.equal(settings.darkMode, true);
    assert.equal(settings.solidBackgroundColor, '#ffffff');
    assert.equal(settings.solidBackgroundColorCustomized, true);
    await session.reload();
    await session.waitForApplication(
      'window.__paintLocalTestReady === true && document.querySelector("#paint-canvas")?.width > 0'
        + ' && document.querySelector("#ribbon")?.classList.contains("ribbon-loading") === false',
    );
    settings = await readSettings();
    assert.equal(settings.darkMode, true);
    assert.equal(settings.solidBackgroundColor, '#ffffff');

    if (!await session.evaluate('document.querySelector("#settings-dialog")?.open')) {
      await clickVisible('#btn-settings');
    }
    await session.waitForFunction('document.querySelector("#settings-dialog")?.open === true');
    await clickVisible('[data-settings-tab="general"]');
    await clickVisible('#setting-dark-mode');
    settings = await readSettings();
    assert.equal(settings.darkMode, false);
    assert.equal(settings.solidBackgroundColor, '#ffffff');
    await session.reload();
    await session.waitForApplication(
      'window.__paintLocalTestReady === true && document.querySelector("#paint-canvas")?.width > 0'
        + ' && document.querySelector("#ribbon")?.classList.contains("ribbon-loading") === false',
    );
    settings = await readSettings();
    assert.equal(settings.darkMode, false);
    assert.equal(settings.solidBackgroundColor, '#ffffff');
    assert.equal(settings.solidBackgroundColorCustomized, true);
  });
  await step('Preserve an explicitly selected color across theme changes', async () => {
    const blankHash = pixelHash;
    if (await session.evaluate('document.querySelector("#settings-dialog")?.open')) {
      await clickVisible('#settings-close');
    }
    await paint.selectBrush();
    await paint.drawStroke();
    await paint.waitForHashChange(blankHash);
    pixelHash = await paint.sampleHash();
    assert.notEqual(pixelHash, blankHash, 'the dirty-canvas fixture must contain visible pixels');
    await clickVisible('#btn-settings');
    assert.equal(await paint.sampleHash(), pixelHash, 'opening settings changed existing raster pixels');
    await clickVisible('[data-settings-tab="canvas"]');
    await session.evaluate(`(() => {
      const input = document.querySelector('#setting-solid-background-color');
      input.value = '#c0ffee';
      input.dispatchEvent(new Event('input', { bubbles: true }));
    })()`);
    await session.waitForFunction(
      'JSON.parse(localStorage.getItem("omerpaint:settings"))?.solidBackgroundColorCustomized === true',
    );
    assert.equal(await paint.sampleHash(), pixelHash, 'selecting a color changed existing raster pixels');
    await clickVisible('[data-settings-tab="general"]');
    await clickVisible('#setting-dark-mode');
    const settings = await readSettings();
    assert.equal(settings.darkMode, true);
    assert.equal(settings.solidBackgroundColor, '#c0ffee');
    assert.equal(settings.solidBackgroundColorCustomized, true);
    const afterThemeChange = await paint.sampleHash();
    assert.equal(afterThemeChange, pixelHash, `theme changed raster pixels: ${pixelHash} → ${afterThemeChange}`);
  });
});
