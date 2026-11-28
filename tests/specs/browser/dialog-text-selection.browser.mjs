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

browserTest({
	id: 'dialog-text-selection',
	name: 'Settings dialog remains responsive while selecting text',
	category: 'e2e-feature',
	device: 'Desktop',
	viewport: { width: 1280, height: 800, deviceScaleFactor: 1 },
}, async ({ browser: session, step }) => {
	await step('Open the reported Settings History route in a clean browser context', async () => {
		const url = new URL(process.env.LOCAL_BROWSER_BASE_URL);
		url.searchParams.set('dialog', 'settings');
		url.searchParams.set('tab', 'history');
		await session.navigate(url.href);
		await session.waitForFunction(
			'document.querySelector("#settings-dialog")?.open === true'
				+ ' && document.querySelector(\'[data-settings-panel="history"]\')?.hidden === false',
		);
	});

	await step('Select the History heading and continue using the dialog', async () => {
		const bounds = await session.waitForFunction(`(() => {
			const heading = document.querySelector(
				'#settings-dialog [data-settings-panel="history"] h3[data-i18n="history.title"]',
			);
			if (!heading) return false;
			const rect = heading.getBoundingClientRect();
			return rect.width > 0 && rect.height > 0
				? {
					fromX: rect.left + 4,
					fromY: rect.top + rect.height / 2,
					toX: rect.right - 2,
					toY: rect.top + rect.height / 2,
				}
				: false;
		})()`);
		await session.mouseDrag(bounds);
		const selectedText = await session.waitForFunction(
			'document.getSelection()?.toString().trim() || false',
		);
		assert.match(selectedText, /Hist/i);

		await clickControl('[data-settings-tab="general"]');
		await session.waitForFunction(
			'document.querySelector("#settings-dialog")?.open === true'
				+ ' && document.querySelector(\'[data-settings-panel="general"]\')?.hidden === false',
		);
		await clickControl('#settings-close');
		await session.waitForFunction('document.querySelector("#settings-dialog")?.open === false');
		assert.equal(await session.evaluate('document.querySelector("#paint-canvas")?.width > 0'), true);
	});

	await step('Select the Custom Actions heading and continue using the dialog', async () => {
		await clickControl('#custom-actions-manage');
		await session.waitForFunction('document.querySelector("#custom-actions-dialog")?.open === true');

		const bounds = await session.waitForFunction(`(() => {
			const heading = document.querySelector('#custom-actions-title');
			if (!heading) return false;
			const rect = heading.getBoundingClientRect();
			return rect.width > 0 && rect.height > 0
				? {
					fromX: rect.left + 4,
					fromY: rect.top + rect.height / 2,
					toX: rect.right - 2,
					toY: rect.top + rect.height / 2,
				}
				: false;
		})()`);
		await session.mouseDrag(bounds);
		assert.match(
			await session.waitForFunction('document.getSelection()?.toString().trim() || false'),
			/Custom actions/i,
		);

		await clickControl('[data-custom-action-add="newFile"]');
		await session.waitForFunction(
			'document.querySelector("#custom-actions-selected [data-custom-action-item=\\"newFile\\"]") !== null',
		);
		assert.equal(await session.evaluate('document.querySelector("#custom-actions-dialog")?.open'), true);
		await clickControl('#custom-actions-cancel');
		await session.waitForFunction('document.querySelector("#custom-actions-dialog")?.open === false');
	});
});
