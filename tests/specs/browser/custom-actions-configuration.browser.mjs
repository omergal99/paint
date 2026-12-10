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
const hoverControl = async (selector) => {
	const { x, y } = await controlPoint(selector);
	await browser.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y });
};

const openManager = async () => {
	await clickControl('#custom-actions-manage');
	await browser.waitForFunction('document.querySelector("#custom-actions-dialog")?.open === true');
};

const saveManager = async () => {
	await clickControl('#custom-actions-save');
	await browser.waitForFunction('document.querySelector("#custom-actions-dialog")?.open === false');
};

const ribbonGroupOrder = () => browser.evaluate(`Array.from(
	document.querySelectorAll('#ribbon > .ribbon-group[data-ribbon-key]'),
	(group) => ({ key: group.dataset.ribbonKey, order: Number(group.dataset.ribbonOrder) }),
).sort((left, right) => left.order - right.order).map(({ key }) => key)`);

const rightClickControl = async (selector) => {
	const { x, y } = await controlPoint(selector);
	await rightClickPoint({ x, y });
};

const rightClickEvenIfDisabled = async (selector) => {
	const point = await browser.waitForFunction(`(() => {
		const control = document.querySelector(${JSON.stringify(selector)});
		if (!control) return false;
		control.scrollIntoView({ block: 'center', inline: 'center' });
		const rect = control.getBoundingClientRect();
		return rect.width > 0 && rect.height > 0
			? { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 }
			: false;
	})()`);
	await rightClickPoint(point);
};

const rightClickPoint = async ({ x, y }) => {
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
	let expectedRibbonGroupOrder = null;
	await step('Verify the compact empty state, icons, and default layout', async () => {
		const historyProbe = await session.installScriptOnNewDocument(`(() => {
			window.__historyDatabaseOpenCalls = 0;
			window.__workingCanvasDatabaseOpenCalls = 0;
			window.__legacyCanvasStorageReads = 0;
			window.__paintReadyAt = null;
			window.__paintBackgroundReadyAt = null;
			window.addEventListener('paint:ready', () => {
				window.__paintReadyAt = performance.now();
			}, { once: true });
			window.addEventListener('paint:background-ready', () => {
				window.__paintBackgroundReadyAt = performance.now();
			}, { once: true });
			const originalGetItem = Storage.prototype.getItem;
			Storage.prototype.getItem = function(key) {
				if (this === localStorage && key === 'omerpaint:last-canvas') {
					window.__legacyCanvasStorageReads += 1;
				}
				return originalGetItem.call(this, key);
			};
			const originalOpen = IDBFactory.prototype.open;
			IDBFactory.prototype.open = function(name, ...args) {
				if (name === 'omerpaint_global_history') window.__historyDatabaseOpenCalls += 1;
				if (name === 'paint-workspace') window.__workingCanvasDatabaseOpenCalls += 1;
				return originalOpen.call(this, name, ...args);
			};
		})()`);
		await paint.open({ width: 1280, height: 800, deviceScaleFactor: 1 });
		await session.waitForFunction(
			'performance.getEntriesByName("boot:background-ready", "mark").length === 1',
		);
		const startupState = await session.evaluate(`(() => ({
			customActionsHidden: document.querySelector('.ribbon-group-custom-actions').hidden,
			historyDatabaseOpens: window.__historyDatabaseOpenCalls,
			workingCanvasDatabaseOpens: window.__workingCanvasDatabaseOpenCalls,
			legacyCanvasStorageReads: window.__legacyCanvasStorageReads,
			paintReadyAt: window.__paintReadyAt,
			backgroundReadyAt: window.__paintBackgroundReadyAt,
			cornerIndicators: [
				'#btn-new',
				'#btn-resize-quick',
				'#btn-settings',
				'#custom-actions-manage',
				'#settings-history-clear',
				'#settings-reset',
				'#settings-clear-data',
			].map((selector) => {
				const button = document.querySelector(selector);
				const indicator = button?.querySelector(':scope > .dialog-arrow-icon-corner');
				return {
					marked: button?.dataset.dialogIndicator === 'corner',
					present: Boolean(indicator),
					position: indicator ? getComputedStyle(indicator).position : null,
				};
			}),
			menuResizeStaysInline: (() => {
				const button = document.querySelector('#btn-canvas-size');
				return button?.querySelector(':scope > .dialog-arrow-icon') !== null
					&& button?.querySelector(':scope > .dialog-arrow-icon-corner') === null;
			})(),
			bootMarks: performance.getEntriesByType('mark')
				.filter(({ name }) => [
					'boot:editor-import-start',
					'boot:start',
					'boot:after-hydrate',
					'boot:main-module-evaluated',
					'boot:header-ready',
					'boot:interactive',
					'boot:background-start',
					'boot:background-work-start',
					'boot:background-ready',
				].includes(name))
				.map(({ name, startTime }) => ({ name, startTime })),
		}))()`);
		assert.equal(startupState.customActionsHidden, true, 'the empty Custom group is hidden on first use');
		assert.equal(startupState.historyDatabaseOpens, 0, 'History storage is not opened during cold startup');
		assert.equal(startupState.workingCanvasDatabaseOpens, 0,
			'the working-canvas database is not opened unless image restoration is enabled');
		assert.equal(startupState.legacyCanvasStorageReads, 0,
			'the legacy localStorage raster is not read on a blank startup');
		assert.ok(Number.isFinite(startupState.paintReadyAt));
		assert.ok(Number.isFinite(startupState.backgroundReadyAt));
		assert.ok(startupState.cornerIndicators.every(({ marked, present, position }) => (
			marked && present && position === 'absolute'
		)), 'header and Settings dialog cues are floating corner indicators');
		assert.equal(startupState.menuResizeStaysInline, true);
		const markNames = startupState.bootMarks.map(({ name }) => name);
		const criticalMarks = [
			'boot:editor-import-start',
			'boot:start',
			'boot:after-hydrate',
			'boot:main-module-evaluated',
			'boot:header-ready',
			'boot:interactive',
		];
		const backgroundMarks = [
			'boot:background-start',
			'boot:background-work-start',
			'boot:background-ready',
		];
		assert.deepEqual(markNames.filter((name) => criticalMarks.includes(name)), criticalMarks);
		assert.deepEqual(markNames.filter((name) => backgroundMarks.includes(name)), backgroundMarks);
		const at = (name) => startupState.bootMarks.find((mark) => mark.name === name).startTime;
		assert.ok(at('boot:after-hydrate') > at('boot:start'));
		assert.ok(at('boot:main-module-evaluated') > at('boot:after-hydrate'));
		assert.ok(at('boot:header-ready') >= at('boot:main-module-evaluated'));
		assert.ok(at('boot:interactive') >= at('boot:header-ready'));
		assert.ok(at('boot:background-start') > at('boot:after-hydrate'));
		assert.ok(at('boot:background-work-start') >= at('boot:background-start'));
		assert.ok(at('boot:background-ready') >= at('boot:background-work-start'));
		assert.ok(startupState.backgroundReadyAt >= at('boot:background-ready'));
		await session.removeScriptOnNewDocument(historyProbe.identifier);

		await rightClickControl('#btn-new');
		await session.waitForFunction(
			'document.querySelector("#custom-actions-context-menu")?.classList.contains("open") === true',
		);
		await clickControl('#custom-actions-context-toggle');
		await session.waitForFunction(`document.querySelector('.ribbon-group-custom-actions')?.hidden === false
			&& document.querySelector('#custom-actions-toolbar [data-custom-action-id="newFile"]') !== null`);
		await session.waitForFunction(
			'document.querySelector("#custom-actions-toolbar [data-custom-action-id=\\"newFile\\"]")?.classList.contains("custom-action-drop-confirmed") === true',
		);
		await rightClickControl('#btn-new');
		await clickControl('#custom-actions-context-toggle');
		await session.waitForFunction(
			'document.querySelector("#custom-actions-toolbar [data-custom-action-id=\\"newFile\\"]") === null',
		);

		const emptyState = await session.evaluate(`(() => ({
			customActionsHidden: document.querySelector('.ribbon-group-custom-actions').hidden,
			toolbarHidden: document.querySelector('#custom-actions-toolbar').hidden,
			toolbarWidth: document.querySelector('#custom-actions-toolbar').getBoundingClientRect().width,
			manageLabel: document.querySelector('#custom-actions-manage').getAttribute('aria-label'),
			manageSize: (() => {
				const rect = document.querySelector('#custom-actions-manage').getBoundingClientRect();
				return { width: rect.width, height: rect.height };
			})(),
			dragHandleCount: document.querySelectorAll('#ribbon [data-ribbon-drag-handle]').length,
			dragHandleSize: (() => {
				const rect = document.querySelector(
					'[data-ribbon-drag-handle][data-ribbon-group-key="custom-actions"]',
				)?.getBoundingClientRect();
				return rect ? { width: rect.width, height: rect.height } : null;
			})(),
			manageArrow: document.querySelector('#custom-actions-manage .dialog-arrow-icon-corner') !== null,
			fileButtonWidths: ['#btn-open-menu', '#btn-file-more'].map(
				(selector) => document.querySelector(selector).getBoundingClientRect().width,
			),
			titleCount: document.querySelectorAll('#ribbon .ribbon-group[data-ribbon-key] .ribbon-group-title').length,
			titleLabelCount: document.querySelectorAll('#ribbon .ribbon-group-title-label').length,
			ribbonMetrics: (() => {
				const title = document.querySelector('#ribbon .ribbon-group-title');
				const titleLabel = document.querySelector('#ribbon .ribbon-group-title-label');
				const historyGroup = document.querySelector('.ribbon-group-history');
				const historyTopRow = document.querySelector('.history-undo-redo-row');
				const historyBottomRow = document.querySelector('.history-ribbon-row');
				const historyUndoRedo = ['#btn-undo', '#btn-redo']
					.map((selector) => document.querySelector(selector)?.getBoundingClientRect());
				const historyBottomControls = [
					'#btn-history-panel',
					'.history-ribbon-row [data-ribbon-drag-handle]',
				].map((selector) => document.querySelector(selector)?.getBoundingClientRect());
				return {
					compactHeight: getComputedStyle(document.documentElement)
						.getPropertyValue('--ribbon-compact-height').trim(),
					titleMinHeight: title ? getComputedStyle(title).minHeight : null,
					labelMinHeight: titleLabel ? getComputedStyle(titleLabel).minHeight : null,
					labelPadding: titleLabel ? getComputedStyle(titleLabel).padding : null,
					historyDirection: historyGroup ? getComputedStyle(historyGroup).flexDirection : null,
					historyGap: historyGroup ? getComputedStyle(historyGroup).gap : null,
					historyRowIsGroupChild: historyBottomRow?.parentElement === historyGroup,
					historyBottomDirection: historyBottomRow
						? getComputedStyle(historyBottomRow).flexDirection : null,
					historyTopBottomGap: historyTopRow && historyBottomRow
						? historyBottomRow.getBoundingClientRect().top
							- historyTopRow.getBoundingClientRect().bottom
						: null,
					historyUndoRedoBottoms: historyUndoRedo.map((rect) => rect?.bottom ?? null),
					historyBottomCenters: historyBottomControls.map((rect) => (
						rect ? rect.top + rect.height / 2 : null
					)),
				};
			})(),
			extrasRow: (() => {
				const row = document.querySelector(
					'#ribbon-settings-list [data-tag="ribbon-group-visibility-row-extras"]',
				);
				const label = row?.querySelector('label');
				return { text: label?.textContent.trim(), tooltip: label?.title };
			})(),
			customSettingsHasManage: Boolean(document.querySelector(
				'#ribbon-settings-list [data-tag="ribbon-group-manage-custom-actions"]',
			)),
			historyDragLabel: document.querySelector(
				'[data-ribbon-drag-handle][data-ribbon-group-key="history"]',
			)?.getAttribute('aria-label'),
			panDesktopDisplay: getComputedStyle(document.querySelector('#tool-pan')).display,
			panMenuItem: Boolean(document.querySelector('.tools-menu .tool-menu-item[data-tool="pan"]')),
		}))()`);
		assert.equal(emptyState.customActionsHidden, false);
		assert.equal(emptyState.toolbarHidden, true);
		assert.equal(emptyState.toolbarWidth, 0);
		assert.match(emptyState.manageLabel, /Manage custom actions/i);
		assert.deepEqual(emptyState.manageSize, { width: 16, height: 16 });
		assert.equal(emptyState.manageArrow, true);
		assert.ok(Math.abs(emptyState.fileButtonWidths[0] - emptyState.fileButtonWidths[1]) < 1);
		assert.deepEqual(emptyState.dragHandleSize, { width: 16, height: 16 });
		assert.equal(emptyState.dragHandleCount, emptyState.titleCount + 1);
		assert.ok(emptyState.titleLabelCount >= 7);
		assert.equal(emptyState.ribbonMetrics.compactHeight, '76px');
		assert.equal(emptyState.ribbonMetrics.titleMinHeight, '16px');
		assert.equal(emptyState.ribbonMetrics.labelMinHeight, '16px');
		assert.equal(emptyState.ribbonMetrics.labelPadding, '0px 2px');
		assert.equal(emptyState.ribbonMetrics.historyDirection, 'column');
		assert.equal(emptyState.ribbonMetrics.historyGap, '4px');
		assert.equal(emptyState.ribbonMetrics.historyRowIsGroupChild, true);
		assert.equal(emptyState.ribbonMetrics.historyBottomDirection, 'row');
		assert.equal(emptyState.ribbonMetrics.historyTopBottomGap, 4);
		assert.ok(
			Math.max(...emptyState.ribbonMetrics.historyUndoRedoBottoms)
				- Math.min(...emptyState.ribbonMetrics.historyUndoRedoBottoms) < 1,
			'Undo and Redo share the top row',
		);
		assert.ok(
			Math.abs(
				emptyState.ribbonMetrics.historyBottomCenters[0]
				- emptyState.ribbonMetrics.historyBottomCenters[1],
			) < 1,
			'History and its drag handle share the bottom row',
		);
		assert.deepEqual(emptyState.extrasRow, {
			text: 'Extras',
			tooltip: 'Extras (Settings always visible)',
		});
		assert.equal(emptyState.customSettingsHasManage, false);
		assert.match(emptyState.historyDragLabel, /History/i);
		assert.equal(emptyState.panDesktopDisplay, 'none');
		assert.equal(emptyState.panMenuItem, true);
		assert.equal(await session.evaluate(
			'document.querySelectorAll("#image-adjustment-actions button").length',
		), 10);
		assert.deepEqual(await session.evaluate(`(() => {
			const group = document.querySelector('.selection-mode-group');
			return {
				role: group?.getAttribute('role'),
				items: [...group.querySelectorAll('[role="menuitemradio"]')]
					.map((button) => ({ label: button.textContent.trim(), checked: button.getAttribute('aria-checked') })),
			};
		})()`), {
			role: 'group',
			items: [{ label: 'Rectangle', checked: 'true' }, { label: 'Free', checked: 'false' }],
		});

		await openManager();
		const available = await session.evaluate(`(() => {
			const buttons = [...document.querySelectorAll('#custom-actions-available [data-custom-action-add]')];
			return {
				count: buttons.length,
				withoutIcons: buttons.filter((button) => !button.querySelector('svg.icon')).map((button) => button.dataset.customActionAdd),
				defaultLayout: document.querySelector('#custom-actions-layout')?.value,
				layoutPreviews: [...document.querySelectorAll('.custom-actions-layout-choice [data-choice-preview]')]
					.map((button) => button.dataset.choicePreview),
			};
		})()`);
		assert.ok(available.count > 0);
		assert.deepEqual(available.withoutIcons, []);
		assert.equal(available.defaultLayout, 'grid');
		assert.deepEqual(available.layoutPreviews, ['single', 'grid']);

		await clickControl('[data-custom-action-add="brushTool"]');
		await clickControl('[data-custom-action-add="pencilTool"]');
		await saveManager();
		assert.deepEqual(await readToolbarActions(), ['brushTool', 'pencilTool']);
		assert.equal(
			await session.evaluate('document.querySelector("#custom-actions-toolbar").dataset.layout'),
			'grid',
		);
		const readCustomActionsAlignment = () => session.evaluate(`(() => {
			const row = document.querySelector('.custom-actions-ribbon-row');
			const toolbar = document.querySelector('#custom-actions-toolbar');
			const firstAction = toolbar.querySelector('[data-custom-action-id]');
			const rowBounds = row.getBoundingClientRect();
			const toolbarBounds = toolbar.getBoundingClientRect();
			const firstActionBounds = firstAction.getBoundingClientRect();
			const isRtl = getComputedStyle(row).direction === 'rtl';
			return {
				alignSelf: getComputedStyle(row).alignSelf,
				justifyContent: getComputedStyle(row).justifyContent,
				inlineStartOffset: isRtl
					? rowBounds.right - toolbarBounds.right
					: toolbarBounds.left - rowBounds.left,
				firstActionInlineStartOffset: isRtl
					? rowBounds.right - firstActionBounds.right
					: firstActionBounds.left - rowBounds.left,
			};
		})()`);
		const originalDirection = await session.evaluate(
			'getComputedStyle(document.documentElement).direction',
		);
		const customActionsAlignment = await readCustomActionsAlignment();
		assert.equal(customActionsAlignment.alignSelf, 'stretch');
		assert.equal(customActionsAlignment.justifyContent, 'flex-start');
		assert.ok(
			Math.abs(customActionsAlignment.inlineStartOffset) < 1,
			'Custom Action icons align to the ribbon group inline start',
		);
		assert.ok(
			Math.abs(customActionsAlignment.firstActionInlineStartOffset) < 1,
			'The first Custom Action aligns to the ribbon group inline start',
		);
		const alternateDirection = originalDirection === 'rtl' ? 'ltr' : 'rtl';
		await session.evaluate(
			`document.documentElement.dir = ${JSON.stringify(alternateDirection)}`,
		);
		const alternateAlignment = await readCustomActionsAlignment();
		assert.ok(
			Math.abs(alternateAlignment.inlineStartOffset) < 1,
			'Custom Action icons align to the inline start in LTR and RTL',
		);
		assert.ok(
			Math.abs(alternateAlignment.firstActionInlineStartOffset) < 1,
			'The first Custom Action aligns to inline start in both directions',
		);
		await session.evaluate(
			`document.documentElement.dir = ${JSON.stringify(originalDirection)}`,
		);

		await openManager();
		await clickControl('.custom-actions-display-choice [data-choice="icons"]');
		await clickControl('[data-custom-action-add="crop"]');
		await clickControl('[data-custom-action-add="removeBackground"]');
		await saveManager();
		const iconMode = await session.evaluate(`(() => {
			const toolbar = document.querySelector('#custom-actions-toolbar');
			return {
				display: toolbar.dataset.display,
				labels: toolbar.querySelectorAll('.custom-action-label').length,
				cropDisabled: toolbar.querySelector('[data-custom-action-id="crop"]')?.disabled,
				backgroundEnabled: !toolbar.querySelector('[data-custom-action-id="removeBackground"]')?.disabled,
			};
		})()`);
		assert.equal(iconMode.display, 'icons');
		assert.equal(iconMode.labels, 0);
		assert.equal(iconMode.cropDisabled, true);
		assert.equal(iconMode.backgroundEnabled, true);
		const iconSize = await session.evaluate(`(() => {
			const bounds = document.querySelector('#custom-actions-toolbar [data-custom-action-id="crop"]').getBoundingClientRect();
			return { width: bounds.width, height: bounds.height };
		})()`);
		assert.deepEqual(iconSize, { width: 24, height: 24 });

		await rightClickEvenIfDisabled('#custom-actions-toolbar [data-custom-action-id="crop"]');
		await session.waitForFunction(
			'document.querySelector("#custom-actions-context-menu")?.classList.contains("open") === true',
		);
		assert.match(
			await session.evaluate('document.querySelector("#custom-actions-context-label").textContent'),
			/Remove.*Crop|Crop.*Remove/i,
		);
		await clickControl('#custom-actions-context-manage');
		await session.waitForFunction('document.querySelector("#custom-actions-dialog")?.open === true');
		assert.equal(
			await session.evaluate('document.querySelector("#custom-actions-context-menu")?.classList.contains("open") === true'),
			false,
		);
		await clickControl('#custom-actions-cancel');
		await session.waitForFunction('document.querySelector("#custom-actions-dialog")?.open === false');

		await openManager();
		await clickControl('[data-custom-action-add="crop"]');
		await clickControl('[data-custom-action-add="removeBackground"]');
		await clickControl('.custom-actions-display-choice [data-choice="labels"]');
		await saveManager();
		assert.deepEqual(await readToolbarActions(), ['brushTool', 'pencilTool']);
	});

	await step('Add with a right-click menu and a drag from the Pan tool', async () => {
		await rightClickControl('#btn-new');
		await session.waitForFunction(
			'document.querySelector("#custom-actions-context-menu")?.classList.contains("open") === true',
		);
		assert.equal(await session.evaluate(
			'document.querySelector("#btn-new")?.getAttribute("data-custom-action-context-active")',
		), 'true');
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
		assert.equal(await session.evaluate(
			'document.querySelector("#btn-new")?.hasAttribute("data-custom-action-context-active")',
		), false);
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
		assert.equal(await session.evaluate(
			'document.querySelector(".tools-menu")?.classList.contains("open") === true',
		), true);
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
		assert.equal(await session.evaluate(
			'document.querySelector(".tools-menu")?.classList.contains("open") === true',
		), true);

		await rightClickControl('.tools-menu.open .tool-menu-item[data-tool="pan"]');
		await session.waitForFunction(
			'document.querySelector("#custom-actions-context-menu")?.classList.contains("open") === true',
		);
		await clickControl('#custom-actions-context-toggle');
		await session.waitForFunction(
			'document.querySelector("#custom-actions-toolbar [data-custom-action-id=\\"panTool\\"]") !== null',
		);
		assert.equal(await session.evaluate(
			'document.querySelector(".tools-menu")?.classList.contains("open") === true',
		), true);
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

		const ribbonDragBounds = await session.evaluate(`(() => {
			const handle = document.querySelector('[data-ribbon-drag-handle][data-ribbon-group-key="custom-actions"]');
			const target = document.querySelector('#ribbon > [data-ribbon-key="extras"]');
			handle.scrollIntoView({ block: 'center', inline: 'center' });
			const source = handle.getBoundingClientRect();
			const destination = target.getBoundingClientRect();
			return {
				fromX: source.left + source.width / 2,
				fromY: source.top + source.height / 2,
				toX: destination.left + 4,
				toY: destination.top + destination.height / 2,
			};
		})()`);
		await session.mouseDrag(ribbonDragBounds);
		await session.waitForFunction(`(() => {
			const order = Array.from(document.querySelectorAll('#ribbon > .ribbon-group[data-ribbon-key]'))
				.sort((left, right) => Number(left.dataset.ribbonOrder) - Number(right.dataset.ribbonOrder))
				.map((group) => group.dataset.ribbonKey);
			return order.indexOf('custom-actions') < order.indexOf('extras');
		})()`);

	});

	await step('Verify two-per-line and one-per-line layouts on left and right ribbons', async () => {
		await clickControl('#btn-settings');
		await session.waitForFunction('document.querySelector("#settings-dialog")?.open === true');
		await clickControl('[data-settings-tab="ribbon"]');
		assert.equal(await session.evaluate('document.querySelector("#ribbon-position-label")?.textContent'), 'Position');

		for (const position of ['top', 'left', 'right', 'bottom']) {
			await checkRibbonLayout(position, 'grid');
			assert.equal(
				await session.evaluate(
					'getComputedStyle(document.querySelector(".ribbon-group-history")).flexDirection',
				),
				'column',
			);
			assert.equal(
				await session.evaluate(
					'document.querySelector(".history-ribbon-row").parentElement === document.querySelector(".ribbon-group-history")',
				),
				true,
			);
			assert.equal(
				await session.evaluate(
					'getComputedStyle(document.querySelector(".history-ribbon-row")).flexDirection',
				),
				'row',
			);
		}
		await clickControl('#ribbon-settings-list [data-tag="ribbon-group-tab-custom-actions"]');
		await session.waitForFunction(
			'getComputedStyle(document.querySelector("#right-sidebar")).display === "flex"',
		);
		assert.equal(await session.evaluate(
			'document.querySelector("#custom-actions-dialog")?.open === true',
		), false);
		await clickControl('#settings-close');
		await session.waitForFunction('document.querySelector("#settings-dialog")?.open === false');
		await clickControl('#sidebar-close');
		await session.waitForFunction(
			'getComputedStyle(document.querySelector("#right-sidebar")).display === "none"',
		);
		await clickControl('#btn-settings');
		await session.waitForFunction('document.querySelector("#settings-dialog")?.open === true');
		await clickControl('[data-settings-tab="ribbon"]');
		const beforeOrder = await ribbonGroupOrder();
		await session.evaluate(`document.querySelector(
			'#ribbon-settings-list [data-ribbon-group-key="custom-actions"][data-ribbon-order-control="up"]',
		)?.focus()`);
		await session.waitForFunction(
			'document.activeElement?.dataset.ribbonOrderControl === "up"',
		);
		await session.send('Input.dispatchKeyEvent', {
			type: 'keyDown',
			key: 'Enter',
			code: 'Enter',
			text: '\r',
			windowsVirtualKeyCode: 13,
		});
		await session.send('Input.dispatchKeyEvent', {
			type: 'keyUp',
			key: 'Enter',
			code: 'Enter',
			windowsVirtualKeyCode: 13,
		});
		expectedRibbonGroupOrder = await ribbonGroupOrder();
		assert.equal(
			expectedRibbonGroupOrder.indexOf('custom-actions'),
			beforeOrder.indexOf('custom-actions') - 1,
		);

		await clickControl('#settings-close');
		await session.waitForFunction('document.querySelector("#settings-dialog")?.open === false');
		await session.waitForFunction(
			'getComputedStyle(document.querySelector("#right-sidebar")).display === "none"',
		);

		await clickControl('#ribbon .ribbon-group-custom-actions .ribbon-group-title [data-i18n="ui.custom"]');
		await session.waitForFunction(
			'getComputedStyle(document.querySelector("#right-sidebar")).display === "flex"'
				+ ' && document.querySelector("[data-tag=\\"sidebar-custom-actions-manage\\"]") !== null',
		);
		await clickControl('[data-tag="sidebar-custom-actions-manage"]');
		await session.waitForFunction('document.querySelector("#custom-actions-dialog")?.open === true');
		await clickControl('#custom-actions-cancel');
		await session.waitForFunction('document.querySelector("#custom-actions-dialog")?.open === false');
		await clickControl('#sidebar-close');

		await openManager();
		await clickControl('.custom-actions-layout-choice [data-choice="single"]');
		await saveManager();
		assert.equal(
			await session.evaluate('document.querySelector("#custom-actions-toolbar").dataset.layout'),
			'single',
		);

		await clickControl('#btn-settings');
		await session.waitForFunction('document.querySelector("#settings-dialog")?.open === true');
		await clickControl('[data-settings-tab="ribbon"]');
		await session.waitForFunction(
			'document.querySelector("#ribbon-settings-list .ribbon-setting-details .dialog-arrow-icon-corner") !== null',
		);
		for (const position of ['top', 'left', 'right', 'bottom']) {
			await checkRibbonLayout(position, 'single');
		}
		await clickControl('#settings-close');
		await session.waitForFunction('document.querySelector("#settings-dialog")?.open === false');

		const historyDragBounds = await session.evaluate(`(() => {
			const handle = document.querySelector('[data-ribbon-drag-handle][data-ribbon-group-key="history"]');
			const target = document.querySelector('#ribbon > [data-ribbon-key="extras"]');
			handle.scrollIntoView({ block: 'center', inline: 'center' });
			const source = handle.getBoundingClientRect();
			const destination = target.getBoundingClientRect();
			return {
				fromX: source.left + source.width / 2,
				fromY: source.top + source.height / 2,
				toX: destination.left + 4,
				toY: destination.top + destination.height / 2,
			};
		})()`);
		await session.mouseDrag(historyDragBounds);
		await session.waitForFunction(`(() => {
			const order = Array.from(document.querySelectorAll('#ribbon > .ribbon-group[data-ribbon-key]'))
				.sort((left, right) => Number(left.dataset.ribbonOrder) - Number(right.dataset.ribbonOrder))
				.map((group) => group.dataset.ribbonKey);
			return order.indexOf('history') < order.indexOf('extras');
		})()`);
		expectedRibbonGroupOrder = await ribbonGroupOrder();
	});

	await step('Reload and verify the saved actions and layout', async () => {
		await browser.reload();
		await browser.waitForApplication(
			'window.__paintLocalTestReady === true && document.querySelector("#paint-canvas")?.width > 0'
				+ ' && document.querySelector("#ribbon")?.classList.contains("ribbon-loading") === false',
		);
		await browser.evaluate('new Promise((resolve) => requestAnimationFrame(() => resolve(true)))');
		assert.deepEqual(await readToolbarActions(), ['pencilTool', 'newFile', 'panTool']);
		assert.deepEqual(await ribbonGroupOrder(), expectedRibbonGroupOrder);
		assert.equal(
			await session.evaluate('document.querySelector("#custom-actions-toolbar").dataset.layout'),
			'single',
		);
	});

	await step('Choose a selection mode and open an individual quick adjustment', async () => {
		await clickControl('#btn-image-more');
		await session.waitForFunction(
			'document.querySelector("#btn-image-more")?.closest(".action-menu")?.classList.contains("open") === true',
		);
		await hoverControl('[data-tag="image-selection-trigger"]');
		const selectionLayout = await session.evaluate(`(() => {
			const rectangle = document.querySelector('#btn-select-rectangle').getBoundingClientRect();
			const free = document.querySelector('#btn-select-lasso').getBoundingClientRect();
			return {
				sameRow: Math.abs(rectangle.top - free.top) < 2,
				groupWidth: document.querySelector('.selection-mode-group').getBoundingClientRect().width,
				left: rectangle.left,
				right: free.right,
			};
		})()`);
		assert.equal(selectionLayout.sameRow, true);
		assert.ok(selectionLayout.groupWidth > 0);
		assert.ok(selectionLayout.right > selectionLayout.left);
		await clickControl('#btn-select-lasso');
		await session.waitForFunction(
			'document.querySelector("#btn-select-lasso")?.getAttribute("aria-checked") === "true"',
		);

		await clickControl('#btn-image-more');
		await hoverControl('[data-tag="image-selection-trigger"]');
		await clickControl('#btn-select-rectangle');
		await session.waitForFunction(
			'document.querySelector("#btn-select-rectangle")?.getAttribute("aria-checked") === "true"',
		);

		await clickControl('#btn-image-more');
		await hoverControl('[data-tag="image-quick-adjustments-trigger"]');
		await clickControl('[data-tag="ribbon-image-open-adjustment-brightness"]');
		await session.waitForFunction('document.querySelector("#adjustments-dialog")?.open === true');
		assert.deepEqual(await session.evaluate(`(() => ({
			selectedId: document.querySelector('#adjustment-select-native')?.value,
			visibleLabel: document.querySelector('#adjustment-select[role="combobox"]')?.textContent.trim(),
		}))()`), {
			selectedId: 'brightness',
			visibleLabel: 'Brightness',
		});
		await clickControl('#adjustment-cancel');
		await session.waitForFunction('document.querySelector("#adjustments-dialog")?.open === false');
	});
});
