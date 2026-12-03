import {
	DEFAULT_RIBBON_GROUP_ORDER,
	RIBBON_GROUP_KEYS,
} from '../core/constants.js';

export const normalizeRibbonGroupOrder = (value) => {
	const order = Array.isArray(value) ? value : [];
	const seen = new Set();
	const normalized = order.filter((key) => {
		if (!RIBBON_GROUP_KEYS.includes(key) || seen.has(key)) return false;
		seen.add(key);
		return true;
	});
	return [...normalized, ...DEFAULT_RIBBON_GROUP_ORDER.filter((key) => !seen.has(key))];
};

export const applyRibbonGroupOrder = (value, ribbon = globalThis.document?.getElementById('ribbon')) => {
	if (!ribbon?.children) return false;
	const order = normalizeRibbonGroupOrder(value);
	const groups = new Map(
		[...ribbon.children]
			.filter((child) => child.classList?.contains('ribbon-group'))
			.map((group) => [group.dataset.ribbonKey, group]),
	);

	order.forEach((key, index) => {
		const group = groups.get(key);
		if (!group) return;
		group.dataset.ribbonOrder = String(index);
		group.style.order = String(index * 2 + 1);
		const separator = group.nextElementSibling;
		if (separator?.classList?.contains('separator')) {
			separator.style.order = String(index * 2 + 2);
		}
	});
	const inspectorOrder = String(order.length * 2 + 1);
	const colorInspector = ribbon.querySelector?.('#color-inspector');
	const inspectorSeparator = ribbon.querySelector?.('.separator-after-color-inspector');
	if (colorInspector) colorInspector.style.order = inspectorOrder;
	if (inspectorSeparator) inspectorSeparator.style.order = String(order.length * 2 + 2);
	const helpGroup = ribbon.querySelector?.('.ribbon-group-help');
	if (helpGroup) helpGroup.style.order = String(order.length * 2 + 3);
	return true;
};

export const moveRibbonGroupOrder = ({ order, sourceKey, targetKey, placement = 'before' } = {}) => {
	const next = normalizeRibbonGroupOrder(order);
	const sourceIndex = next.indexOf(sourceKey);
	const targetIndex = next.indexOf(targetKey);
	if (sourceIndex < 0 || targetIndex < 0 || sourceKey === targetKey) return next;

	const [movedKey] = next.splice(sourceIndex, 1);
	let insertIndex = next.indexOf(targetKey);
	if (insertIndex < 0) return normalizeRibbonGroupOrder(order);
	if (placement === 'after') insertIndex += 1;
	next.splice(insertIndex, 0, movedKey);
	return next;
};

export const readRibbonGroupOrder = (ribbon = globalThis.document?.getElementById('ribbon')) => {
	if (!ribbon?.children) return [...DEFAULT_RIBBON_GROUP_ORDER];
	const groups = [...ribbon.children]
		.filter((child) => child.classList?.contains('ribbon-group'))
		.map((group, index) => ({
			key: group.dataset.ribbonKey,
			order: Number.isInteger(Number(group.dataset.ribbonOrder))
				? Number(group.dataset.ribbonOrder)
				: index,
		}))
		.sort((left, right) => left.order - right.order)
		.map(({ key }) => key);
	return normalizeRibbonGroupOrder(groups);
};
