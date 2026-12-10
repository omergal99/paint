import assert from 'node:assert/strict';
import { browserTest, clickVisible, paint } from './p1-browser-context.mjs';

browserTest({
  id: 'p1-interface-density',
  name: 'Interface density and spacing scale choices update and persist',
  category: 'e2e-settings',
  device: 'Desktop and mobile emulation',
  viewport: { width: 1280, height: 800, deviceScaleFactor: 1 },
}, async ({ browser: session, step }) => {
  await step('Choose density and spacing using the shared button controls', async () => {
    await paint.open({ width: 1280, height: 800, deviceScaleFactor: 1 });
    await clickVisible('#btn-settings');
    await session.waitForFunction('document.querySelector("#settings-dialog")?.open === true');
    await clickVisible('[data-settings-tab="general"]');

    assert.equal(
      await session.evaluate('document.querySelectorAll("#setting-interface-density-choice [data-choice]").length'),
      3,
    );
    assert.equal(
      await session.evaluate('document.querySelectorAll("#setting-interface-spacing-scale-choice [data-choice]").length'),
      5,
    );

    await clickVisible('#setting-interface-density-choice [data-choice="compact"]');
    await session.waitForFunction('document.documentElement.dataset.interfaceDensity === "compact"');
    assert.equal(
      await session.evaluate('getComputedStyle(document.documentElement).getPropertyValue("--ribbon-control-band").trim()'),
      '44px',
    );

    await clickVisible('#setting-interface-density-choice [data-choice="wide"]');
    await session.waitForFunction('document.documentElement.dataset.interfaceDensity === "wide"');
    assert.equal(
      await session.evaluate('getComputedStyle(document.documentElement).getPropertyValue("--ribbon-control-band").trim()'),
      '56px',
    );
    assert.equal(
      await session.evaluate('document.querySelector("#setting-interface-density-choice [data-choice=wide]")?.getAttribute("aria-pressed")'),
      'true',
    );

    await clickVisible('#setting-interface-spacing-scale-choice [data-choice="0.5"]');
    await session.waitForFunction(
      'document.documentElement.style.getPropertyValue("--spacing-unit") === "4px"',
    );
    await clickVisible('#settings-close');
    await session.reload();
    await session.waitForApplication(
      'window.__paintLocalTestReady === true && document.querySelector("#paint-canvas")?.width > 0'
        + ' && document.querySelector("#ribbon")?.classList.contains("ribbon-loading") === false',
    );

    const restored = await session.evaluate(`({
      density: document.documentElement.dataset.interfaceDensity,
      ribbonControlBand: getComputedStyle(document.documentElement).getPropertyValue('--ribbon-control-band').trim(),
      spacingUnit: getComputedStyle(document.documentElement).getPropertyValue('--spacing-unit').trim(),
    })`);
    assert.deepEqual(restored, {
      density: 'wide',
      ribbonControlBand: '56px',
      spacingUnit: '4px',
    });

    for (const width of [320, 1280]) {
      for (const direction of ['ltr', 'rtl']) {
        await session.setViewport({
          width,
          height: 844,
          mobile: width < 500,
          deviceScaleFactor: 1,
        });
        const layout = await session.evaluate(`(() => {
          document.documentElement.dir = ${JSON.stringify(direction)};
          const ribbon = document.querySelector('#ribbon').getBoundingClientRect();
          return {
            left: ribbon.left,
            right: ribbon.right,
            height: ribbon.height,
            viewportWidth: innerWidth,
          };
        })()`);
        assert.ok(layout.left >= 0 && layout.right <= layout.viewportWidth, `${width}px ${direction}: ribbon fits (${JSON.stringify(layout)})`);
        assert.ok(layout.height <= 100, `${width}px ${direction}: ribbon height remains usable (${JSON.stringify(layout)})`);
      }
    }
  });
});
