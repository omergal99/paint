import assert from 'node:assert/strict';
import test from 'node:test';
import { DEFAULT_RIBBON_GROUP_ORDER } from '../../../js/core/constants.js';
import {
	applyRibbonGroupOrder,
	moveRibbonGroupOrder,
	normalizeRibbonGroupOrder,
	readRibbonGroupOrder,
} from '../../../js/app/ribbonGroupOrder.js';

test('default ribbon order places Extras before Custom Actions', () => {
	assert.ok(
		DEFAULT_RIBBON_GROUP_ORDER.indexOf('extras')
			< DEFAULT_RIBBON_GROUP_ORDER.indexOf('custom-actions'),
	);
});

test('ribbon group order normalization removes invalid/duplicate keys and preserves the remaining groups', () => {
	assert.deepEqual(
		normalizeRibbonGroupOrder(['colors', 'custom-actions', 'colors', 'invalid']),
		['colors', 'custom-actions', ...DEFAULT_RIBBON_GROUP_ORDER.filter(
			(key) => !['colors', 'custom-actions'].includes(key),
		)],
	);
});

test('drag order moves groups before or after a target without losing other groups', () => {
	const order = [...DEFAULT_RIBBON_GROUP_ORDER];
	assert.deepEqual(
		moveRibbonGroupOrder({ order, sourceKey: 'custom-actions', targetKey: 'extras', placement: 'before' }),
		order.map((key) => key === 'custom-actions' ? 'extras' : key === 'extras' ? 'custom-actions' : key),
	);
	assert.deepEqual(
		moveRibbonGroupOrder({ order, sourceKey: 'file', targetKey: 'history', placement: 'after' }),
		['clipboard', 'image', 'tools', 'shapes', 'colors', 'history', 'file', 'extras', 'custom-actions'],
	);
	assert.deepEqual(moveRibbonGroupOrder({ order, sourceKey: 'file', targetKey: 'file' }), order);
});

test('ribbon group order is applied and read from the persisted visual order', () => {
	const colorInspector = { style: {} };
	const inspectorSeparator = { style: {} };
	const helpGroup = { style: {} };
	const groups = DEFAULT_RIBBON_GROUP_ORDER.map((key) => {
		const separator = {
			classList: { contains: (name) => name === 'separator' },
			style: {},
		};
		const group = {
			dataset: { ribbonKey: key },
			classList: { contains: (name) => name === 'ribbon-group' },
			style: {},
			nextElementSibling: separator,
		};
		return [group, separator];
	});
	const ribbon = {
		children: groups.flat(),
		querySelector: (selector) => ({
			'#color-inspector': colorInspector,
			'.separator-after-color-inspector': inspectorSeparator,
			'.ribbon-group-help': helpGroup,
		})[selector] || null,
	};
	const order = [...DEFAULT_RIBBON_GROUP_ORDER].reverse();

	assert.equal(applyRibbonGroupOrder(order, ribbon), true);
	assert.deepEqual(readRibbonGroupOrder(ribbon), order);
	assert.equal(groups.at(-1)[0].style.order, '1');
	assert.equal(groups.at(-1)[1].style.order, '2');
	assert.equal(colorInspector.style.order, String(order.length * 2 + 1));
	assert.equal(inspectorSeparator.style.order, String(order.length * 2 + 2));
	assert.equal(helpGroup.style.order, String(order.length * 2 + 3));
});
