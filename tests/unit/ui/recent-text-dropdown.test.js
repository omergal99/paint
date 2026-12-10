import assert from 'node:assert/strict';
import test from 'node:test';

import { createRecentTextDropdown } from '../../../js/ui/RecentTextDropdown.js';

class FakeElement {
	constructor(tagName) {
		this.tagName = tagName;
		// Real DOM elements expose id as '' when unset; keep the fake aligned.
		this.id = '';
		this.children = [];
		this.attributes = new Map();
		this.listeners = new Map();
		this.style = { left: '', right: '', top: '', visibility: '' };
		this.textContent = '';
		this.title = '';
		this.disabled = false;
		this.dataset = {};
		const classes = new Set();
		this.classList = {
			add: (...names) => names.forEach((name) => classes.add(name)),
			remove: (...names) => names.forEach((name) => classes.delete(name)),
			toggle: (name, force = !classes.has(name)) => {
				if (force) classes.add(name);
				else classes.delete(name);
				return force;
			},
			contains: (name) => classes.has(name),
		};
	}

	append(...nodes) { nodes.forEach((node) => { this.children.push(node); node.parentNode = this; }); }
	contains(node) { return node === this || this.children.some((child) => child.contains?.(node) || child === node); }
	closest(selector) {
		let node = this;
		while (node) {
			if (selector === '.persistent-dropdown-option' && node.className === 'persistent-dropdown-option') return node;
			node = node.parentNode;
		}
		return null;
	}
	appendChild(node) { this.append(node); return node; }
	replaceChildren(...nodes) { this.children.forEach((node) => { node.parentNode = null; }); this.children = []; this.append(...nodes); }
	setAttribute(name, value) { this.attributes.set(name, value); }
	getAttribute(name) { return this.attributes.get(name) ?? null; }
	removeAttribute(name) { this.attributes.delete(name); }
	addEventListener(name, listener) { this.listeners.set(name, listener); }
	removeEventListener(name) { this.listeners.delete(name); }
	dispatch(name, details = {}) { this.listeners.get(name)?.({ target: this, preventDefault() {}, ...details }); }
	dispatchEvent(event) { this.dispatch(event.type); }
	focus() { this.focused = true; }
	getBoundingClientRect() {
		return this.bounds || { left: 0, right: 0, top: 0, bottom: 0, width: 0, height: 0 };
	}
	scrollIntoView() {}
	remove() { this.removed = true; }
}

class FakeSelect extends FakeElement {
	constructor() {
		super('select');
		this._value = '';
	}
	get options() { return this.children; }
	get value() { return this._value; }
	set value(value) {
		this._value = this.children.some((option) => option.value === value) ? value : '';
	}
}

const createDocument = () => {
	const listeners = new Map();
	const viewListeners = new Map();
	const viewEvents = [];
	const view = {
		Event: class { constructor(type) { this.type = type; } },
		innerWidth: 390,
		innerHeight: 700,
		addEventListener(type, listener, options) {
			viewEvents.push({ action: 'add', type, listener, options });
			viewListeners.set(type, listener);
		},
		removeEventListener(type, listener, options) {
			viewEvents.push({ action: 'remove', type, listener, options });
			viewListeners.delete(type);
		},
		dispatch(type) { viewListeners.get(type)?.({ type }); },
	};
	return {
		createElement: (tagName) => tagName === 'select' ? new FakeSelect() : new FakeElement(tagName),
		defaultView: view,
		viewEvents,
		addEventListener: (type, listener) => listeners.set(type, listener),
		removeEventListener: (type) => listeners.delete(type),
		dispatch: (type, details = {}) => listeners.get(type)?.({ target: null, ...details }),
	};
};

test('recent-text dropdown retains names and titles for full text in custom options', () => {
	const selected = [];
	const documentRef = createDocument();
	const leadingContent = documentRef.createElement('div');
	const dropdown = createRecentTextDropdown({
		documentRef,
		label: 'Restore recent text',
		labelId: 'text-history-label',
		leadingContent,
		onSelect: (entry) => selected.push(entry),
	});
	const control = dropdown.control;
	const select = control.source;
	const root = dropdown.element;
	const entry = {
		id: 'entry-1',
		text: 'A very long recent text value that exceeds the preview limit so the option preview is truncated while its title keeps all of the original content.',
	};

	dropdown.setEntries([entry]);
	assert.equal(root.tagName, 'div');
	assert.equal(root.id, 'text-history-select', 'the composite wrapper owns the history id');
	assert.equal(control.popup.parentNode, root, 'the popup is nested inside the dropdown wrapper');
	assert.equal(control.popup.id, 'text-history-select-options');
	assert.equal(control.popup.dataset.tag, 'text-history-select-options');
	assert.equal(control.popup.children[0].children[0], leadingContent, 'management controls lead the popup content');
	assert.equal(control.trigger.id, 'text-history-select-trigger', 'the trigger has a unique id');
	assert.equal(control.listbox.id, 'text-history-select-listbox');
	assert.equal(control.popup.children[1], control.listbox, 'the choices follow the non-option controls');
	assert.equal(root.getAttribute('name'), 'textHistorySelect');
	assert.equal(control.trigger.getAttribute('aria-labelledby'), 'text-history-label');
	assert.equal(control.trigger.getAttribute('aria-controls'), 'text-history-select-listbox');
	assert.equal(control.title, 'Restore recent text');
	assert.equal(control.listbox.children[0].title, entry.text);
	assert.match(control.listbox.children[0].textContent, /…$/);
	assert.equal(control.listbox.listeners.size, 1, 'the listbox owns one delegated option listener');
	assert.equal(control.listbox.children[0].listeners.size, 0, 'rendered options own no click listeners');

	control.setValue(entry.id);
	assert.equal(control.title, entry.text);
	assert.deepEqual(selected, [entry]);

	dropdown.setEntries([entry, { id: 'entry-2', text: 'Another entry' }]);
	assert.equal(select.value, entry.id, 'rerendering entries preserves the active choice');
	assert.equal(control.title, entry.text);
	control.trigger.dispatch('click');
	assert.equal(control.popup.hidden, false);
	const anotherEntry = { id: 'entry-2', text: 'Another entry' };
	dropdown.setEntries([entry, anotherEntry]);
	control.listbox.dispatch('click', { target: control.listbox.children[1] });
	assert.deepEqual(selected.at(-1), anotherEntry, 'delegated clicks select the current rendered option');
	assert.equal(control.popup.hidden, true);
	assert.equal(control.trigger.focused, true);
	control.trigger.dispatch('click');
	control.trigger.dispatch('blur');
	assert.equal(control.popup.hidden, false, 'focus loss does not collapse the options');
	control.trigger.dispatch('keydown', { key: 'Escape' });
	assert.equal(control.popup.hidden, true, 'Escape is an explicit close action');
	control.trigger.dispatch('click');
	documentRef.dispatch('pointerdown', { target: new FakeElement('button') });
	assert.equal(control.popup.hidden, true, 'an outside pointer press closes the dropdown');
	dropdown.destroy();
	assert.equal(control.listbox.listeners.size, 0, 'destroy removes the delegated option listener');
	assert.equal(root.removed, true);
});

test('empty recent-text history remains clickable and announces its empty state', () => {
	const dropdown = createRecentTextDropdown({
		documentRef: createDocument(),
		label: 'Restore recent text',
	});
	const control = dropdown.control;

	dropdown.setEntries([]);
	assert.equal(control.disabled, false);
	assert.equal(dropdown.emptyMessage.hidden, false);
	control.trigger.dispatch('click');
	assert.equal(control.popup.hidden, false, 'the empty dropdown can still be opened');
	dropdown.setEntries([{ id: 'entry-1', text: 'Earlier text' }]);
	assert.equal(control.disabled, false);
	assert.equal(dropdown.emptyMessage.hidden, true);
	assert.equal(control.title, 'Restore recent text');
	dropdown.destroy();
});

test('persistent dropdown repositions on nested viewport scroll and removes its capture listener', () => {
	const documentRef = createDocument();
	const dropdown = createRecentTextDropdown({
		documentRef,
		label: 'Restore recent text',
	});
	const { trigger, popup } = dropdown.control;
	trigger.bounds = { left: 50, right: 100, top: 40, bottom: 60, width: 50, height: 20 };
	popup.bounds = { left: 0, right: 280, top: 0, bottom: 100, width: 280, height: 100 };
	trigger.dispatch('click');
	assert.equal(popup.style.left, '50px');
	trigger.bounds = { left: 250, right: 300, top: 40, bottom: 60, width: 50, height: 20 };
	documentRef.defaultView.dispatch('scroll');
	assert.equal(popup.style.left, '102px', 'capture listener re-clamps after a nested scroll');

	const registration = documentRef.viewEvents.find(({ action, type }) => action === 'add' && type === 'scroll');
	assert.equal(registration.options, true, 'scroll capture observes nested scroll containers');
	dropdown.destroy();
	const removal = documentRef.viewEvents.find(({ action, type }) => action === 'remove' && type === 'scroll');
	assert.equal(removal.listener, registration.listener);
	assert.equal(removal.options, true);
});

test('recent-text search filters actual entries without adding a placeholder option', () => {
	const dropdown = createRecentTextDropdown({
		documentRef: createDocument(),
		label: 'Restore recent text',
	});

	dropdown.setEntries([
		{ id: 'one', text: 'Warm sunset' },
		{ id: 'two', text: 'Blue ocean' },
	]);
	assert.equal(dropdown.control.source.options.length, 2);
	const matches = dropdown.setQuery('sun');
	assert.deepEqual(matches.map((option) => option.textContent), ['Warm sunset']);
	assert.equal(matches[0].classList.contains('dialog-search-match'), true);
	assert.equal(dropdown.control.source.options.length, 1);
	assert.deepEqual(dropdown.setQuery('missing'), []);
	assert.equal(dropdown.control.source.options.length, 0);
	dropdown.destroy();
});

test('opening a persistent dropdown closes the previously open dropdown', () => {
	const first = createRecentTextDropdown({
		documentRef: createDocument(),
		label: 'First',
		placeholder: 'First',
	});
	const second = createRecentTextDropdown({
		documentRef: createDocument(),
		label: 'Second',
		placeholder: 'Second',
	});
	first.setEntries([{ id: 'one', text: 'One' }]);
	second.setEntries([{ id: 'two', text: 'Two' }]);
	first.control.trigger.dispatch('click');
	assert.equal(first.control.popup.hidden, false);
	second.control.trigger.dispatch('click');
	assert.equal(first.control.popup.hidden, true);
	assert.equal(second.control.popup.hidden, false);
	first.destroy();
	second.destroy();
});
