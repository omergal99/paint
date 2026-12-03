// Durable text-object boundary for Step 06. The raster compositor is still
// intentionally separate; this store only owns normalized editable metadata.
import { resolveTextDirection } from './textDirection.js';

const MAX_TEXT_OBJECTS = 1000;
/** @typedef {{start: number, end: number, styles: string[], removeStyles?: string[]}} TextStyleRange */

/**
 * @param {TextStyleRange[]} ranges
 * @param {number} textLength
 * @returns {TextStyleRange[]}
 */
export const normalizeTextStyleRanges = (ranges = [], textLength = 0) => (
	Array.isArray(ranges)
		? ranges.map((range) => {
			/** @type {TextStyleRange} */
			const normalized = {
				start: Math.max(0, Math.min(textLength, Number(range?.start) || 0)),
				end: Math.max(0, Math.min(textLength, Number(range?.end) || 0)),
				styles: Array.isArray(range?.styles)
					? [...new Set(range.styles.map(String))]
					: [],
			};
			if (Array.isArray(range?.removeStyles)) {
				normalized.removeStyles = [...new Set(range.removeStyles.map(String))];
			}
			return normalized;
		}).filter((range) => range.end > range.start)
		: []
);

/**
 * @param {{ranges?: TextStyleRange[], previousText?: string, nextText?: string}} options
 * @returns {TextStyleRange[]}
 */
export const rebaseTextStyleRanges = ({
	ranges = [],
	previousText = '',
	nextText = '',
} = {}) => {
	const previous = String(previousText);
	const next = String(nextText);
	const normalized = normalizeTextStyleRanges(ranges, previous.length);
	if (previous === next) return normalized;

	let prefix = 0;
	while (prefix < previous.length && prefix < next.length && previous[prefix] === next[prefix]) prefix += 1;
	let suffix = 0;
	while (
		suffix < previous.length - prefix
		&& suffix < next.length - prefix
		&& previous[previous.length - 1 - suffix] === next[next.length - 1 - suffix]
	) suffix += 1;

	const previousEnd = previous.length - suffix;
	const nextEnd = next.length - suffix;
	const delta = next.length - previous.length;
	const rebased = [];
	for (const range of normalized) {
		const leftEnd = Math.min(range.end, prefix);
		if (range.start < leftEnd) rebased.push({ ...range, end: leftEnd });

		const rightStart = Math.max(range.start, previousEnd);
		if (rightStart < range.end) {
			rebased.push({
				...range,
				start: rightStart + delta,
				end: range.end + delta,
			});
		}

		const inserted = nextEnd > prefix;
		const replacesCoveredRange = previousEnd > prefix
			&& range.start <= prefix
			&& range.end >= previousEnd;
		const insertsInsideRange = previousEnd === prefix
			&& range.start < prefix
			&& range.end > prefix;
		if (inserted && (replacesCoveredRange || insertsInsideRange)) {
			rebased.push({ ...range, start: prefix, end: nextEnd });
		}
	}

	return normalizeTextStyleRanges(rebased, next.length);
};

const hasTextStyleOverrides = (range) => (
	range.styles.length > 0 || (range.removeStyles?.length || 0) > 0
);

/**
 * @param {{ranges?: TextStyleRange[], start?: number, end?: number, style?: string, active?: boolean, baseActive?: boolean, textLength?: number}} options
 * @returns {TextStyleRange[]}
 */
export const setTextStyleRange = ({
	ranges = [],
	start = 0,
	end = start,
	style,
	active = false,
	baseActive = false,
	textLength = 0,
} = {}) => {
	const from = Math.max(0, Math.min(textLength, Number(start) || 0));
	const to = Math.max(from, Math.min(textLength, Number(end) || 0));
	if (to <= from || !String(style || '')) return normalizeTextStyleRanges(ranges, textLength);

	/** @type {TextStyleRange[]} */
	const next = [];
	for (const range of normalizeTextStyleRanges(ranges, textLength)) {
		if (range.end <= from || range.start >= to) {
			next.push(range);
			continue;
		}
		const makeFragment = (fragmentStart, fragmentEnd) => ({
			...range,
			start: fragmentStart,
			end: fragmentEnd,
		});
		if (range.start < from) next.push(makeFragment(range.start, from));
		const middle = makeFragment(Math.max(range.start, from), Math.min(range.end, to));
		middle.styles = middle.styles.filter((value) => value !== style);
		if (middle.removeStyles) {
			middle.removeStyles = middle.removeStyles.filter((value) => value !== style);
		}
		if (hasTextStyleOverrides(middle)) next.push(middle);
		if (range.end > to) next.push(makeFragment(to, range.end));
	}

	if (active !== baseActive) {
		next.push(active
			? { start: from, end: to, styles: [style] }
			: { start: from, end: to, styles: [], removeStyles: [style] });
	}
	return normalizeTextStyleRanges(next, textLength);
};

/**
 * @param {{ranges?: TextStyleRange[], style?: string, textLength?: number}} options
 * @returns {TextStyleRange[]}
 */
export const setTextStyleForWholeObject = ({
	ranges = [],
	style,
	textLength = 0,
} = {}) => (
	normalizeTextStyleRanges(ranges, textLength).map((range) => {
		/** @type {TextStyleRange} */
		const next = {
			...range,
			styles: range.styles.filter((value) => value !== style),
		};
		if (next.removeStyles) {
			next.removeStyles = next.removeStyles.filter((value) => value !== style);
		}
		return next;
	}).filter(hasTextStyleOverrides)
);

const clone = (value) => {
	return typeof structuredClone === 'function'
		? structuredClone(value)
		: JSON.parse(JSON.stringify(value));
}

const makeId = () => {
	return `text-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

const normalizeObject = (value = {}) => {
	const text = String(value.text || '');
	return {
		id: typeof value.id === 'string' && value.id ? value.id : makeId(),
		text,
		x: Number(value.x) || 0,
		y: Number(value.y) || 0,
		width: Math.max(0, Number(value.width) || 0),
		height: Math.max(0, Number(value.height) || 0),
		fontSize: Math.max(1, Number(value.fontSize) || 16),
		fontFamily: String(value.fontFamily || 'Segoe UI'),
		strokeWidth: Math.max(0, Number(value.strokeWidth) || 0),
		strokeColor: /^#[\da-f]{6}$/i.test(String(value.strokeColor || '')) ? String(value.strokeColor) : '',
		color: value.color && typeof value.color === 'object' ? clone(value.color) : { r: 0, g: 0, b: 0, a: 1 },
		direction: value.direction === 'rtl' || value.direction === 'ltr'
			? value.direction
			: resolveTextDirection(value.text),
		styles: Array.isArray(value.styles) ? [...new Set(value.styles.map(String))] : [],
		styleRanges: normalizeTextStyleRanges(value.styleRanges, text.length),
		zIndex: Number.isFinite(Number(value.zIndex)) ? Number(value.zIndex) : 0,
		revision: Math.max(0, Number(value.revision) || 0),
	};
}

export const createTextDocumentStore = (initial = []) => {
	let objects = initial.slice(0, MAX_TEXT_OBJECTS).map(normalizeObject);
	const listeners = new Set();

	const notify = () => {
		const snapshot = getAll();
		listeners.forEach((listener) => listener(snapshot));
	}

	const getAll = () => {
		return clone(objects).sort((a, b) => a.zIndex - b.zIndex);
	}

	const add = (value) => {
		if (objects.length >= MAX_TEXT_OBJECTS) return null;
		const object = normalizeObject(value);
		objects = [...objects, object];
		notify();
		return clone(object);
	}

	const update = (id, patch = {}) => {
		const index = objects.findIndex((object) => object.id === id);
		if (index < 0) return null;
		const next = normalizeObject({ ...objects[index], ...patch, id, revision: objects[index].revision + 1 });
		objects = objects.map((object, itemIndex) => itemIndex === index ? next : object);
		notify();
		return clone(next);
	}

	const remove = (id) => {
		const next = objects.filter((object) => object.id !== id);
		if (next.length === objects.length) return false;
		objects = next;
		notify();
		return true;
	}

	const replace = (value = []) => {
		objects = value.slice(0, MAX_TEXT_OBJECTS).map(normalizeObject);
		notify();
	}

	const subscribe = (listener) => {
		if (typeof listener !== 'function') return () => {};
		listeners.add(listener);
		return () => listeners.delete(listener);
	}

	return Object.freeze({
		add,
		update,
		remove,
		replace,
		getAll,
		subscribe,
		serialize: () => JSON.stringify(getAll()),
	});
}

export { MAX_TEXT_OBJECTS };
