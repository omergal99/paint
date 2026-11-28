import assert from 'node:assert/strict';
import test from 'node:test';
import { createRibbonGroupVisibilityController } from '../../../js/app/ribbonGroupVisibility.js';

const createClassList = (...names) => {
	const values = new Set(names);
	return {
		contains: (name) => values.has(name),
	};
};

const createFixture = ({ persisted = true } = {}) => {
	let state = {
		customActions: [],
		ribbonVisibility: { 'custom-actions': false },
	};
	const events = [];
	const title = { classList: createClassList('ribbon-group-title'), hidden: false, style: {} };
	const content = { classList: createClassList(), hidden: false, style: {} };
	const fileInput = { id: 'file-input', classList: createClassList(), hidden: false, style: {} };
	const separator = { classList: createClassList('separator'), style: {} };
	const group = {
		dataset: { ribbonKey: 'custom-actions' },
		children: [title, content, fileInput],
		nextElementSibling: separator,
		hidden: false,
	};
	const documentRef = {
		querySelectorAll: () => [group],
		documentElement: {
			dispatchEvent: (event) => events.push(event),
		},
		defaultView: {
			CustomEvent: class {
				constructor(type, init) {
					this.type = type;
					this.detail = init.detail;
				}
			},
		},
	};
	const settingsStore = {
		get: () => structuredClone(state),
		set: (patch) => {
			state = { ...state, ...patch };
			return { persisted };
		},
		replace: (value) => {
			state = structuredClone(value);
			return { persisted: true };
		},
	};
	const failures = [];
	const controller = createRibbonGroupVisibilityController({
		settingsStore,
		documentRef,
		onPersistenceFailure: () => failures.push('failed'),
	});

	return {
		controller,
		content,
		documentRef,
		events,
		failures,
		fileInput,
		group,
		separator,
		state: () => state,
	};
};

test('ribbon group visibility persists with related settings and updates the matching controls event', () => {
	const fixture = createFixture();

	assert.equal(fixture.controller.setVisibility({
		groupKey: 'custom-actions',
		visible: true,
		settingsPatch: { customActions: ['resizeCanvas'] },
	}), true);
	assert.deepEqual(fixture.state(), {
		customActions: ['resizeCanvas'],
		ribbonVisibility: { 'custom-actions': true },
	});
	assert.equal(fixture.group.hidden, false);
	assert.equal(fixture.content.hidden, false);
	assert.equal(fixture.content.style.display, '');
	assert.equal(fixture.fileInput.hidden, false);
	assert.equal(fixture.separator.style.display, '');
	assert.deepEqual(fixture.events.map(({ type, detail }) => ({ type, detail })), [{
		type: 'paint:ribbon-group-visibility-change',
		detail: { groupKey: 'custom-actions', visible: true },
	}]);
	assert.deepEqual(fixture.failures, []);
});

test('failed visibility persistence rolls back state without changing the ribbon', () => {
	const fixture = createFixture({ persisted: false });

	assert.equal(fixture.controller.setVisibility({
		groupKey: 'custom-actions',
		visible: true,
		settingsPatch: { customActions: ['resizeCanvas'] },
	}), false);
	assert.deepEqual(fixture.state(), {
		customActions: [],
		ribbonVisibility: { 'custom-actions': false },
	});
	assert.equal(fixture.group.hidden, false);
	assert.equal(fixture.content.hidden, false);
	assert.equal(fixture.separator.style.display, undefined);
	assert.equal(fixture.events.length, 0);
	assert.deepEqual(fixture.failures, ['failed']);
});
