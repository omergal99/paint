import { interpolateMessageParts, isSafeMessageLinkUrl } from './messageAnnotations.js';

const PLACEHOLDER_PATTERN = /^\{([A-Za-z0-9_.-]+)\}/;
const LINK_TAG_PATTERN = /^<link:([a-z][a-z0-9_-]*)>$/;
const RICH_TEXT_FORMAT = 'rich-text';

export const parseRichText = (template) => {
	const source = typeof template === 'string' ? template : '';
	const errors = [];
	const placeholders = new Set();
	const namedLinks = new Set();
	const root = { type: 'element', tag: 'fragment', children: [] };
	const stack = [root];
	let cursor = 0;

	const appendText = (value) => {
		if (!value) return;
		const parent = stack.at(-1);
		const previous = parent.children.at(-1);
		if (previous?.type === 'text') previous.value += value;
		else parent.children.push({ type: 'text', value });
	};

	while (cursor < source.length) {
		const char = source[cursor];
		if (char === '>') {
			errors.push(`raw ">" is not allowed at position ${cursor + 1}`);
			appendText(char);
			cursor += 1;
			continue;
		}
		if (char === '<') {
			const end = source.indexOf('>', cursor + 1);
			if (end < 0) {
				errors.push(`incomplete tag at position ${cursor + 1}`);
				appendText(source.slice(cursor));
				break;
			}
			const tag = source.slice(cursor, end + 1);
			const closing = /^<\/([A-Za-z][A-Za-z0-9_-]*(?::[a-z][a-z0-9_-]*)?)>$/.exec(tag);
			const opening = /^<([A-Za-z][A-Za-z0-9_-]*|link:[a-z][a-z0-9_-]*)>$/.exec(tag);
			if (closing) {
				const name = closing[1];
				const parent = stack.at(-1);
				const closesNamedLink = name.startsWith('link:')
					&& parent.tag === 'link'
					&& parent.id === name.slice('link:'.length);
				const closesElement = !name.includes(':') && parent.tag === name;
				if ((!closesElement && !closesNamedLink) || stack.length === 1) {
					errors.push(`unexpected closing tag </${name}> at position ${cursor + 1}`);
				} else {
					if (closesNamedLink && !hasMeaningfulText(parent)) {
						errors.push(`named link "${parent.id}" must contain link text`);
					}
					stack.pop();
				}
				cursor = end + 1;
				continue;
			}
			if (!opening) {
				errors.push(`malformed or unsupported tag ${tag} at position ${cursor + 1}`);
				appendText(tag);
				cursor = end + 1;
				continue;
			}
			const name = opening[1];
			const link = LINK_TAG_PATTERN.exec(tag);
			if (!['strong', 'em', 'bdi'].includes(name) && !link) {
				errors.push(`unsupported tag <${name}> at position ${cursor + 1}`);
				appendText(tag);
				cursor = end + 1;
				continue;
			}
			const element = link
				? { type: 'element', tag: 'link', id: link[1], children: [] }
				: { type: 'element', tag: name, children: [] };
			if (link && stack.some((ancestor) => ancestor.tag === 'link')) {
				errors.push(`nested named links are not allowed at position ${cursor + 1}`);
			}
			if (link) namedLinks.add(link[1]);
			stack.at(-1).children.push(element);
			stack.push(element);
			cursor = end + 1;
			continue;
		}
		if (char === '&') {
			const entity = ['&lt;', '&gt;', '&amp;'].find((candidate) => source.startsWith(candidate, cursor));
			if (entity) {
				appendText(entity === '&lt;' ? '<' : entity === '&gt;' ? '>' : '&');
				cursor += entity.length;
				continue;
			}
			const entityLike = /^&(?:[A-Za-z][A-Za-z0-9]*|#(?:[0-9]+|x[0-9A-Fa-f]*));?/.exec(source.slice(cursor));
			if (entityLike) {
				errors.push(`unsupported or malformed entity ${entityLike[0]} at position ${cursor + 1}`);
				appendText(entityLike[0]);
				cursor += entityLike[0].length;
				continue;
			}
			errors.push(`raw "&" is not allowed at position ${cursor + 1}`);
			appendText('&');
			cursor += 1;
			continue;
		}
		if (char === '{') {
			const placeholder = PLACEHOLDER_PATTERN.exec(source.slice(cursor));
			if (placeholder) {
				const name = placeholder[1];
				placeholders.add(name);
				appendText(placeholder[0]);
				cursor += placeholder[0].length;
				continue;
			}
		}
		appendText(char);
		cursor += 1;
	}
	if (stack.length > 1) {
		stack.slice(1).reverse().forEach((element) => {
			errors.push(`unclosed tag <${element.tag}${element.id ? `:${element.id}` : ''}>`);
		});
	}
	return {
		errors,
		ast: root,
		placeholders: [...placeholders].sort(),
		namedLinks: [...namedLinks].sort(),
	};
};

const hasMeaningfulText = (node) => (
	node.type === 'text'
		? Boolean(node.value.trim())
		: node.children.some(hasMeaningfulText)
);

export const isRichTextMessage = (value) => Boolean(
	value
	&& typeof value === 'object'
	&& !Array.isArray(value)
	&& value.format === RICH_TEXT_FORMAT
	&& typeof value.text === 'string',
);

export const getRichTextPlainText = (template) => {
	const parsed = parseRichText(template);
	if (parsed.errors.length) throw new TypeError(`Invalid Rich Text: ${parsed.errors.join('; ')}`);
	const flatten = (node) => node.type === 'text'
		? node.value
		: node.children.map(flatten).join('');
	return flatten(parsed.ast);
};

const difference = (expected, actual) => expected.filter((value) => !actual.includes(value));

export const validateRichTextTranslations = ({ key, source, translations = [] } = {}) => {
	const errors = [];
	if (!isRichTextMessage(source)) return [`en: ${key} expected { format: "rich-text", text }`];
	const english = parseRichText(source.text);
	english.errors.forEach((error) => errors.push(`en: ${key} ${error}`));
	translations.forEach(({ locale, message }) => {
		if (!isRichTextMessage(message)) {
			errors.push(`${locale}: missing rich text message ${key}`);
			return;
		}
		const parsed = parseRichText(message.text);
		parsed.errors.forEach((error) => errors.push(`${locale}: ${key} ${error}`));
		const missingPlaceholders = difference(english.placeholders, parsed.placeholders);
		const unexpectedPlaceholders = difference(parsed.placeholders, english.placeholders);
		if (missingPlaceholders.length) errors.push(`${locale}: ${key} missing interpolation placeholders: ${missingPlaceholders.join(', ')}`);
		if (unexpectedPlaceholders.length) errors.push(`${locale}: ${key} unexpected interpolation placeholders: ${unexpectedPlaceholders.join(', ')}`);
		const missingLinks = difference(english.namedLinks, parsed.namedLinks);
		const unexpectedLinks = difference(parsed.namedLinks, english.namedLinks);
		if (missingLinks.length) errors.push(`${locale}: ${key} missing named links: ${missingLinks.join(', ')}`);
		if (unexpectedLinks.length) errors.push(`${locale}: ${key} unexpected named links: ${unexpectedLinks.join(', ')}`);
	});
	return errors;
};

export const isSafeRichTextLinkUrl = isSafeMessageLinkUrl;

export const renderRichText = ({
	template,
	variables = {},
	ownerDocument = globalThis.document,
	links = {},
} = {}) => {
	const parsed = parseRichText(template);
	if (parsed.errors.length) throw new TypeError(`Invalid Rich Text: ${parsed.errors.join('; ')}`);
	if (!ownerDocument?.createDocumentFragment || !ownerDocument?.createTextNode || !ownerDocument?.createElement) {
		throw new TypeError('Rich Text requires a DOM document');
	}
	const fragment = ownerDocument.createDocumentFragment();
	const append = (parent, node) => {
		if (node.type === 'text') {
			interpolateMessageParts(node.value, variables)
				.forEach(({ value }) => parent.append(ownerDocument.createTextNode(value)));
			return;
		}
		let element = null;
		if (node.tag === 'link') {
			const link = links[node.id];
			if (!link || !isSafeRichTextLinkUrl(link.href)) {
				throw new TypeError(`Rich Text link "${node.id}" has no safe application destination`);
			}
			element = ownerDocument.createElement('a');
			element.setAttribute('href', link.href);
			if (link.external) {
				element.setAttribute('target', '_blank');
				element.setAttribute('rel', 'noopener noreferrer');
			}
		} else {
			element = ownerDocument.createElement(node.tag);
		}
		node.children.forEach((child) => append(element, child));
		parent.append(element);
	};
	parsed.ast.children.forEach((child) => append(fragment, child));
	return fragment;
};
