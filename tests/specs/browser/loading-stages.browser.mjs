import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { createBrowserTest } from '../../core/browser/browser-test.mjs';
import { createBrowserSessionFromEnvironment } from '../../core/browser/browser-session.mjs';
import { createPaintAdapter } from '../../adapters/paint/application.mjs';
import { createTestConfig } from '../../config/test-config.mjs';

const browser = await createBrowserSessionFromEnvironment();
const config = createTestConfig();
const baseUrl = process.env.LOCAL_BROWSER_BASE_URL;
await createPaintAdapter({ browser, baseUrl });
const browserTest = createBrowserTest({
  test,
  browser,
  runDirectory: process.env.LOCAL_BROWSER_RUN_DIR,
  config,
});

after(() => browser.close());

browserTest({
  id: 'startup-loading-stages',
  name: 'Debug loading stages isolate the header, canvas, and background work',
  category: 'e2e-platform',
  device: 'Desktop',
  viewport: { width: 1280, height: 800, deviceScaleFactor: 1 },
}, async ({ browser: session, step }) => {
  const origin = new URL(baseUrl).origin;
  await session.clearOrigin(origin);
  await session.setViewport({ width: 1280, height: 800, deviceScaleFactor: 1 });

  const inspectStage = async (stage) => {
    const url = new URL(baseUrl);
    url.searchParams.set('debugLoading', stage);
    url.searchParams.set('loadingMs', stage === '3' ? '30000' : '100000');
    await session.navigate(url.href);
    await session.waitForApplication(
      'window.__paintLocalTestReady === true'
        + ' && performance.getEntriesByName("boot:interactive", "mark").length === 1',
    );
    return session.evaluate(`(() => ({
      ribbonLoading: document.querySelector('#ribbon').classList.contains('ribbon-loading'),
      canvasLoading: document.querySelector('.canvas-loading-mask').hidden === false,
      rotateHidden: document.querySelector('#selection-rotate').hidden
        && getComputedStyle(document.querySelector('#selection-rotate')).display === 'none',
      headerReady: performance.getEntriesByName('boot:header-ready', 'mark').length === 1,
      backgroundStarted: performance.getEntriesByName('boot:background-start', 'mark').length === 1,
      backgroundWorkStarted: performance.getEntriesByName('boot:background-work-start', 'mark').length === 1,
      backgroundReady: performance.getEntriesByName('boot:background-ready', 'mark').length === 1,
    }))()`);
  };

  await step('Stage 1 holds only the header mask', async () => {
    const state = await inspectStage('1');
    assert.equal(state.ribbonLoading, true);
    assert.equal(state.canvasLoading, false);
    assert.equal(state.rotateHidden, true);
    assert.equal(state.headerReady, true);
  });

  await step('Stage 2 holds only the canvas mask', async () => {
    const state = await inspectStage('2');
    assert.equal(state.ribbonLoading, false);
    assert.equal(state.canvasLoading, true);
    assert.equal(state.rotateHidden, true);
    assert.equal(state.headerReady, true);
  });

  await step('Stage 3 delays background work without blocking the editor', async () => {
    const state = await inspectStage('3');
    assert.equal(state.ribbonLoading, false);
    assert.equal(state.canvasLoading, false);
    assert.equal(state.headerReady, true);
    assert.equal(state.backgroundStarted, true);
    assert.equal(state.backgroundWorkStarted, false);
    assert.equal(state.backgroundReady, false);
  });

  await step('All stages hold both masks and background work', async () => {
    const state = await inspectStage('all');
    assert.equal(state.ribbonLoading, true);
    assert.equal(state.canvasLoading, true);
    assert.equal(state.headerReady, true);
    assert.equal(state.backgroundStarted, true);
    assert.equal(state.backgroundWorkStarted, false);
    assert.equal(state.backgroundReady, false);
  });

  await step('Opt-in image restore is named while the header is already ready', async () => {
    await session.evaluate(`localStorage.setItem('omerpaint:settings', JSON.stringify({ restoreLastImage: true }));`);
    const url = new URL(baseUrl);
    url.searchParams.set('debugLoading', '2');
    url.searchParams.set('loadingMs', '30000');
    await session.navigate(url.href);
    await session.waitForApplication(
      'window.__paintLocalTestReady === true'
        + ' && performance.getEntriesByName("boot:interactive", "mark").length === 1',
    );
    const state = await session.evaluate(`(() => {
      const label = document.querySelector('.canvas-loading-label');
      const detail = document.querySelector('[data-tag="canvas-loading-detail"]');
      return {
        ribbonLoading: document.querySelector('#ribbon').classList.contains('ribbon-loading'),
        canvasLoading: document.querySelector('.canvas-loading-mask').hidden === false,
        labelKey: label.dataset.i18n,
        labelText: label.textContent,
        detailPresent: Boolean(detail),
        headerReady: performance.getEntriesByName('boot:header-ready', 'mark').length === 1,
      };
    })()`);
    assert.equal(state.ribbonLoading, false);
    assert.equal(state.canvasLoading, true);
    assert.equal(state.labelKey, 'ui.loadingPaintArea');
    assert.match(state.labelText, /Loading paint area/i);
    assert.equal(state.detailPresent, false);
    assert.equal(state.headerReady, true);
  });
});
