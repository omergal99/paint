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

  const resizeSidebar = async (targetWidth) => {
    const handle = await browser.waitForFunction(`(() => {
      const sidebar = document.querySelector('#right-sidebar');
      const resizer = document.querySelector('#sidebar-resizer');
      if (!sidebar || !resizer) return false;
      const sidebarRect = sidebar.getBoundingClientRect();
      const resizerRect = resizer.getBoundingClientRect();
      return {
        width: sidebarRect.width,
        direction: getComputedStyle(sidebar).direction,
        x: resizerRect.left + resizerRect.width / 2,
        y: resizerRect.top + resizerRect.height / 2,
      };
    })()`);
    const widthDelta = targetWidth - handle.width;
    await browser.mouseDrag({
      fromX: handle.x,
      fromY: handle.y,
      toX: handle.x + (handle.direction === 'rtl' ? widthDelta : -widthDelta),
      toY: handle.y,
    });
    await browser.waitForFunction(
      `Math.abs((document.querySelector('#right-sidebar')?.getBoundingClientRect().width || 0) - ${targetWidth}) < 2`,
    );
  };

  const hashCanvas = (selector) => browser.evaluate(`(() => {
    const canvas = document.querySelector(${JSON.stringify(selector)});
    if (!canvas) return null;
    const pixels = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data;
    let hash = 2166136261;
    for (const pixel of pixels) hash = Math.imul(hash ^ pixel, 16777619);
    return hash >>> 0;
  })()`);

  const previewInkHeight = () => browser.evaluate(`(() => {
    const canvas = document.querySelector('[data-tag="sidebar-mirror-brush-studio"] .brush-studio-preview');
    if (!canvas) return null;
    const pixels = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data;
    let maximumRun = 0;
    for (let x = 0; x < canvas.width; x += 1) {
      let run = 0;
      for (let y = 0; y < canvas.height; y += 1) {
        run = pixels[(y * canvas.width + x) * 4 + 3] > 0 ? run + 1 : 0;
        maximumRun = Math.max(maximumRun, run);
      }
    }
    return maximumRun;
  })()`);

  const previewInkBounds = () => browser.evaluate(`(() => {
    const canvas = document.querySelector('[data-tag="sidebar-mirror-brush-studio"] .brush-studio-preview');
    if (!canvas) return null;
    const pixels = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data;
    const bounds = { left: canvas.width, top: canvas.height, right: -1, bottom: -1 };
    for (let y = 0; y < canvas.height; y += 1) {
      for (let x = 0; x < canvas.width; x += 1) {
        if (pixels[(y * canvas.width + x) * 4 + 3] === 0) continue;
        bounds.left = Math.min(bounds.left, x);
        bounds.top = Math.min(bounds.top, y);
        bounds.right = Math.max(bounds.right, x);
        bounds.bottom = Math.max(bounds.bottom, y);
      }
    }
    return bounds.right < 0 ? null : bounds;
  })()`);

  const previewGeometry = () => browser.waitForFunction(`(() => {
    const host = document.querySelector('[data-tag="sidebar-mirror-brush-studio"]');
    const frame = host?.querySelector('.brush-studio-preview-frame');
    const preview = host?.querySelector('.brush-studio-preview');
    if (!frame || !preview) return false;
    const frameRect = frame.getBoundingClientRect();
    const previewRect = preview.getBoundingClientRect();
    const pixelRatio = window.devicePixelRatio || 1;
    const expectedWidth = Math.max(1, Math.round(frame.clientWidth * pixelRatio));
    const expectedHeight = Math.max(1, Math.round(previewRect.height * pixelRatio));
    if (preview.width !== expectedWidth || preview.height !== expectedHeight) return false;
    return {
      frame: {
        left: frameRect.left,
        top: frameRect.top,
        right: frameRect.right,
        bottom: frameRect.bottom,
        clientWidth: frame.clientWidth,
        clientHeight: frame.clientHeight,
      },
      preview: {
        left: previewRect.left,
        top: previewRect.top,
        right: previewRect.right,
        bottom: previewRect.bottom,
        width: previewRect.width,
        height: previewRect.height,
        pixelWidth: preview.width,
        pixelHeight: preview.height,
      },
    };
  })()`);

  return Object.freeze({
    browserTest,
    clickVisible,
    fullCanvasHash: () => hashCanvas('#paint-canvas'),
    openStudio,
    paint,
    previewInkBounds,
    previewInkHeight,
    previewHash: () => hashCanvas('[data-tag="sidebar-mirror-brush-studio"] canvas'),
    previewGeometry,
    resizeSidebar,
    setDirection: (direction) => browser.evaluate(
      `document.documentElement.dir = ${JSON.stringify(direction)}`,
    ),
    setBrushControl,
    setRandomSize: (enabled) => browser.evaluate(`(() => {
      const input = document.querySelector('[data-brush-random-size]');
      if (!input) return false;
      input.checked = ${JSON.stringify(enabled)};
      input.dispatchEvent(new Event('input', { bubbles: true }));
      return input.checked;
    })()`),
    setViewport: (options) => browser.setViewport(options),
  });
};
