import assert from 'node:assert/strict';
import test from 'node:test';
import { createSettingsContextMenu } from '../../../js/ui/SettingsContextMenu.js';

const makeNode = (rect) => {
	const listeners = new Map();
	const node = {
		dataset: {},
		attributes: new Map(),
		classList: { contains: () => false },
		focused: 0,
		addEventListener(type, listener) {
			const handlers = listeners.get(type) || new Set();
			handlers.add(listener);
			listeners.set(type, handlers);
		},
		removeEventListener(type, listener) {
			listeners.get(type)?.delete(listener);
		},
		dispatch(type, event = {}) {
			event.target ||= node;
			event.currentTarget = node;
			event.preventDefault ||= () => { event.defaultPrevented = true; };
			event.stopPropagation ||= () => { event.propagationStopped = true; };
			[...(listeners.get(type) || [])].forEach((listener) => listener(event));
			return event;
		},
		focus() { node.focused += 1; },
		setAttribute(name, value) { node.attributes.set(name, value); },
		getAttribute(name) { return node.attributes.get(name) ?? null; },
		closest(selector) {
			return selector === '[data-settings-context-action]' && node.dataset.settingsContextAction
				? node
				: null;
		},
		getBoundingClientRect: () => rect,
		contains(target) { return target === node || target === node.menuItem; },
		querySelector(selector) {
			return selector.includes('[role="menuitem"]') ? node.menuItem : null;
		},
	};
	return node;
};

const createNode = ({ rect = { left: 10, right: 50, top: 20, bottom: 40 } } = {}) => {
	const node = makeNode(rect);
	node.menuItem = makeNode(rect);
	return { node, menuItem: node.menuItem };
};

const createDocument = () => {
	const listeners = new Map();
	return {
		activeElement: null,
		addEventListener(type, listener) {
			const handlers = listeners.get(type) || new Set();
			handlers.add(listener);
			listeners.set(type, handlers);
		},
		removeEventListener(type, listener) { listeners.get(type)?.delete(listener); },
		dispatch(type, event) {
			[...(listeners.get(type) || [])].forEach((listener) => listener(event));
		},
	};
};

test('right-click opens the shared menu and choosing Settings preserves its trigger', () => {
	const { node: target } = createNode();
	const { node: menu, menuItem } = createNode();
	menuItem.dataset.settingsContextAction = 'settings';
	const documentRef = createDocument();
	const opened = [];
	const selected = [];
	const controller = createSettingsContextMenu({
		bindings: [{ target, menu }],
		openMenuAt: (...args) => opened.push(args),
		onSelect: (selection) => selected.push(selection),
		documentRef,
	});
	const event = target.dispatch('contextmenu', { clientX: 120, clientY: 80 });

	assert.equal(event.defaultPrevented, true);
	assert.deepEqual(opened, [[menu, { x: 120, y: 80 }]]);
	assert.equal(menuItem.focused, 1);
	menu.dispatch('click', { target: menuItem });
	assert.deepEqual(selected, [{ action: 'settings', trigger: target }]);

	controller.destroy();
	target.dispatch('contextmenu', { clientX: 1, clientY: 1 });
	assert.equal(opened.length, 1);
});

test('Shift+F10 opens the menu at the focused trigger and Escape restores focus', () => {
	const { node: target } = createNode();
	const { node: menu, menuItem } = createNode();
	const documentRef = createDocument();
	const opened = [];
	let closed = 0;
	const controller = createSettingsContextMenu({
		bindings: [{ target, menu }],
		openMenuAt: (...args) => {
			opened.push(args);
			menu.classList.contains = () => true;
		},
		closeMenus: () => { closed += 1; menu.classList.contains = () => false; },
		documentRef,
	});
	target.dispatch('keydown', { key: 'F10', shiftKey: true });
	menu.dispatch('keydown', { key: 'Escape' });

	assert.deepEqual(opened, [[menu, { x: 10, y: 40 }]]);
	assert.equal(closed, 1);
	assert.equal(target.focused, 1);
	controller.destroy();
});

test('header, footer, and dialog bindings use separate scopes', () => {
	const { node: header } = createNode();
	const { node: footer } = createNode();
	const { node: settingsMenu, menuItem: settingsItem } = createNode();
	const { node: footerMenu, menuItem: footerItem } = createNode();
	settingsItem.dataset.settingsContextAction = 'settings';
	footerItem.dataset.settingsContextAction = 'footer';
	const documentRef = createDocument();
	const opened = [];
	const selected = [];
	const controller = createSettingsContextMenu({
		bindings: [
			{ target: header, menu: settingsMenu },
			{ target: footer, menu: footerMenu },
		],
		openMenuAt: (...args) => opened.push(args),
		onSelect: (selection) => selected.push(selection),
		documentRef,
	});

	header.dispatch('contextmenu', { clientX: 30, clientY: 20 });
	settingsMenu.dispatch('click', { target: settingsItem });
	footer.dispatch('contextmenu', { clientX: 40, clientY: 50 });
	footerMenu.dispatch('click', { target: footerItem });

	assert.deepEqual(opened, [
		[settingsMenu, { x: 30, y: 20 }],
		[footerMenu, { x: 40, y: 50 }],
	]);
	assert.deepEqual(selected, [
		{ action: 'settings', trigger: header },
		{ action: 'footer', trigger: footer },
	]);
	controller.destroy();
});

test('context-menu binding does not override context menus inside dialogs', () => {
	const { node: footer } = createNode();
	const { node: footerMenu, menuItem } = createNode();
	menuItem.dataset.settingsContextAction = 'footer';
	const documentRef = createDocument();
	const opened = [];
	const dialog = makeNode({ left: 0, right: 100, top: 0, bottom: 100 });
	dialog.closest = (selector) => selector.includes('dialog') ? dialog : null;
	const header = makeNode({ left: 10, right: 90, top: 10, bottom: 30 });
	header.closest = (selector) => (
		selector.includes('dialog') ? dialog
			: null
	);
	const controller = createSettingsContextMenu({
		bindings: [{ target: header, menu: footerMenu }],
		openMenuAt: (...args) => opened.push(args),
		documentRef,
	});

	header.dispatch('contextmenu', { clientX: 20, clientY: 20 });

	assert.equal(opened.length, 0);
	controller.destroy();
});

test('a scoped settings context menu opens only on its matched target', () => {
	const { node: ribbon } = createNode();
	const { node: menu } = createNode();
	const handle = {};
	const opened = [];
	const controller = createSettingsContextMenu({
		bindings: [{
			target: ribbon,
			menu,
			matches: (target) => target === handle,
		}],
		openMenuAt: (...args) => opened.push(args),
		documentRef: createDocument(),
	});

	const unrelated = ribbon.dispatch('contextmenu', { target: {}, clientX: 2, clientY: 3 });
	const matched = ribbon.dispatch('contextmenu', { target: handle, clientX: 4, clientY: 5 });
	assert.equal(unrelated.defaultPrevented, undefined);
	assert.equal(matched.defaultPrevented, true);
	assert.equal(opened.length, 1);
	assert.deepEqual(opened[0][1], { x: 4, y: 5 });
	controller.destroy();
});

test('menu triggers expose expanded state through open, selection, outside click, and Escape', () => {
	const { node: ribbon } = createNode();
	const { node: trigger } = createNode();
	const { node: menu, menuItem } = createNode();
	trigger.setAttribute('aria-haspopup', 'menu');
	trigger.closest = (selector) => selector === 'button' ? trigger : null;
	menuItem.dataset.settingsContextAction = 'ribbon-drag-settings';
	const documentRef = createDocument();
	const opened = [];
	let menuIsOpen = false;
	const controller = createSettingsContextMenu({
		bindings: [{
			target: ribbon,
			menu,
			matches: (target) => target === trigger,
		}],
		openMenuAt: (...args) => {
			opened.push(args);
			menuIsOpen = true;
		},
		closeMenus: () => { menuIsOpen = false; },
		documentRef,
	});

	const open = () => ribbon.dispatch('contextmenu', {
		target: trigger,
		clientX: 20,
		clientY: 30,
	});
	menu.classList.contains = () => menuIsOpen;

	open();
	assert.equal(trigger.getAttribute('aria-expanded'), 'true');
	documentRef.activeElement = menuItem;
	documentRef.dispatch('click', { target: {} });
	assert.equal(trigger.getAttribute('aria-expanded'), 'false');
	assert.equal(trigger.focused, 1);

	open();
	menu.dispatch('click', { target: menuItem });
	assert.equal(trigger.getAttribute('aria-expanded'), 'false');

	open();
	menu.dispatch('keydown', { key: 'Escape' });
	assert.equal(trigger.getAttribute('aria-expanded'), 'false');
	assert.equal(trigger.focused, 2);
	assert.equal(opened.length, 3);
	controller.destroy();
});
