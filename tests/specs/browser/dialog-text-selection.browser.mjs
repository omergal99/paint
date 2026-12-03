import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { createBrowserTest } from '../../core/browser/browser-test.mjs';
import { createBrowserSessionFromEnvironment } from '../../core/browser/browser-session.mjs';
import { createTestConfig } from '../../config/test-config.mjs';

const browser = await createBrowserSessionFromEnvironment();
const config = createTestConfig();
const browserTest = createBrowserTest({
	test,
	browser,
	runDirectory: process.env.LOCAL_BROWSER_RUN_DIR,
	config,
});

after(() => browser.close());

const controlPoint = (selector) => browser.waitForFunction(`(() => {
	const control = document.querySelector(${JSON.stringify(selector)});
	if (!control || control.hidden || control.disabled) return false;
	control.scrollIntoView({ block: 'center', inline: 'center' });
	const style = getComputedStyle(control);
	if (style.display === 'none' || style.visibility === 'hidden') return false;
	const rect = control.getBoundingClientRect();
	return rect.width > 0 && rect.height > 0
		? { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 }
		: false;
})()`);

const clickControl = async (selector) => browser.mouseClick(await controlPoint(selector));

const rightClickControl = async (selector) => {
	const { x, y } = await controlPoint(selector);
	await browser.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y });
	await browser.send('Input.dispatchMouseEvent', {
		type: 'mousePressed',
		x,
		y,
		button: 'right',
		buttons: 2,
		clickCount: 1,
	});
	await browser.send('Input.dispatchMouseEvent', {
		type: 'mouseReleased',
		x,
		y,
		button: 'right',
		buttons: 0,
		clickCount: 1,
	});
};

const partialTextBounds = (selector) => browser.waitForFunction(`(() => {
	const element = document.querySelector(${JSON.stringify(selector)});
	if (!element) return false;
	const range = document.createRange();
	range.selectNodeContents(element);
	const rect = range.getBoundingClientRect();
	return rect.width > 0 && rect.height > 0
		? {
			fromX: rect.left + rect.width * 0.04,
			fromY: rect.top + rect.height / 2,
			toX: rect.left + rect.width * 0.72,
			toY: rect.top + rect.height / 2,
		}
		: false;
})()`);

browserTest({
	id: 'dialog-text-selection',
	name: 'Dialogs remain responsive with text selection disabled',
	category: 'e2e-feature',
	device: 'Desktop',
	viewport: { width: 1073, height: 806, deviceScaleFactor: 1 },
}, async ({ browser: session, step }) => {
	await step('Open the reported Settings History route in a clean browser context', async () => {
		const url = new URL(process.env.LOCAL_BROWSER_BASE_URL);
		await session.installScriptOnNewDocument(`
			window.__paintLocalTestReady = false;
			window.addEventListener('paint:ready', () => {
				window.__paintLocalTestReady = true;
			}, { once: true });
			window.__dialogTestContextEvents = [];
			document.addEventListener('contextmenu', (event) => {
				window.__dialogTestContextEvents.push({
					target: event.target?.id || event.target?.tagName,
					prevented: event.defaultPrevented,
				});
			}, true);
		`);
		await session.navigate(`${url.origin}${url.pathname}`);
		await session.waitForApplication(
			'window.__paintLocalTestReady === true && document.querySelector("#paint-canvas")?.width > 0',
		);
		await rightClickControl('#btn-new');
		const contextState = await session.evaluate(`(() => ({
			events: window.__dialogTestContextEvents,
			buttonDisabled: document.querySelector('#btn-new')?.disabled,
			menuHidden: document.querySelector('#custom-actions-context-menu')?.hidden,
			menuOpen: document.querySelector('#custom-actions-context-menu')?.classList.contains('open'),
		}))()`);
		assert.ok(contextState.events.length > 0, `right click emitted no contextmenu event: ${JSON.stringify(contextState)}`);
		assert.equal(contextState.menuOpen, true, `context action menu did not open: ${JSON.stringify(contextState)}`);
		await session.waitForFunction(
			'document.querySelector("#custom-actions-context-menu")?.classList.contains("open") === true',
		);
		await clickControl('#custom-actions-context-toggle');
		await session.waitForFunction(
			'document.querySelector(".ribbon-group-custom-actions")?.hidden === false',
		);
		await rightClickControl('#btn-new');
		await clickControl('#custom-actions-context-toggle');
		await session.waitForFunction(
			'document.querySelector("#custom-actions-toolbar [data-custom-action-id=\\"newFile\\"]") === null',
		);
		url.searchParams.set('dialog', 'settings');
		url.searchParams.set('tab', 'history');
		await session.navigate(url.href);
		await session.waitForFunction(
			'document.querySelector("#settings-dialog")?.open === true'
				+ ' && document.querySelector(\'[data-settings-panel="history"]\')?.hidden === false',
		);
	});

	await step('Attempt text selection in Settings and continue using the dialog', async () => {
		const bounds = await partialTextBounds(
			'#settings-dialog [data-settings-panel="history"] h3[data-i18n="history.title"]',
		);
		assert.equal(
			await session.evaluate('getComputedStyle(document.querySelector("#settings-dialog")).userSelect'),
			'none',
		);
		await session.mouseDrag(bounds);
		assert.equal(await session.evaluate('document.getSelection()?.toString().trim() || ""'), '');

		await clickControl('[data-settings-tab="general"]');
		await session.waitForFunction(
			'document.querySelector("#settings-dialog")?.open === true'
				+ ' && document.querySelector(\'[data-settings-panel="general"]\')?.hidden === false',
		);
		await clickControl('#settings-close');
		await session.waitForFunction('document.querySelector("#settings-dialog")?.open === false');
		assert.equal(await session.evaluate('document.querySelector("#paint-canvas")?.width > 0'), true);
	});

	await step('Attempt text selection in Custom Actions and continue using the dialog', async () => {
		await clickControl('#custom-actions-manage');
		await session.waitForFunction('document.querySelector("#custom-actions-dialog")?.open === true');

		await clickControl('[data-custom-action-add="brushTool"]');
		await clickControl('[data-custom-action-add="fillTool"]');
		await clickControl('[data-custom-action-add="selectTool"]');
		await clickControl('#custom-actions-save');
		await session.waitForFunction('document.querySelector("#custom-actions-dialog")?.open === false');
		await clickControl('#custom-actions-manage');
		await session.waitForFunction('document.querySelector("#custom-actions-dialog")?.open === true');

		const bounds = await partialTextBounds('#custom-actions-title');
		assert.equal(
			await session.evaluate('getComputedStyle(document.querySelector("#custom-actions-dialog")).userSelect'),
			'none',
		);
		await session.mouseDrag(bounds);
		assert.equal(await session.evaluate('document.getSelection()?.toString().trim() || ""'), '');

		await clickControl('[data-custom-action-add="newFile"]');
		await session.waitForFunction(
			'document.querySelector("#custom-actions-selected [data-custom-action-item=\\"newFile\\"]") !== null',
		);
		assert.equal(await session.evaluate('document.querySelector("#custom-actions-dialog")?.open'), true);
		await clickControl('#custom-actions-cancel');
		await session.waitForFunction('document.querySelector("#custom-actions-dialog")?.open === false');
	});
});
