import assert from 'node:assert/strict';
import { browser, browserTest, paint } from './p1-browser-context.mjs';

const clickCurrentCenter = async (session, selector) => {
  let point = await session.evaluate(`(() => {
    const element = document.querySelector(${JSON.stringify(selector)});
    const rect = element?.getBoundingClientRect();
    if (!rect) return null;
    const left = Math.max(0, rect.left);
    const right = Math.min(innerWidth, rect.right);
    const top = Math.max(0, rect.top);
    const bottom = Math.min(innerHeight, rect.bottom);
    return right > left && bottom > top
      ? { x: left + (right - left) / 2, y: top + (bottom - top) / 2 }
      : null;
  })()`);
  for (let attempt = 0; point && attempt < 3; attempt += 1) {
    await session.send('Input.dispatchMouseEvent', { type: 'mouseMoved', ...point });
    const current = await session.evaluate(`(() => {
      const element = document.querySelector(${JSON.stringify(selector)});
      const rect = element?.getBoundingClientRect();
      if (!rect) return null;
      const left = Math.max(0, rect.left);
      const right = Math.min(innerWidth, rect.right);
      const top = Math.max(0, rect.top);
      const bottom = Math.min(innerHeight, rect.bottom);
      const center = {
        x: left + (right - left) / 2,
        y: top + (bottom - top) / 2,
      };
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

const addRecentPhrase = async (session, canvas, text) => {
  await session.mouseClick({
    x: canvas.left + canvas.width * 0.3,
    y: canvas.top + canvas.height * 0.3,
  });
  await session.waitForFunction('document.querySelector("#text-editor-input") !== null');
  await session.send('Input.insertText', { text });
  await clickCurrentCenter(session, '.text-editor-ok');
  await session.waitForFunction('document.querySelector("#text-editor-input") === null');
};

const evaluateAt = async (session, label, expression) => {
  try {
    return await session.evaluate(expression);
  } catch (error) {
    throw new Error(`${label}: ${error.message}`);
  }
};

browserTest({
  id: 'p1-recent-text-dropdown-position',
  name: 'Recent text results stay visible and usable at narrow viewport edges',
  category: 'e2e-feature',
  device: 'Desktop and mobile emulation',
  viewport: { width: 1280, height: 800, deviceScaleFactor: 1 },
}, async ({ browser: session, step }) => {
  const entryPrefix = `Dropdown ${Date.now()}`;

  await step('Create saved text entries through the text editor', async () => {
    await paint.open({ width: 1280, height: 800, deviceScaleFactor: 1 });
    await paint.selectTool('text');
    const canvas = await paint.canvasGeometry();
    for (let index = 0; index < 8; index += 1) {
      await addRecentPhrase(session, canvas, `${entryPrefix} entry ${index + 1}`);
    }
  });

  await step('Clamp, flip, search, and restore results in 320px and 390px LTR/RTL layouts', async () => {
    for (const width of [320, 390]) {
      await session.send('Emulation.setDeviceMetricsOverride', {
        width,
        height: 480,
        deviceScaleFactor: 1,
        mobile: false,
        screenWidth: width,
        screenHeight: 480,
      });
      for (const direction of ['ltr', 'rtl']) {
        await session.evaluate(`document.documentElement.dir = ${JSON.stringify(direction)}`);
        if (direction === 'ltr') {
          const point = await session.evaluate(`(() => {
            const rect = document.querySelector('#paint-canvas').getBoundingClientRect();
            const x = Math.min(rect.right - 195, innerWidth - 195);
            const y = Math.min(rect.bottom - 125, innerHeight - 330);
            return {
              x: Math.max(rect.left + 2, Math.min(rect.right - 2, x)),
              y: Math.max(rect.top + 2, Math.min(rect.bottom - 2, y)),
            };
          })()`);
          await session.mouseClick(point);
        }
        await session.waitForFunction('document.querySelector("#text-editor-input") !== null');
        if (direction === 'rtl') {
          await session.evaluate(`(() => {
            const wrapper = document.querySelector('#text-history-select');
            const trigger = wrapper.querySelector('#text-history-select-trigger');
            const bounds = trigger.getBoundingClientRect();
            const shift = innerWidth - 4 - bounds.right;
            wrapper.style.transition = 'none';
            wrapper.style.transform = 'translateX(' + shift + 'px)';
          })()`);
          const shiftedTrigger = await session.evaluate(`(() => {
            const wrapper = document.querySelector('#text-history-select');
            const trigger = wrapper.querySelector('#text-history-select-trigger');
            const rect = trigger.getBoundingClientRect();
            return {
              transform: wrapper.style.transform,
              computedTransform: getComputedStyle(wrapper).transform,
              innerWidth,
              wrapperLeft: wrapper.getBoundingClientRect().left,
              wrapperRight: wrapper.getBoundingClientRect().right,
              left: rect.left,
              right: rect.right,
            };
          })()`);
          assert.ok(
            shiftedTrigger.right > 0,
            `RTL fixture should place the trigger in the viewport: ${JSON.stringify(shiftedTrigger)}`,
          );
        }
        await session.waitForFunction(
          `document.querySelector("#text-history-select-native")?.options.length >= 8`,
        );

        const triggerRect = await session.evaluate(`(() => {
          const rect = document.querySelector('#text-history-select-trigger').getBoundingClientRect();
          return { left: rect.left, right: rect.right, top: rect.top, bottom: rect.bottom };
        })()`);
        assert.ok(
          triggerRect.left < width && triggerRect.right > 0
            && triggerRect.top >= 0 && triggerRect.bottom <= 480,
          `${width}px ${direction}: editor dropdown trigger is reachable: ${JSON.stringify(triggerRect)}`,
        );

        await evaluateAt(
          session,
          `${width}px ${direction}: open history dropdown`,
          'document.querySelector("#text-history-select-trigger").click()',
        );
        await session.waitForFunction(
          'document.querySelector(".persistent-dropdown-options")?.hidden === false',
        );
        const popup = await evaluateAt(session, `${width}px ${direction}: read popup bounds`, `(() => {
          const rect = document.querySelector('.persistent-dropdown-options').getBoundingClientRect();
          const popupElement = document.querySelector('.persistent-dropdown-options');
          const anchor = document.querySelector('#text-history-select-trigger').getBoundingClientRect();
          return {
            left: rect.left,
            right: rect.right,
            top: rect.top,
            bottom: rect.bottom,
            width: rect.width,
            height: rect.height,
            anchorTop: anchor.top,
            viewportWidth: innerWidth,
            viewportHeight: innerHeight,
            clientWidth: document.documentElement.clientWidth,
            scrollX,
            popupLeftStyle: document.querySelector('.persistent-dropdown-options').style.left,
            popupRightStyle: document.querySelector('.persistent-dropdown-options').style.right,
            popupStyleWidth: popupElement.style.width,
            popupComputedWidth: getComputedStyle(popupElement).width,
            popupMaxWidth: getComputedStyle(popupElement).maxWidth,
            popupMinWidth: getComputedStyle(popupElement).minWidth,
            popupBoxSizing: getComputedStyle(popupElement).boxSizing,
            popupScrollWidth: popupElement.scrollWidth,
            popupOffsetParent: popupElement.offsetParent?.className,
            popupOffsetParentLeft: popupElement.offsetParent?.getBoundingClientRect?.().left,
            containingBlocks: (() => {
              const blocks = [];
              let node = document.querySelector('.persistent-dropdown-options').parentElement;
              while (node && node !== document.documentElement) {
                const style = getComputedStyle(node);
                if (style.transform !== 'none') {
                  const bounds = node.getBoundingClientRect();
                  blocks.push({
                    className: node.className,
                    left: bounds.left,
                    scrollLeft: node.scrollLeft,
                    transform: style.transform,
                  });
                }
                node = node.parentElement;
              }
              return blocks;
            })(),
            optionCount: [...document.querySelectorAll('.persistent-dropdown-options .persistent-dropdown-option')]
              .filter((option) => option.textContent.startsWith(${JSON.stringify(entryPrefix)})).length,
          };
        })()`);
        assert.ok(popup.width > 0 && popup.height > 0);
        assert.ok(
          popup.left >= 0 && popup.right <= width
            && popup.top >= 0 && popup.bottom <= 480,
          `${width}px ${direction}: options are fully within the viewport: ${JSON.stringify(popup)}`,
        );
        assert.equal(popup.optionCount, 8, `${width}px ${direction}: all saved results are available`);

        await evaluateAt(session, `${width}px ${direction}: filter history`, `(() => {
          const search = document.querySelector('.text-history-search');
          search.value = ${JSON.stringify(`${entryPrefix} entry 8`)};
          search.dispatchEvent(new Event('input', { bubbles: true }));
        })()`);
        await session.waitForFunction(
          'document.querySelector("#text-history-select-native")?.options.length === 1',
        );
        assert.match(
          await session.evaluate('document.querySelector(".persistent-dropdown-option")?.textContent || ""'),
          new RegExp(`${entryPrefix} entry 8`),
        );
        await evaluateAt(session, `${width}px ${direction}: restore all history`, `(() => {
          const search = document.querySelector('.text-history-search');
          search.value = '';
          search.dispatchEvent(new Event('input', { bubbles: true }));
        })()`);
        await session.waitForFunction(
          `document.querySelector("#text-history-select-native")?.options.length >= 8`,
        );
        await evaluateAt(
          session,
          `${width}px ${direction}: select saved result`,
          `(() => [...document.querySelectorAll('.persistent-dropdown-option')]
            .find((option) => option.textContent.startsWith(${JSON.stringify(`${entryPrefix} entry 1`)}))
            ?.click())()`,
        );
        await session.waitForFunction(
          `document.querySelector("#text-editor-input")?.value === ${JSON.stringify(`${entryPrefix} entry 1`)}`,
        );
        if (direction === 'rtl') {
          await session.send('Input.dispatchKeyEvent', {
            type: 'keyDown',
            key: 'Escape',
            code: 'Escape',
            windowsVirtualKeyCode: 27,
          });
          await session.send('Input.dispatchKeyEvent', {
            type: 'keyUp',
            key: 'Escape',
            code: 'Escape',
            windowsVirtualKeyCode: 27,
          });
          await session.waitForFunction('document.querySelector("#text-editor-input") === null');
        }
      }
    }
  });
});
