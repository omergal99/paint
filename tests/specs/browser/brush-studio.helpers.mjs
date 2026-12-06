import assert from 'node:assert/strict';
import { createBrowserTest } from '../../core/browser/browser-test.mjs';
import { createBrowserSessionFromEnvironment } from '../../core/browser/browser-session.mjs';
import { createPaintAdapter } from '../../adapters/paint/application.mjs';
import { createTestConfig } from '../../config/test-config.mjs';

export const createBrushStudioHarness = async ({ test, after }) => {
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

  const clickVisible = async (selector) => {
    const point = await browser.waitForFunction(`(() => {
      const element = document.querySelector(${JSON.stringify(selector)});
      if (!element || element.hidden) return false;
      const style = getComputedStyle(element);
      if (style.display === 'none' || style.visibility === 'hidden') return false;
      element.scrollIntoView({ block: 'center', inline: 'center' });
      const rect = element.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return false;
      return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
    })()`);
    await browser.mouseClick(point);
  };

  const openStudio = async () => {
    await paint.open({ width: 1280, height: 800, deviceScaleFactor: 1 });
    await paint.selectBrush();
    await clickVisible('#btn-brush-menu');
    await browser.waitForFunction(
      'document.querySelector("#btn-brush-menu")?.getAttribute("aria-expanded") === "true"',
    );
    await browser.waitForFunction(
      'getComputedStyle(document.querySelector("[data-brush-open-studio]"))?.display !== "none"',
    );
    await clickVisible('[data-brush-open-studio]');
    await browser.waitForFunction(
      'document.querySelector("[data-tag=\\"sidebar-mirror-tab-advanced\\"]")?.getAttribute("aria-selected") === "true"',
    );
    await browser.waitForFunction(
      'document.querySelector("[data-tag=\\"sidebar-mirror-brush-studio\\"] canvas") !== null',
    );
  };

  const setBrushControl = async (field, value) => {
    const actual = await browser.evaluate(`(() => {
      const input = document.querySelector(${JSON.stringify(`[data-brush-control="${field}"]`)});
      if (!input) return null;
      input.value = ${JSON.stringify(String(value))};
      input.dispatchEvent(new Event('input', { bubbles: true }));
      return input.value;
    })()`);
    assert.equal(actual, String(value), `Brush Studio accepted ${field}=${value}`);
  };

  const hashCanvas = (selector) => browser.evaluate(`(() => {
    const canvas = document.querySelector(${JSON.stringify(selector)});
    if (!canvas) return null;
    const pixels = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data;
    let hash = 2166136261;
    for (const pixel of pixels) hash = Math.imul(hash ^ pixel, 16777619);
    return hash >>> 0;
  })()`);

  return Object.freeze({
    browserTest,
    clickVisible,
    fullCanvasHash: () => hashCanvas('#paint-canvas'),
    openStudio,
    paint,
    previewHash: () => hashCanvas('[data-tag="sidebar-mirror-brush-studio"] canvas'),
    setBrushControl,
  });
};
