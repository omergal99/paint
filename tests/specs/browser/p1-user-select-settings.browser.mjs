import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { browser, browserTest, clickVisible, paint } from './p1-browser-context.mjs';

browserTest({
  id: 'p1-user-select-settings',
  name: 'Repeatedly double-clicking selected History heading keeps Settings responsive',
  category: 'e2e-feature',
  device: 'Desktop',
  viewport: { width: 1280, height: 800, deviceScaleFactor: 1 },
}, async ({ browser: session, step }) => {
  await step('Double-click History, exit selection, and double-click it again', async () => {
    const debugEnabled = process.env.P1_USER_SELECT_DEBUG === '1';
    const selectionStyle = process.env.P1_USER_SELECT_STYLE === 'none' ? 'none' : 'all';
    const query = new URLSearchParams({
      ...(debugEnabled ? { debugFreeze: '1', debugInternal: '1' } : {}),
      selectionStyle,
    });
    const profileSuffix = `${debugEnabled ? 'debug' : 'baseline'}-${selectionStyle}`;
    const profilePath = path.resolve('output/p1.1/profiles', `history-${profileSuffix}.cpuprofile`);
    await fs.mkdir(path.dirname(profilePath), { recursive: true });
    await session.send('Profiler.enable');
    await session.send('Profiler.start');
    try {
      await paint.open({ width: 1280, height: 800, deviceScaleFactor: 1, query: `?${query}` });
      await clickVisible('#btn-settings');
      await session.waitForFunction('document.querySelector("#settings-dialog")?.open === true');
      await clickVisible('[data-settings-tab="history"]');
      await session.waitForFunction('document.querySelector("[data-settings-tab=history]")?.classList.contains("active") === true');

      const target = await session.evaluate(`(() => {
      const tagged = document.querySelector('[data-tag="dom-h3-settings-panel"]');
      const reported = tagged && !tagged.closest('[hidden]') ? tagged : null;
      const heading = reported || [...document.querySelectorAll('#settings-dialog .settings-body:not([hidden]) > h3')]
        .find((candidate) => candidate.textContent.trim().toLowerCase() === 'history');
      if (!heading) return null;
      const selectionStyle = new URLSearchParams(location.search).get('selectionStyle') === 'none' ? 'none' : 'all';
      heading.style.setProperty('user-select', selectionStyle, 'important');
      heading.style.setProperty('-webkit-user-select', selectionStyle, 'important');
      return {
        selector: reported ? '[data-tag="dom-h3-settings-panel"]' : 'active Settings panel heading',
        text: heading.textContent.trim(),
        selectionStyle,
        bounds: (() => {
          const rect = heading.getBoundingClientRect();
          return {
            left: rect.left,
            right: rect.right,
            top: rect.top,
            bottom: rect.bottom,
          };
        })(),
      };
      })()`);
      assert.ok(target, 'a visible Settings heading exists');
      assert.equal(target.text.toLowerCase(), 'history', 'the History heading is the target');
      const point = {
        x: (target.bounds.left + target.bounds.right) / 2,
        y: (target.bounds.top + target.bounds.bottom) / 2,
      };
      await session.mouseDoubleClick(point);
      if (target.selectionStyle === 'all') {
        await session.waitForFunction('window.getSelection()?.toString().toLowerCase() === "history"');
        assert.equal(
          (await session.evaluate('window.getSelection()?.toString()')).toLowerCase(),
          'history',
          'the first native double-click selects History',
        );
      } else {
        await session.waitForFunction('document.querySelector("#settings-dialog")?.open === true');
        assert.equal(await session.evaluate('window.getSelection()?.toString()'), '', 'user-select none prevents text selection');
      }
      await clickVisible('#settings-tab-tools');
      await session.waitForFunction('document.querySelector("#settings-tab-tools")?.getAttribute("aria-selected") === "true"');
      await session.waitForFunction('window.getSelection()?.toString() === ""');
      await clickVisible('#settings-tab-history');
      await session.waitForFunction('document.querySelector("#settings-tab-history")?.getAttribute("aria-selected") === "true"');
      const currentBounds = await session.evaluate(`(() => {
        const panel = document.querySelector('#settings-panel-history:not([hidden])');
        const tagged = panel?.querySelector('[data-tag="dom-h3-settings-panel"]');
        const heading = tagged || [...(panel?.querySelectorAll(':scope > h3') || [])]
            .find((candidate) => candidate.textContent.trim().toLowerCase() === 'history');
        if (!heading) return null;
        const rect = heading.getBoundingClientRect();
        return { x: (rect.left + rect.right) / 2, y: (rect.top + rect.bottom) / 2 };
      })()`);
      assert.ok(currentBounds, 'the History heading remains visible after leaving and returning');
      await session.mouseDoubleClick(currentBounds);
      if (target.selectionStyle === 'all') {
        await session.waitForFunction('window.getSelection()?.toString().toLowerCase() === "history"');
      } else {
        await session.waitForFunction('document.querySelector("#settings-dialog")?.open === true');
        assert.equal(await session.evaluate('window.getSelection()?.toString()'), '', 'repeated double-click remains responsive with user-select none');
      }
    } finally {
      const { profile } = await session.send('Profiler.stop');
      await session.send('Profiler.disable');
      await fs.writeFile(profilePath, JSON.stringify(profile));
    }
    if (debugEnabled) {
      const entries = await session.evaluate('window.paintDiagnostics?.getEntries() || []');
      await fs.writeFile(
        profilePath.replace(/\.cpuprofile$/, '.diagnostics.json'),
        JSON.stringify({ capturedAt: new Date().toISOString(), entries }, null, 2),
      );
    }
  });

  await step('Switch Settings tabs and close the dialog after selection', async () => {
    await clickVisible('#settings-tab-tools');
    await session.waitForFunction(
      'document.querySelector("#settings-tab-tools")?.getAttribute("aria-selected") === "true"',
    );
    assert.equal(
      await session.evaluate('document.querySelector("#settings-dialog")?.open'),
      true,
    );
    await clickVisible('#settings-dialog .settings-close');
    await session.waitForFunction('document.querySelector("#settings-dialog")?.open === false');

    await paint.selectTool('text');
    await paint.assertActiveTool('text');
    const responsive = await session.evaluate(`(() => ({
      canvasReady: document.querySelector('#paint-canvas')?.width > 0,
      settingsClosed: document.querySelector('#settings-dialog')?.open === false,
    }))()`);
    assert.deepEqual(responsive, {
      canvasReady: true,
      settingsClosed: true,
    });
  });
});
