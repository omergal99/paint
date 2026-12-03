import assert from 'node:assert/strict';
import test from 'node:test';
import { createGlobalShortcutController } from '../../../js/app/GlobalShortcutController.js';
import { createShortcutManager } from '../../../js/settings/ShortcutManager.js';

const createEventTarget = () => {
	let keydown = null;
	return {
		addEventListener(type, listener) {
			if (type === 'keydown') keydown = listener;
		},
		removeEventListener(type) {
			if (type === 'keydown') keydown = null;
		},
		dispatch(event) { keydown?.(event); },
	};
};

const createKeyEvent = (overrides = {}) => ({
	key: 'ArrowRight',
	code: 'ArrowRight',
	isComposing: false,
	defaultPrevented: false,
	preventDefault() { this.defaultPrevented = true; },
	stopPropagation() { this.stopped = true; },
	...overrides,
});

test('active selection arrow keys nudge from an ordinary focused toolbar button', () => {
	const eventTarget = createEventTarget();
	const actions = [];
	const controller = createGlobalShortcutController({
		commandRegistry: { has: () => true, execute: ({ action }) => actions.push(action) },
		shortcutManager: createShortcutManager(),
		eventTarget,
		documentRef: { activeElement: { tagName: 'BUTTON', closest: () => null } },
		getSelection: () => ({ w: 20, h: 12 }),
	});
	controller.bind();
	const event = createKeyEvent();
	eventTarget.dispatch(event);
	assert.deepEqual(actions, ['nudgeRight']);
	assert.equal(event.defaultPrevented, true);
	controller.destroy();
});

test('arrow keys remain native in dialogs, menus, and with no active selection', () => {
	for (const { selection, activeElement } of [
		{
			selection: { w: 20, h: 12 },
			activeElement: {
				tagName: 'BUTTON',
				closest: (selector) => selector.includes('[role="dialog"]') ? {} : null,
			},
		},
		{
			selection: null,
			activeElement: {
				tagName: 'BUTTON',
				closest: (selector) => selector.startsWith('button,') ? {} : null,
			},
		},
	]) {
		const eventTarget = createEventTarget();
		const actions = [];
		const controller = createGlobalShortcutController({
			commandRegistry: { has: () => true, execute: ({ action }) => actions.push(action) },
			shortcutManager: createShortcutManager(),
			eventTarget,
			documentRef: { activeElement },
			getSelection: () => selection,
		});
		controller.bind();
		const event = createKeyEvent();
		eventTarget.dispatch(event);
		assert.deepEqual(actions, []);
		assert.equal(event.defaultPrevented, false);
		controller.destroy();
	}
});
