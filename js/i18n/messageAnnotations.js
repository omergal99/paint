const PLACEHOLDER_PATTERN = /\{([A-Za-z0-9_.-]+)\}/g;
const ANNOTATION_TYPES = new Set(['strong', 'em', 'bdi', 'link']);

const textValue = (value) => {
	if (value === null || value === undefined) return '';
	return String(value).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '');
};

const hasOwn = (value, key) => Object.prototype.hasOwnProperty.call(value, key);

export const isAnnotatedMessage = (value) => Boolean(
	value
	&& typeof value === 'object'
	&& !Array.isArray(value)
	&& typeof value.text === 'string'
	&& Array.isArray(value.annotations),
);

export const getAnnotatedMessageText = (message) => (
	typeof message === 'string'
		? message
		: isAnnotatedMessage(message) ? message.text : undefined
);

export const interpolateMessageParts = (template, variables = {}) => {
	const source = textValue(template);
	const parts = [];
	let cursor = 0;
	for (const match of source.matchAll(PLACEHOLDER_PATTERN)) {
		const start = match.index;
		if (start > cursor) parts.push({ type: 'text', value: source.slice(cursor, start) });
		const name = match[1];
		parts.push({
			type: 'placeholder',
			name,
			value: variables && hasOwn(variables, name) ? textValue(variables[name]) : match[0],
		});
		cursor = start + match[0].length;
	}
	if (cursor < source.length) parts.push({ type: 'text', value: source.slice(cursor) });
	return parts;
};

export const interpolateMessage = (template, variables = {}) => (
	interpolateMessageParts(template, variables).map(({ value }) => value).join('')
);

const collectPlaceholders = (text) => [...new Set(
	[...text.matchAll(PLACEHOLDER_PATTERN)].map((match) => match[1]),
)].sort();

export const inspectMessageAnnotations = (message) => {
	const errors = [];
	if (!isAnnotatedMessage(message)) {
		return { errors: ['expected { text, annotations }'], placeholders: [], namedLinks: [] };
	}
	const placeholders = collectPlaceholders(message.text);
	const namedLinks = [];
	message.annotations.forEach((annotation, index) => {
		const label = `annotation ${index + 1}`;
		if (!annotation || typeof annotation !== 'object' || Array.isArray(annotation)) {
			errors.push(`${label} must be an object`);
			return;
		}
		if (!ANNOTATION_TYPES.has(annotation.type)) errors.push(`${label} has unsupported type`);
		const selectorCount = Number(typeof annotation.match === 'string') + Number(typeof annotation.placeholder === 'string');
		if (selectorCount !== 1) errors.push(`${label} must have exactly one of match or placeholder`);
		if (typeof annotation.match === 'string' && !annotation.match) errors.push(`${label} match cannot be empty`);
		if (typeof annotation.placeholder === 'string' && !placeholders.includes(annotation.placeholder)) {
			errors.push(`${label} refers to missing placeholder "${annotation.placeholder}"`);
		}
		if (annotation.occurrence !== undefined && (!Number.isInteger(annotation.occurrence) || annotation.occurrence < 1)) {
			errors.push(`${label} occurrence must be a positive integer`);
		}
		if (typeof annotation.match === 'string' && annotation.match && Number.isInteger(annotation.occurrence ?? 1)) {
			if (!findOccurrence(message.text, annotation.match, annotation.occurrence ?? 1)) {
				errors.push(`${label} match was not found at the requested occurrence`);
			}
		}
		if (annotation.type === 'link') {
			if (typeof annotation.id !== 'string' || !/^[a-z][a-z0-9_-]*$/.test(annotation.id)) {
				errors.push(`${label} requires a valid link id`);
			} else {
				namedLinks.push(annotation.id);
			}
		}
	});
	const duplicateLinks = namedLinks.filter((id, index) => namedLinks.indexOf(id) !== index);
	if (duplicateLinks.length) errors.push(`duplicate link ids: ${[...new Set(duplicateLinks)].join(', ')}`);
	if (errors.length === 0) {
		try {
			const parts = interpolateMessageParts(message.text);
			const { text, ranges } = resolveAnnotationRanges(message, parts);
			nestRanges(text, ranges);
		} catch (error) {
			errors.push(error.message);
		}
	}
	return { errors, placeholders, namedLinks: [...new Set(namedLinks)].sort() };
};

const findOccurrence = (text, phrase, occurrence) => {
	let cursor = 0;
	for (let found = 0; found < occurrence; found += 1) {
		cursor = text.indexOf(phrase, cursor);
		if (cursor < 0) return null;
		if (found < occurrence - 1) cursor += phrase.length;
	}
	return { start: cursor, end: cursor + phrase.length };
};

const resolveAnnotationRanges = (message, parts) => {
	const text = parts.map(({ value }) => value).join('');
	const placeholderRanges = new Map();
	let cursor = 0;
	parts.forEach((part) => {
		const start = cursor;
		cursor += part.value.length;
		if (part.type !== 'placeholder') return;
		const ranges = placeholderRanges.get(part.name) || [];
		ranges.push({ start, end: cursor });
		placeholderRanges.set(part.name, ranges);
	});
	const ranges = [];
	message.annotations.forEach((annotation, index) => {
		const occurrence = annotation.occurrence ?? 1;
		const range = typeof annotation.match === 'string'
			? findOccurrence(text, annotation.match, occurrence)
			: placeholderRanges.get(annotation.placeholder)?.[occurrence - 1] || null;
		if (!range) throw new Error(`Message annotation ${index + 1} could not find its target`);
		ranges.push({ ...range, annotation, order: index });
	});
	ranges.sort((left, right) => left.start - right.start || right.end - left.end || left.order - right.order);
	return { text, ranges };
};

const createAnnotationElement = ({ annotation, ownerDocument, links }) => {
	if (annotation.type !== 'link') return ownerDocument.createElement(annotation.type);
	const link = links?.[annotation.id];
	if (!link || !isSafeMessageLinkUrl(link.href)) {
		throw new Error(`Message link "${annotation.id}" has no safe application destination`);
	}
	const element = ownerDocument.createElement('a');
	element.setAttribute('href', link.href);
	if (link.external) {
		element.setAttribute('target', '_blank');
		element.setAttribute('rel', 'noopener noreferrer');
	}
	return element;
};

const appendAnnotatedContent = (parent, text, start, end, children, options) => {
	let cursor = start;
	children.forEach((range) => {
		if (range.start < cursor || range.end > end) throw new Error('Message annotations overlap inconsistently');
		if (range.start > cursor) parent.append(options.ownerDocument.createTextNode(text.slice(cursor, range.start)));
		const element = createAnnotationElement({ ...options, annotation: range.annotation });
		appendAnnotatedContent(element, text, range.start, range.end, range.children, options);
		parent.append(element);
		cursor = range.end;
	});
	if (cursor < end) parent.append(options.ownerDocument.createTextNode(text.slice(cursor, end)));
};

const nestRanges = (text, ranges) => {
	const root = { start: 0, end: text.length, children: [] };
	const stack = [root];
	ranges.forEach((range) => {
		while (stack.length > 1 && range.start >= stack.at(-1).end) stack.pop();
		const parent = stack.at(-1);
		if (range.start < parent.start || range.end > parent.end) {
			throw new Error('Message annotations overlap inconsistently');
		}
		range.children = [];
		parent.children.push(range);
		stack.push(range);
	});
	return root.children;
};

export const renderAnnotatedMessage = ({
	message,
	variables = {},
	ownerDocument = globalThis.document,
	links = {},
} = {}) => {
	if (!isAnnotatedMessage(message)) throw new TypeError('Expected an annotated message definition');
	if (!ownerDocument?.createDocumentFragment || !ownerDocument?.createTextNode || !ownerDocument?.createElement) {
		throw new TypeError('Annotated messages require a DOM document');
	}
	const parts = interpolateMessageParts(message.text, variables);
	const { text, ranges } = resolveAnnotationRanges(message, parts);
	const children = nestRanges(text, ranges);
	const fragment = ownerDocument.createDocumentFragment();
	appendAnnotatedContent(fragment, text, 0, text.length, children, { ownerDocument, links });
	return fragment;
};

export const isSafeMessageLinkUrl = (value) => {
	const url = textValue(value).trim();
	if (!url || /[\u0000-\u0020\\]/.test(url) || url.startsWith('//')) return false;
	if (url.startsWith('/') || url.startsWith('./') || url.startsWith('../') || url.startsWith('#')) return true;
	try {
		return ['http:', 'https:'].includes(new URL(url).protocol);
	} catch {
		return false;
	}
};
