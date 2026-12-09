import assert from 'node:assert/strict';
import test from 'node:test';
import { createSegmentedChoice } from '../../../js/ui/SegmentedChoice.js';

const createClassList = () => ({
	add() {},
	toggle() {},
});

test('segmented choices hide duplicate summaries and show selected custom inputs', () => {
	const oldDocument = globalThis.document;
	const buttons = [];
	const choiceLabel = { hidden: false, setAttribute() {} };
	const customInputs = { hidden: true };
	const selectedLabel = { textContent: '', setAttribute() {} };
	const rootAttributes = new Map();
	const selectAttributes = new Map();
	const root = {
		dataset: { customValue: 'custom' },
		setAttribute(name, value) { rootAttributes.set(name, value); },
		querySelector(selector) {
			if (selector === '[data-selected-label]') return selectedLabel;
			if (selector === '.choice-summary-label') return choiceLabel;
			if (selector === '[data-custom-inputs]') return customInputs;
			return null;
		},
		querySelectorAll() { return [...buttons]; },
		appendChild(button) { buttons.push(button); },
	};
	const options = [
		{ value: '5000', textContent: '5 seconds' },
		{ value: 'custom', textContent: 'Custom' },
	];
	const selectListeners = new Map();
	const select = {
		value: '5000',
		options,
		get selectedIndex() { return options.findIndex((option) => option.value === this.value); },
		classList: createClassList(),
		setAttribute(name, value) { selectAttributes.set(name, value); },
		getAttribute(name) { return selectAttributes.get(name) ?? null; },
		addEventListener(type, listener) { selectListeners.set(type, listener); },
		dispatchEvent(event) { selectListeners.get(event.type)?.(event); },
	};
	globalThis.document = {
		createElement: () => ({
			dataset: {},
			classList: { toggle() {} },
			setAttribute() {},
			addEventListener() {},
			remove() { buttons.splice(buttons.indexOf(this), 1); },
		}),
	};

	try {
		const choice = createSegmentedChoice({ root, select });
		assert.equal(selectAttributes.get('aria-hidden'), 'true');
		assert.equal(select.tabIndex, -1);
		assert.equal(rootAttributes.get('role'), 'group');
		assert.equal(choiceLabel.hidden, true);
		assert.equal(customInputs.hidden, true);
		select.value = 'custom';
		select.dispatchEvent(new Event('change'));
		assert.equal(choiceLabel.hidden, true);
		assert.equal(customInputs.hidden, false);
		select.value = '5000';
		choice.render();
		assert.equal(choiceLabel.hidden, true);
		assert.equal(customInputs.hidden, true);
	} finally {
		globalThis.document = oldDocument;
	}
});

test('segmented choices mirror disabled state from their native select', () => {
	const oldDocument = globalThis.document;
	const buttons = [];
	const rootAttributes = new Map();
	const root = {
		dataset: {},
		setAttribute(name, value) { rootAttributes.set(name, value); },
		querySelector() { return null; },
		querySelectorAll() { return [...buttons]; },
		appendChild(button) { buttons.push(button); },
	};
	const options = [
		{ value: 'interval', textContent: 'Timed interval' },
		{ value: 'actions10', textContent: 'Every 10 actions', disabled: true },
	];
	const select = {
		id: 'session-mode',
		value: 'interval',
		disabled: false,
		options,
		get selectedIndex() { return options.findIndex((option) => option.value === this.value); },
		classList: createClassList(),
		setAttribute() {},
		getAttribute() { return null; },
		addEventListener() {},
	};
	globalThis.document = {
		createElement: () => ({
			dataset: {},
			classList: { toggle() {} },
			setAttribute() {},
			addEventListener() {},
			remove() { buttons.splice(buttons.indexOf(this), 1); },
		}),
	};

	try {
		const choice = createSegmentedChoice({ root, select });
		assert.deepEqual(buttons.map((button) => button.disabled), [false, true]);
		select.disabled = true;
		choice.render();
		assert.deepEqual(buttons.map((button) => button.disabled), [true, true]);
		select.disabled = false;
		choice.render();
		assert.deepEqual(buttons.map((button) => button.disabled), [false, true]);
	} finally {
		globalThis.document = oldDocument;
	}
});

test('segmented choices expose their label once and hide the native mirror', () => {
	const oldDocument = globalThis.document;
	const buttons = [];
	const rootAttributes = new Map();
	const selectAttributes = new Map();
	const fieldLabel = { id: '', textContent: 'Session interval' };
	const root = {
		dataset: {},
		setAttribute(name, value) { rootAttributes.set(name, value); },
		querySelector() { return null; },
		querySelectorAll() { return [...buttons]; },
		appendChild(button) { buttons.push(button); },
	};
	const select = {
		id: 'session-interval',
		value: '10',
		options: [{ value: '10', textContent: '10 seconds' }],
		labels: [fieldLabel],
		classList: createClassList(),
		setAttribute(name, value) { selectAttributes.set(name, value); },
		getAttribute(name) { return selectAttributes.get(name) ?? null; },
		addEventListener() {},
	};
	Object.defineProperty(select, 'selectedIndex', { get: () => 0 });
	globalThis.document = {
		createElement: () => ({
			dataset: {},
			classList: { toggle() {} },
			setAttribute() {},
			addEventListener() {},
			remove() { buttons.splice(buttons.indexOf(this), 1); },
		}),
	};

	try {
		createSegmentedChoice({ root, select });
		assert.equal(selectAttributes.get('aria-hidden'), 'true');
		assert.equal(select.tabIndex, -1);
		assert.equal(rootAttributes.get('role'), 'group');
		assert.equal(rootAttributes.get('aria-labelledby'), fieldLabel.id);
		assert.match(fieldLabel.id, /^segmented-choice-label-/);
	} finally {
		globalThis.document = oldDocument;
	}
});
