import { after, test } from 'node:test';
import { createBrowserTest } from '../../core/browser/browser-test.mjs';
import { createBrowserSessionFromEnvironment } from '../../core/browser/browser-session.mjs';
import { createPaintAdapter } from '../../adapters/paint/application.mjs';
import { createTestConfig } from '../../config/test-config.mjs';

export const browser = await createBrowserSessionFromEnvironment();
const config = createTestConfig();
export const paint = await createPaintAdapter({
  browser,
  baseUrl: process.env.LOCAL_BROWSER_BASE_URL,
});
export const browserTest = createBrowserTest({
  test,
  browser,
  runDirectory: process.env.LOCAL_BROWSER_RUN_DIR,
  config,
});

after(() => browser.close());

export const clickVisible = async (selector) => {
  const point = await browser.waitForFunction(`(() => {
    const element = document.querySelector(${JSON.stringify(selector)});
    if (!element || element.hidden) return false;
    const style = getComputedStyle(element);
    if (style.display === 'none' || style.visibility === 'hidden') return false;
    const rect = element.getBoundingClientRect();
    return rect.width && rect.height
      ? { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 }
      : false;
  })()`);
  await browser.mouseClick(point);
};
