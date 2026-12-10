import assert from 'node:assert/strict';
import { browser, browserTest, clickVisible, paint } from './p1-browser-context.mjs';

const expectedTips = [
  'round', 'soft', 'square', 'diamond', 'ellipse', 'line', 'star', 'octopus',
  'heart', 'flower', 'clover', 'cloud', 'moon', 'lightning', 'leaf',
  'teardrop', 'hexagon', 'cross', 'paw', 'sun',
];

const clickSummaryEnd = async (selector) => {
  await browser.evaluate(
    `document.querySelector(${JSON.stringify(selector)})?.scrollIntoView({ block: "center" })`,
  );
  const point = await browser.evaluate(`(() => {
    const rect = document.querySelector(${JSON.stringify(selector)})?.getBoundingClientRect();
    return rect && { x: rect.right - 4, y: rect.top + rect.height / 2 };
  })()`);
  assert.ok(point, `${selector} should be visible`);
  await browser.send('Input.dispatchMouseEvent', { type: 'mouseMoved', ...point });
  await browser.send('Input.dispatchMouseEvent', {
    type: 'mousePressed', ...point, button: 'left', buttons: 1, clickCount: 1,
  });
  await browser.send('Input.dispatchMouseEvent', {
    type: 'mouseReleased', ...point, button: 'left', buttons: 0, clickCount: 1,
  });
};

const clickDisclosurePadding = async (selector) => {
  await browser.evaluate(
    `document.querySelector(${JSON.stringify(selector)})?.scrollIntoView({ block: "center" })`,
  );
  const point = await browser.evaluate(`(() => {
    const section = document.querySelector(${JSON.stringify(selector)});
    const summary = section?.querySelector(':scope > summary');
    if (!section || !summary) return null;
    const rect = section.getBoundingClientRect();
    const style = getComputedStyle(section);
    const x = rect.left + parseFloat(style.borderLeftWidth) + 1;
    const y = rect.top + rect.height / 2;
    return {
      x,
      y,
      isPadding: x < summary.getBoundingClientRect().left,
      receivesClick: document.elementFromPoint(x, y) === section,
    };
  })()`);
  assert.ok(point?.isPadding && point.receivesClick, `${selector} has clickable disclosure padding`);
  await browser.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: point.x, y: point.y });
  await browser.send('Input.dispatchMouseEvent', {
    type: 'mousePressed', x: point.x, y: point.y, button: 'left', buttons: 1, clickCount: 1,
  });
  await browser.send('Input.dispatchMouseEvent', {
    type: 'mouseReleased', x: point.x, y: point.y, button: 'left', buttons: 0, clickCount: 1,
  });
};

browserTest({
  id: 'p1-brush-tip-shapes',
  name: 'Brush Studio exposes the expanded, labelled tip-shape gallery',
  category: 'e2e-feature',
  device: 'Desktop',
  viewport: { width: 1280, height: 800, deviceScaleFactor: 1 },
}, async ({ step }) => {
  await step('Open Brush Studio and verify all tip shapes have accessible names', async () => {
    await paint.open({ width: 1280, height: 800, deviceScaleFactor: 1 });
    await paint.selectTool('select');
    const brushButton = await browser.evaluate(`(() => {
      const button = document.querySelector('[data-tag="tool-brush"]');
      const rect = button.getBoundingClientRect();
      return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
    })()`);
    await browser.send('Input.dispatchMouseEvent', { type: 'mouseMoved', ...brushButton });
    await browser.send('Input.dispatchMouseEvent', {
      type: 'mousePressed',
      ...brushButton,
      button: 'right',
      buttons: 2,
      clickCount: 1,
    });
    await browser.send('Input.dispatchMouseEvent', {
      type: 'mouseReleased',
      ...brushButton,
      button: 'right',
      buttons: 0,
      clickCount: 1,
    });
    await browser.waitForFunction(
      'document.querySelector("#custom-actions-context-menu")?.classList.contains("open") === true',
    );
    await browser.waitForFunction(
      'document.querySelector("#custom-actions-context-brush-options")?.hidden === false',
    );
    assert.equal(
      await browser.evaluate('document.querySelector("#btn-brush-menu")?.getAttribute("aria-expanded")'),
      'false',
      'right-click must not also open the brush slider menu',
    );
    await clickVisible('#custom-actions-context-brush-options');
    await paint.assertActiveTool('brush');
    await browser.waitForFunction(
      'document.querySelectorAll("[data-brush-tip]").length === 20',
    );
    const gallery = await browser.evaluate(`Array.from(
      document.querySelectorAll('[data-brush-tip]'),
      (button) => ({
        shape: button.dataset.brushTip,
        label: button.getAttribute('aria-label'),
        icon: button.querySelector('svg path, svg circle, svg rect, svg ellipse, svg line') !== null,
      }),
    )`);
    assert.deepEqual(gallery.map(({ shape }) => shape), expectedTips);
    assert.ok(gallery.every(({ label, icon }) => label && icon));

    await browser.evaluate(`(() => {
      const controls = document.querySelector('[data-tag="brush-studio-controls-section"]');
      const presets = document.querySelector('[data-tag="brush-studio-presets"]');
      controls.open = false;
      presets.open = false;
    })()`);
    await browser.waitForFunction(`(() => {
      const controls = document.querySelector('[data-tag="brush-studio-controls-section"]');
      const presets = document.querySelector('[data-tag="brush-studio-presets"]');
      return controls?.open === false
        && presets?.open === false
        && getComputedStyle(controls).rowGap === '0px'
        && getComputedStyle(presets).rowGap === '0px';
    })()`);
    const closedGaps = await browser.evaluate(`(() => {
      const controls = document.querySelector('[data-tag="brush-studio-controls-section"]');
      const presets = document.querySelector('[data-tag="brush-studio-presets"]');
      return {
        controlsOpen: controls.open,
        controlsHasOpen: controls.hasAttribute('open'),
        controls: getComputedStyle(controls).rowGap,
        presets: getComputedStyle(presets).rowGap,
      };
    })()`);
    assert.deepEqual(closedGaps, {
      controlsOpen: false,
      controlsHasOpen: false,
      controls: '0px',
      presets: '0px',
    });
    await clickSummaryEnd('[data-tag="brush-studio-controls-section"] > summary');
    await browser.waitForFunction(
      'document.querySelector("[data-tag=\\"brush-studio-controls-section\\"]")?.open === true',
    );
    await browser.evaluate(
      'document.querySelector("[data-tag=\\"brush-studio-tip-shape-summary\\"]").parentElement.open = false',
    );
    await clickDisclosurePadding('[data-tag="brush-studio-choice-group"]');
    await browser.waitForFunction(
      'document.querySelector("[data-tag=\\"brush-studio-choice-group\\"]")?.open === true',
    );
    await browser.evaluate(
      'document.querySelector("[data-tag=\\"brush-studio-tip-shape-summary\\"]").parentElement.open = false',
    );
    await clickSummaryEnd('[data-tag="brush-studio-tip-shape-summary"]');
    await browser.waitForFunction(
      'document.querySelector("[data-tag=\\"brush-studio-choice-group\\"]")?.open === true',
    );
    const advancedState = await browser.evaluate(`(() => {
      const section = document.querySelector('[data-tag="brush-studio-advanced-section"]');
      const button = section?.querySelector('summary');
      const bounds = button.getBoundingClientRect();
      const style = getComputedStyle(section);
      return {
        expanded: section.open,
        width: bounds.width,
        sectionWidth: section.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight),
        display: getComputedStyle(button).display,
      };
    })()`);
    assert.equal(advancedState.expanded, false);
    assert.equal(advancedState.display, 'flex');
    assert.ok(Math.abs(advancedState.width - advancedState.sectionWidth) <= 2);
    await browser.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 1, y: 1 });
    const disclosureSummaryStyles = await browser.evaluate(`Array.from(
      document.querySelectorAll('.brush-studio-disclosure > summary'),
      (summary) => {
        const style = getComputedStyle(summary);
        return [
          style.display,
          style.color,
          style.fontSize,
          style.fontWeight,
          style.gap,
          style.minHeight,
          style.padding,
        ].join('|');
      },
    )`);
    assert.ok(
      disclosureSummaryStyles.every((style) => style === disclosureSummaryStyles[0]),
      'Brush Studio collapse summaries share the same visual treatment',
    );
    const summaryPoint = await browser.evaluate(`(() => {
      const section = document.querySelector('[data-tag="brush-studio-controls-section"]');
      section.scrollIntoView({ block: 'center' });
      const summary = section.querySelector(':scope > summary');
      const rect = summary.getBoundingClientRect();
      return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
    })()`);
    assert.ok(summaryPoint, 'Brush options summary is visible');
    await browser.send('Input.dispatchMouseEvent', {
      type: 'mouseMoved',
      x: summaryPoint.x,
      y: summaryPoint.y,
    });
    await browser.evaluate('new Promise((resolve) => requestAnimationFrame(resolve))');
    const hoverBackground = await browser.evaluate(`(() => {
      const section = document.querySelector('[data-tag="brush-studio-controls-section"]');
      const summary = section.querySelector(':scope > summary');
      const style = getComputedStyle(section);
      const colorProbe = document.createElement('span');
      colorProbe.style.backgroundColor = 'var(--w10-hover)';
      section.append(colorProbe);
      const expected = getComputedStyle(colorProbe).backgroundColor;
      colorProbe.remove();
      return {
        section: style.backgroundColor,
        expected,
        sectionHovered: section.matches(':hover'),
        summaryHovered: summary.matches(':hover'),
        summary: getComputedStyle(summary).backgroundColor,
      };
    })()`);
    assert.equal(
      hoverBackground.sectionHovered && hoverBackground.summaryHovered,
      true,
      'the summary and its section are both under the pointer',
    );
    assert.equal(
      hoverBackground.section,
      hoverBackground.expected,
      'hover changes the Brush options section background',
    );
    assert.equal(
      hoverBackground.summary,
      'rgba(0, 0, 0, 0)',
      'the summary does not own the hover background',
    );
    await browser.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 1, y: 1 });
    await browser.evaluate(
      'document.querySelector("[data-tag=\\"brush-studio-advanced-toggle\\"]")?.scrollIntoView({ block: "center" })',
    );
    await clickSummaryEnd('[data-tag="brush-studio-advanced-toggle"]');
    await browser.waitForFunction(
      'document.querySelector("[data-tag=\\"brush-studio-advanced-section\\"]")?.open === true',
    );
    assert.equal(
      await browser.evaluate('document.querySelector("#brush-studio-advanced-rows")?.hidden'),
      false,
    );
    assert.equal(
      await browser.evaluate('document.querySelector("[data-tag=\\"brush-studio-presets\\"]")?.open'),
      false,
      'presets start collapsed',
    );
    await browser.evaluate(
      'document.querySelector("[data-tag=\\"brush-studio-presets-summary\\"]")?.scrollIntoView({ block: "center" })',
    );
    await clickSummaryEnd('[data-tag="brush-studio-presets-summary"]');
    await browser.waitForFunction(
      'document.querySelector("[data-tag=\\"brush-studio-presets\\"]")?.open === true',
    );
  });

  await step('Select an added shape and confirm its selected state updates', async () => {
    await paint.selectTool('select');
    await browser.evaluate(`(() => {
      const input = document.getElementById('brush-studio-size');
      input.value = '220';
      input.dispatchEvent(new Event('input', { bubbles: true }));
    })()`);
    await paint.assertActiveTool('brush');
    await browser.evaluate(
      'document.querySelector("[data-brush-tip=\\"flower\\"]")?.scrollIntoView({ block: "center" })',
    );
    await clickVisible('[data-brush-tip="flower"]');
    assert.equal(await browser.evaluate(
      'document.querySelector(\'[data-brush-tip="flower"]\')?.classList.contains("active")',
    ), true);
  });

  await step('Multiple shape choices and Random shape preference survive mode changes', async () => {
    await browser.evaluate(`(() => {
      const multiple = document.querySelector('[data-brush-multiple-shapes]');
      multiple.checked = true;
      multiple.dispatchEvent(new Event('input', { bubbles: true }));
    })()`);
    await clickVisible('[data-brush-tip="round"]');
    await clickVisible('[data-brush-tip="square"]');
    await browser.evaluate(`(() => {
      const random = document.querySelector('[data-brush-random-shape]');
      random.checked = true;
      random.dispatchEvent(new Event('input', { bubbles: true }));
    })()`);
    await browser.evaluate(`(() => {
      const multiple = document.querySelector('[data-brush-multiple-shapes]');
      multiple.checked = false;
      multiple.dispatchEvent(new Event('input', { bubbles: true }));
      multiple.checked = true;
      multiple.dispatchEvent(new Event('input', { bubbles: true }));
    })()`);

    const restoredSelection = await browser.evaluate(`(() => ({
      selected: Array.from(document.querySelectorAll('[data-brush-tip].active'), (button) => button.dataset.brushTip),
      randomChecked: document.querySelector('[data-brush-random-shape]').checked,
      randomDisabled: document.querySelector('[data-brush-random-shape]').disabled,
    }))()`);
    assert.deepEqual(restoredSelection.selected, ['round', 'square']);
    assert.equal(restoredSelection.randomChecked, true);
    assert.equal(restoredSelection.randomDisabled, false);

    await clickVisible('[data-brush-tip="square"]');
    const singleSelection = await browser.evaluate(`(() => {
      const random = document.querySelector('[data-brush-random-shape]');
      return {
        selected: Array.from(document.querySelectorAll('[data-brush-tip].active'), (button) => button.dataset.brushTip),
        randomChecked: random.checked,
        randomDisabled: random.disabled,
        randomHelp: random.parentElement.title,
      };
    })()`);
    assert.deepEqual(singleSelection.selected, ['round']);
    assert.equal(singleSelection.randomChecked, true);
    assert.equal(singleSelection.randomDisabled, true);
    assert.match(singleSelection.randomHelp, /at least two shapes/i);
  });

  await step('Tip order supports drag-and-drop and persists after reload', async () => {
    const positions = await browser.evaluate(`(() => ['square', 'round'].map((shape) => {
      const button = document.querySelector('[data-brush-tip="' + shape + '"]');
      button.scrollIntoView({ block: 'center', inline: 'center' });
      const rect = button.getBoundingClientRect();
      return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
    }))()`);
    await browser.mouseDrag({
      fromX: positions[0].x,
      fromY: positions[0].y,
      toX: positions[1].x,
      toY: positions[1].y,
    });
    const orderedBeforeReload = await browser.evaluate(
      'Array.from(document.querySelectorAll("[data-brush-tip]"), (button) => button.dataset.brushTip).slice(0, 3)',
    );
    assert.deepEqual(orderedBeforeReload, ['square', 'round', 'soft']);
    await browser.reload();
    await browser.waitForApplication(
      'window.__paintLocalTestReady === true && document.querySelector("#ribbon")?.classList.contains("ribbon-loading") === false',
    );
    await paint.selectTool('brush');
    await clickVisible('#btn-brush-menu');
    await browser.waitForFunction(
      'document.querySelector("#btn-brush-menu")?.getAttribute("aria-expanded") === "true"',
    );
    await clickVisible('[data-brush-open-studio]');
    await browser.waitForFunction(
      'document.querySelectorAll("[data-brush-tip]").length === 20',
    );
    const orderedAfterReload = await browser.evaluate(
      'Array.from(document.querySelectorAll("[data-brush-tip]"), (button) => button.dataset.brushTip).slice(0, 3)',
    );
    assert.deepEqual(orderedAfterReload, ['square', 'round', 'soft']);
    assert.deepEqual(
      await browser.evaluate(`(() => ({
        advancedOpen: document.querySelector('[data-tag="brush-studio-advanced-section"]')?.open,
        presetsOpen: document.querySelector('[data-tag="brush-studio-presets"]')?.open,
      }))()`),
      { advancedOpen: true, presetsOpen: true },
      'expanded Brush Studio sections persist after reload',
    );
  });
});
