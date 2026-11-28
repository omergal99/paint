import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { createBrowserTest } from '../../core/browser/browser-test.mjs';
import { createBrowserSessionFromEnvironment } from '../../core/browser/browser-session.mjs';
import { createPaintAdapter } from '../../adapters/paint/application.mjs';
import { createTestConfig } from '../../config/test-config.mjs';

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

const openManager = async () => {
	await clickControl('#custom-actions-manage');
	await browser.waitForFunction('document.querySelector("#custom-actions-dialog")?.open === true');
};

const saveManager = async () => {
	await clickControl('#custom-actions-save');
	await browser.waitForFunction('document.querySelector("#custom-actions-dialog")?.open === false');
};

const rightClickControl = async (selector) => {
	const { x, y } = await controlPoint(selector);
	await browser.send('Input.dispatchMouseEvent', {
		type: 'mouseMoved',
		x,
		y,
	});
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

const readToolbarActions = () => browser.evaluate(`Array.from(
	document.querySelectorAll('#custom-actions-toolbar [data-custom-action-id]'),
	(button) => button.dataset.customActionId,
)`);

const checkRibbonLayout = async (position, expected) => {
	await clickControl(`[data-ribbon-position="${position}"]`);
	await browser.waitForFunction(
		`document.querySelector("#app")?.dataset.ribbonPosition === ${JSON.stringify(position)}`,
	);
	const actual = await browser.evaluate(`(() => {
		const toolbar = document.querySelector('#custom-actions-toolbar');
		const style = getComputedStyle(toolbar);
		return {
			display: style.display,
			rows: style.gridTemplateRows.split(' ').length,
			columns: style.gridTemplateColumns.split(' ').length,
			width: toolbar.getBoundingClientRect().width,
			height: toolbar.getBoundingClientRect().height,
		};
	})()`);
	assert.ok(actual.width > 0 && actual.height > 0);
	if (expected === 'grid') {
		if (position === 'left' || position === 'right') assert.equal(actual.columns, 2);
		else assert.equal(actual.rows, 2);
	} else if (position === 'left' || position === 'right') {
		assert.equal(actual.columns, 1);
	} else {
		assert.equal(actual.display, 'flex');
	}
};

browserTest({
	id: 'custom-actions-configuration',
	name: 'Custom Actions icons, layout, contextual pinning, and drag-and-drop',
	category: 'e2e-feature',
	device: 'Desktop',
	viewport: { width: 1280, height: 800, deviceScaleFactor: 1 },
}, async ({ browser: session, step }) => {
	await step('Verify the compact empty state, icons, and default layout', async () => {
		await paint.open({ width: 1280, height: 800, deviceScaleFactor: 1 });
		const emptyState = await session.evaluate(`(() => ({
			toolbarHidden: document.querySelector('#custom-actions-toolbar').hidden,
			toolbarWidth: document.querySelector('#custom-actions-toolbar').getBoundingClientRect().width,
			manageLabel: document.querySelector('#custom-actions-manage span').textContent.trim(),
			panDesktopDisplay: getComputedStyle(document.querySelector('#tool-pan')).display,
			panMenuItem: Boolean(document.querySelector('.tools-menu .tool-menu-item[data-tool="pan"]')),
		}))()`);
		assert.equal(emptyState.toolbarHidden, true);
		assert.equal(emptyState.toolbarWidth, 0);
		assert.equal(emptyState.manageLabel, 'Manage');
		assert.equal(emptyState.panDesktopDisplay, 'none');
		assert.equal(emptyState.panMenuItem, true);

		await openManager();
		const available = await session.evaluate(`(() => {
			const buttons = [...document.querySelectorAll('#custom-actions-available [data-custom-action-add]')];
			return {
				count: buttons.length,
				withoutIcons: buttons.filter((button) => !button.querySelector('svg.icon')).map((button) => button.dataset.customActionAdd),
				defaultLayout: document.querySelector('input[name="custom-actions-layout"]:checked')?.value,
			};
		})()`);
		assert.ok(available.count > 0);
		assert.deepEqual(available.withoutIcons, []);
		assert.equal(available.defaultLayout, 'grid');

		await clickControl('[data-custom-action-add="brushTool"]');
		await clickControl('[data-custom-action-add="pencilTool"]');
		await saveManager();
		assert.deepEqual(await readToolbarActions(), ['brushTool', 'pencilTool']);
		assert.equal(
			await session.evaluate('document.querySelector("#custom-actions-toolbar").dataset.layout'),
			'grid',
		);
	});

	await step('Add with a right-click menu and a drag from the Pan tool', async () => {
		await rightClickControl('#btn-new');
		await session.waitForFunction(
			'document.querySelector("#custom-actions-context-menu")?.classList.contains("open") === true',
		);
		assert.match(
			await session.evaluate('document.querySelector("#custom-actions-context-label").textContent'),
			/Add.*New|New.*Add/i,
		);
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
		await session.waitForFunction(
			'document.querySelector("#custom-actions-context-menu")?.classList.contains("open") === false',
		);
		assert.equal(await session.evaluate('document.activeElement?.id'), 'btn-new');
		assert.equal(await session.evaluate(
			'document.querySelector("#custom-actions-toolbar [data-custom-action-id=\\"newFile\\"]") === null',
		), true);

		await rightClickControl('#btn-new');
		await session.waitForFunction(
			'document.querySelector("#custom-actions-context-menu")?.classList.contains("open") === true',
		);
		await clickControl('#custom-actions-context-toggle');
		await session.waitForFunction(
			'document.querySelector("#custom-actions-toolbar [data-custom-action-id=\\"newFile\\"]") !== null',
		);

		await clickControl('#btn-tools-menu');
		await session.waitForFunction(
			'document.querySelector(".tools-menu.open .tool-menu-item[data-tool=\\"pan\\"]") !== null',
		);
		await rightClickControl('#custom-actions-toolbar [data-custom-action-id="newFile"]');
		await session.waitForFunction(
			'document.querySelector("#custom-actions-context-menu")?.classList.contains("open") === true',
		);
		await clickControl('#custom-actions-context-toggle');
		await session.waitForFunction(
			'document.querySelector("#custom-actions-toolbar [data-custom-action-id=\\"newFile\\"]") === null',
		);

		const dragBounds = await session.evaluate(`(() => {
			const source = document.querySelector('#btn-new');
			const target = document.querySelector('.ribbon-group-custom-actions');
			source.scrollIntoView({ block: 'center', inline: 'center' });
			const from = source.getBoundingClientRect();
			const to = target.getBoundingClientRect();
			return {
				fromX: from.left + from.width / 2,
				fromY: from.top + from.height / 2,
				toX: to.left + to.width / 2,
				toY: to.top + to.height / 2,
			};
		})()`);
		await session.mouseDrag(dragBounds);
		await session.waitForFunction(
			'document.querySelector("#custom-actions-toolbar [data-custom-action-id=\\"newFile\\"]") !== null',
		);

		await clickControl('#btn-tools-menu');
		await session.waitForFunction(
			'document.querySelector(".tools-menu.open .tool-menu-item[data-tool=\\"pan\\"]") !== null',
		);
		await rightClickControl('.tools-menu.open .tool-menu-item[data-tool="pan"]');
		await session.waitForFunction(
			'document.querySelector("#custom-actions-context-menu")?.classList.contains("open") === true',
		);
		await clickControl('#custom-actions-context-toggle');
		await session.waitForFunction(
			'document.querySelector("#custom-actions-toolbar [data-custom-action-id=\\"panTool\\"]") !== null',
		);
		assert.deepEqual(await readToolbarActions(), ['brushTool', 'pencilTool', 'newFile', 'panTool']);

		await rightClickControl('#custom-actions-toolbar [data-custom-action-id="brushTool"]');
		await session.waitForFunction(
			'document.querySelector("#custom-actions-context-menu")?.classList.contains("open") === true',
		);
		assert.match(
			await session.evaluate('document.querySelector("#custom-actions-context-label").textContent'),
			/Remove.*Brush|Brush.*Remove/i,
		);
		await clickControl('#custom-actions-context-toggle');
		await session.waitForFunction(
			`document.querySelector('#custom-actions-toolbar [data-custom-action-id="brushTool"]') === null`,
		);
		assert.deepEqual(await readToolbarActions(), ['pencilTool', 'newFile', 'panTool']);
	});

	await step('Verify two-per-line and one-per-line layouts on left and right ribbons', async () => {
		await clickControl('#btn-settings');
		await session.waitForFunction('document.querySelector("#settings-dialog")?.open === true');
		await clickControl('[data-settings-tab="ribbon"]');

		for (const position of ['top', 'left', 'right', 'bottom']) {
			await checkRibbonLayout(position, 'grid');
		}

		await clickControl('#settings-close');
		await session.waitForFunction('document.querySelector("#settings-dialog")?.open === false');
		await openManager();
		await clickControl('input[name="custom-actions-layout"][value="single"]');
		await saveManager();
		assert.equal(
			await session.evaluate('document.querySelector("#custom-actions-toolbar").dataset.layout'),
			'single',
		);

		await clickControl('#btn-settings');
		await session.waitForFunction('document.querySelector("#settings-dialog")?.open === true');
		await clickControl('[data-settings-tab="ribbon"]');
		for (const position of ['top', 'left', 'right', 'bottom']) {
			await checkRibbonLayout(position, 'single');
		}
		await clickControl('#settings-close');
		await session.waitForFunction('document.querySelector("#settings-dialog")?.open === false');
	});

	await step('Reload and verify the saved actions and layout', async () => {
		await browser.navigate(process.env.LOCAL_BROWSER_BASE_URL);
		await browser.waitForApplication(
			'window.__paintLocalTestReady === true && document.querySelector("#paint-canvas")?.width > 0',
		);
		assert.deepEqual(await readToolbarActions(), ['pencilTool', 'newFile', 'panTool']);
		assert.equal(
			await session.evaluate('document.querySelector("#custom-actions-toolbar").dataset.layout'),
			'single',
		);
	});
});
