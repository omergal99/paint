import assert from 'node:assert/strict';
import test from 'node:test';

import {
	assertMessageCoverage,
	ANNOTATED_MESSAGE_KEYS,
	RICH_TEXT_MESSAGE_KEYS,
	createI18n,
	EN_MESSAGES,
	findMarkupMessageKeys,
	findInvalidAnnotatedMessages,
	findMissingMessageKeys,
	I18N_LOCALE_STORAGE_KEY,
	setDefaultLocale,
	listMessageKeys,
	REQUIRED_MESSAGE_KEYS,
	t,
	getMessageDefinition,
} from '../../../js/i18n/messages.js';
import { MESSAGE_CATALOGS } from '../../../js/i18n/catalogs/allCatalogs.js';
import { ES_MESSAGES } from '../../../js/i18n/catalogs/es.js';
import {
	DEFAULT_LOCALE,
	LOCALE_METADATA,
	SUPPORTED_LOCALES,
	getLocaleMetadata,
	isLocaleReady,
	localeCandidates,
	normalizeLocale,
	resolveLocale,
} from '../../../js/i18n/localeRegistry.js';
import { createLocaleController } from '../../../js/i18n/LocaleController.js';
import { UI_TEXT_KEYS } from '../../../js/i18n/uiText.js';
import {
	inspectMessageAnnotations,
	isSafeMessageLinkUrl,
	renderAnnotatedMessage,
} from '../../../js/i18n/messageAnnotations.js';
import {
	isSafeRichTextLinkUrl,
	parseRichText,
	renderRichText,
	validateRichTextTranslations,
} from '../../../js/i18n/richText.js';

const memoryStorage = (initial = {}) => {
	const values = new Map(Object.entries(initial));
	return {
		getItem: (key) => values.get(key) ?? null,
		setItem: (key, value) => values.set(key, String(value)),
	};
};

test('English catalog covers every declared key and keeps markup out of translation text', () => {
	assert.deepEqual(findMissingMessageKeys(REQUIRED_MESSAGE_KEYS), []);
	assert.equal(assertMessageCoverage(REQUIRED_MESSAGE_KEYS), true);
	assert.deepEqual(findMarkupMessageKeys(EN_MESSAGES), []);
	assert.deepEqual(
		findMarkupMessageKeys({ status: { unsafe: 'Do not use <strong>HTML</strong>' } }),
		['status.unsafe'],
	);
	assert.deepEqual(findInvalidAnnotatedMessages(EN_MESSAGES), []);
	assert.deepEqual(ANNOTATED_MESSAGE_KEYS, []);
	assert.deepEqual(RICH_TEXT_MESSAGE_KEYS, [
		'ui.showStatusSelection',
		'ui.showZoomSlider',
		'ui.autoSaveHistoryWhen',
		'ui.autoSaveSessionWhen',
	]);
});

test('t interpolates text values, preserves an omitted placeholder, and has a stable missing-key result', () => {
	assert.equal(t('ribbon.annotations.currentTool', { tool: 'Pencil' }), 'Current tool: Pencil');
	assert.equal(t('status.imageOpened', { name: 'sunset.png' }), 'Opened sunset.png');
	assert.equal(t('status.imageOpened'), 'Opened {name}');
	assert.equal(t('missing.message'), '[missing:missing.message]');
	setDefaultLocale('es', MESSAGE_CATALOGS.es);
	assert.equal(t('common.actions.save'), 'Guardar');
	setDefaultLocale('en', MESSAGE_CATALOGS.en);
	const richI18n = createI18n({
		locale: 'he',
		catalogs: {
			he: { sample: { rich: { format: 'rich-text', text: 'Show <strong>{count} items</strong> for {name}' } } },
		},
	});
	assert.equal(richI18n.t('sample.rich', { count: '<img>', name: 'file.png' }), 'Show <img> items for file.png');
	assert.equal(richI18n.t('sample.rich'), 'Show {count} items for {name}');
});

test('Rich Text messages keep full localized sentences while t() remains plain text', () => {
	const definition = getMessageDefinition(EN_MESSAGES, 'ui.showStatusSelection');
	assert.equal(definition.format, 'rich-text');
	assert.equal(definition.text, 'Show <strong>selection</strong> size');
	assert.equal(t('ui.showStatusSelection'), 'Show selection size');
	assert.equal(t('ui.showZoomSlider'), 'Show zoom slider');
	assert.equal(findInvalidAnnotatedMessages(MESSAGE_CATALOGS.he).length, 0);
	assert.deepEqual(findMarkupMessageKeys(EN_MESSAGES), []);
});

test('annotations render localized matches, placeholders, and repeated phrases as safe DOM text', () => {
	class TestNode {
		constructor(type, value = '') {
			this.type = type;
			this.value = value;
			this.children = [];
		}
		append(...nodes) { this.children.push(...nodes); }
		setAttribute(name, value) { this[name] = value; }
	}
	const ownerDocument = {
		createDocumentFragment: () => new TestNode('fragment'),
		createTextNode: (value) => new TestNode('text', value),
		createElement: (name) => new TestNode(name),
	};
	const fragment = renderAnnotatedMessage({
		message: {
			text: 'Open {filename}; select selection, then selection. {unsafe}',
			annotations: [
				{ type: 'bdi', placeholder: 'filename' },
				{ type: 'strong', match: 'selection', occurrence: 2 },
			],
		},
		variables: { filename: 'תמונה <img>.png', unsafe: '<script>no</script>' },
		ownerDocument,
	});
	const serialize = (node) => {
		if (node.type === 'text') return node.value;
		if (node.type === 'fragment') return node.children.map(serialize).join('');
		return `<${node.type}>${node.children.map(serialize).join('')}</${node.type}>`;
	};
	assert.equal(
		serialize(fragment),
		'Open <bdi>תמונה <img>.png</bdi>; select selection, then <strong>selection</strong>. <script>no</script>',
	);
});

test('Rich Text parser and renderer support interpolation, entities, nested tags, and bdi', () => {
	class TestNode {
		constructor(type) {
			this.type = type;
			this.children = [];
			this.attributes = {};
		}
		append(...nodes) { this.children.push(...nodes); }
		setAttribute(name, value) { this.attributes[name] = value; }
	}
	const ownerDocument = {
		createDocumentFragment: () => new TestNode('fragment'),
		createTextNode: (value) => ({ type: 'text', value }),
		createElement: (name) => new TestNode(name),
	};
	const validTemplate = 'הקובץ <bdi>{filename}</bdi> <strong>נותן <em>&lt;{count}&gt;</em></strong> מאת {owner}; &amp;lt;';
	const valid = parseRichText(validTemplate);
	assert.deepEqual(valid.errors, []);
	assert.deepEqual(valid.placeholders, ['count', 'filename', 'owner']);
	const fragment = renderRichText({
		template: validTemplate,
		variables: { filename: 'report <img>.png', count: '<2>', owner: '<strong>name</strong>' },
		ownerDocument,
	});
	const serialize = (node) => {
		if (node.type === 'text') return node.value;
		if (node.type === 'fragment') return node.children.map(serialize).join('');
		return `<${node.type}>${node.children.map(serialize).join('')}</${node.type}>`;
	};
	assert.equal(
		serialize(fragment),
		'הקובץ <bdi>report <img>.png</bdi> <strong>נותן <em><<2>></em></strong> מאת <strong>name</strong>; &lt;',
	);
	const descendants = (node) => [
		node,
		...(node.children || []).flatMap(descendants),
	];
	const nodes = descendants(fragment);
	assert.equal(nodes.filter((node) => node.type === 'strong').length, 1);
	assert.ok(nodes.some((node) => node.type === 'text' && node.value === '<strong>name</strong>'));
});

test('Rich Text parser rejects malformed markup and unknown entities consistently', () => {
	const invalidTemplates = [
		'raw <',
		'raw >',
		'<script>unsafe</script>',
		'<strong>unclosed',
		'</strong>',
		'<strong>one</em>',
		'&copy;',
		'&amp',
		'Fish & chips',
		'<strong><em>crossed</strong></em>',
		'<strong class="x">translated attributes</strong>',
		'<link:docs href="/translated">translated URL</link:docs>',
		'<link:docs> </link:docs>',
	];
	invalidTemplates.forEach((template) => {
		assert.ok(parseRichText(template).errors.length, template);
	});
	assert.deepEqual(parseRichText('A &lt; B &gt; C &amp; D').errors, []);
	assert.deepEqual(parseRichText('&amp;lt;').ast.children[0].value, '&lt;');
});

test('shared Rich Text validator enforces identical locale placeholders and named link IDs', () => {
	const source = {
		format: 'rich-text',
		text: 'Open <link:docs>{count} files</link:docs> for {name}',
	};
	assert.deepEqual(validateRichTextTranslations({
		key: 'sample.message',
		source,
		translations: [{
			locale: 'he',
			message: {
				format: 'rich-text',
				text: 'פתח <link:help>{count} קבצים</link:help> עבור {file}',
			},
		}],
	}), [
		'he: sample.message missing interpolation placeholders: name',
		'he: sample.message unexpected interpolation placeholders: file',
		'he: sample.message missing named links: docs',
		'he: sample.message unexpected named links: help',
	]);
	assert.deepEqual(validateRichTextTranslations({
		key: 'sample.invalid',
		source: { format: 'rich-text', text: '<em>valid</em>' },
		translations: [{ locale: 'he', message: { format: 'rich-text', text: '<em>broken' } }],
	}), ['he: sample.invalid unclosed tag <em>']);
});

test('Rich Text named links use application-owned safe destinations', () => {
	assert.equal(isSafeRichTextLinkUrl('https://example.com/docs'), true);
	assert.equal(isSafeRichTextLinkUrl('/docs'), true);
	assert.equal(isSafeRichTextLinkUrl('javascript:alert(1)'), false);
	assert.equal(isSafeRichTextLinkUrl('data:text/html,x'), false);
	class TestNode {
		constructor(type) { this.type = type; this.children = []; this.attributes = {}; }
		append(...nodes) { this.children.push(...nodes); }
		setAttribute(name, value) { this.attributes[name] = value; }
	}
	const ownerDocument = {
		createDocumentFragment: () => new TestNode('fragment'),
		createTextNode: (value) => ({ type: 'text', value }),
		createElement: (name) => new TestNode(name),
	};
	const fragment = renderRichText({
		template: 'Read <link:docs>documentation</link:docs>',
		links: { docs: { href: 'https://example.com/docs', external: true } },
		ownerDocument,
	});
	const link = fragment.children.find((node) => node.type !== 'text');
	assert.equal(link.type, 'a');
	assert.equal(link.attributes.href, 'https://example.com/docs');
	assert.equal(link.attributes.target, '_blank');
	assert.equal(link.attributes.rel, 'noopener noreferrer');
	const internalFragment = renderRichText({
		template: '<link:docs>documentation</link:docs>',
		links: { docs: { href: '/docs' } },
		ownerDocument,
	});
	const internalLink = internalFragment.children.find((node) => node.type !== 'text');
	assert.equal(internalLink.attributes.href, '/docs');
	assert.equal(internalLink.attributes.target, undefined);
	assert.throws(() => renderRichText({
		template: '<link:docs>documentation</link:docs>',
		links: { docs: { href: 'javascript:alert(1)' } },
		ownerDocument,
	}), /safe application destination/);
});

test('annotation validation rejects missing phrases, placeholders, invalid occurrence, and crossing ranges', () => {
	assert.deepEqual(
		inspectMessageAnnotations({
			text: 'A repeated word, repeated word',
			annotations: [{ type: 'strong', match: 'repeated', occurrence: 3 }],
		}).errors,
		['annotation 1 match was not found at the requested occurrence'],
	);
	assert.match(
		inspectMessageAnnotations({
			text: 'A word',
			annotations: [{ type: 'bdi', placeholder: 'missing' }],
		}).errors[0],
		/missing placeholder/,
	);
	assert.match(
		inspectMessageAnnotations({
			text: 'abcdefgh',
			annotations: [
				{ type: 'strong', match: 'abcde' },
				{ type: 'em', match: 'defgh' },
			],
		}).errors[0],
		/overlap/,
	);
});

test('named annotation links use application-owned safe destinations', () => {
	assert.equal(isSafeMessageLinkUrl('https://example.com/docs'), true);
	assert.equal(isSafeMessageLinkUrl('/docs'), true);
	assert.equal(isSafeMessageLinkUrl('//example.com/docs'), false);
	assert.equal(isSafeMessageLinkUrl('javascript:alert(1)'), false);
	assert.equal(isSafeMessageLinkUrl('data:text/html,x'), false);

	class TestNode {
		constructor(type) { this.type = type; this.children = []; this.attributes = {}; }
		append(...nodes) { this.children.push(...nodes); }
		setAttribute(name, value) { this.attributes[name] = value; }
	}
	const ownerDocument = {
		createDocumentFragment: () => new TestNode('fragment'),
		createTextNode: (value) => ({ type: 'text', value }),
		createElement: (name) => new TestNode(name),
	};
	const fragment = renderAnnotatedMessage({
		message: {
			text: 'Read documentation',
			annotations: [{ type: 'link', id: 'docs', match: 'documentation' }],
		},
		links: { docs: { href: 'https://example.com/docs', external: true } },
		ownerDocument,
	});
	const link = fragment.children.find((node) => node.type !== 'text');
	assert.equal(link.type, 'a');
	assert.equal(link.attributes.href, 'https://example.com/docs');
	assert.equal(link.attributes.target, '_blank');
	assert.equal(link.attributes.rel, 'noopener noreferrer');
});

test('createI18n falls back from an incomplete locale to English and persists a chosen locale safely', () => {
	const storage = memoryStorage({ [I18N_LOCALE_STORAGE_KEY]: 'fr-CA' });
	const i18n = createI18n({
		storage,
		catalogs: {
			fr: {
				common: { actions: { save: 'Enregistrer' } },
				status: { saved: 'Enregistré' },
			},
		},
	});
	assert.equal(i18n.getLocale(), 'fr-ca');
	assert.equal(i18n.t('common.actions.save'), 'Enregistrer');
	assert.equal(i18n.t('status.saved'), 'Enregistré');
	assert.equal(i18n.t('history.title'), 'History', 'missing French text uses English');
	assert.equal(i18n.setLocale('de-DE'), 'de-de');
	assert.equal(storage.getItem(I18N_LOCALE_STORAGE_KEY), 'de-de');
	assert.equal(i18n.t('common.actions.cancel'), 'Cancel', 'unknown locale uses English');
});

test('coverage checker names absent keys instead of silently accepting them', () => {
	assert.deepEqual(
		findMissingMessageKeys(['common.actions.save', 'notepad.missing']),
		['notepad.missing'],
	);
	assert.throws(
		() => assertMessageCoverage(['notepad.missing']),
		/Missing English message keys: notepad\.missing/,
	);
});

test('locale registry keeps language mapping, fallback, and RTL metadata explicit', () => {
	assert.equal(DEFAULT_LOCALE, 'en');
	assert.deepEqual(localeCandidates('pt_BR'), ['pt-br', 'pt']);
	assert.equal(normalizeLocale('ar-EG'), 'ar-eg');
	assert.equal(resolveLocale('en-US'), 'en');
	assert.equal(getLocaleMetadata('ar-EG').direction, 'rtl');
	assert.equal(isLocaleReady('en'), true);
	assert.equal(isLocaleReady('es'), true, 'Spanish is enabled only after catalog coverage passes');
	assert.equal(isLocaleReady('ar'), true, 'reviewed Arabic catalog is enabled');
	assert.deepEqual(Object.keys(LOCALE_METADATA), SUPPORTED_LOCALES);
});

test('locale controller renders every reviewed option and restores a saved locale', async () => {
	const options = [];
	const select = {
		value: '',
		replaceChildren: () => { options.length = 0; },
		append: (option) => options.push(option),
		addEventListener: () => {},
	};
	const root = {
		dataset: {},
		ownerDocument: { createElement: () => ({ dataset: {} }) },
		querySelectorAll: () => [],
		dispatchEvent: () => true,
	};
	const status = { textContent: '' };
	const storage = memoryStorage({ [I18N_LOCALE_STORAGE_KEY]: 'ar' });
	const controller = createLocaleController({ root, select, status, storage });
	controller.bind();
	await controller.ready;
	assert.equal(controller.getLocale(), 'ar');
	assert.equal(select.value, 'ar');
	assert.equal(root.lang, 'ar');
	assert.equal(root.dir, 'rtl');
	assert.equal(options.length, SUPPORTED_LOCALES.length);
	assert.equal(options.find((option) => option.value === 'ar').disabled, false);
	assert.match(status.textContent, /العربية is ready/);
	assert.equal(controller.setDirection('ltr'), 'ltr');
	assert.equal(root.dir, 'ltr');
	assert.equal(controller.setDirection('auto'), 'rtl');
	assert.equal(root.dir, 'rtl');
});

test('locale controller renders Rich Text labels as DOM nodes without losing spaces', async () => {
	class Node {
		constructor(type, value = '') {
			this.type = type;
			this.value = value;
			this.children = [];
			this.attributes = {};
			this.tagName = type.toUpperCase();
			this.nodeType = type === 'text' ? 3 : type === 'fragment' ? 11 : 1;
			this.childNodes = [];
		}
		append(...nodes) { this.children.push(...nodes); }
		replaceChildren(...nodes) { this.children = nodes; }
		setAttribute(name, value) { this.attributes[name] = value; }
		getAttribute(name) { return this.attributes[name] ?? null; }
		hasAttribute(name) { return Object.hasOwn(this.attributes, name); }
	}
	const ownerDocument = {
		createDocumentFragment: () => new Node('fragment'),
		createTextNode: (value) => new Node('text', value),
		createElement: (name) => new Node(name),
	};
	const label = new Node('span');
	label.attributes['data-i18n-rich-text'] = 'ui.showStatusSelection';
	label.ownerDocument = ownerDocument;
	const root = {
		dataset: {},
		ownerDocument,
		querySelectorAll: () => [label],
		dispatchEvent: () => true,
	};
	const controller = createLocaleController({ root, storage: memoryStorage() });
	controller.bind();
	await controller.ready;
	assert.equal(label.children.length, 1);
	assert.equal(label.children[0].type, 'fragment');
	assert.deepEqual(
		label.children[0].children.map((node) => node.type === 'text' ? node.value : `<${node.type}>${node.children[0].value}</${node.type}>`),
		['Show ', '<strong>selection</strong>', ' size'],
	);
});

test('locale changes load only the selected catalog and yield while translating the document', async () => {
	const handlers = new Map();
	const createElement = (initial = {}) => ({
		...initial,
		getAttribute(name) { return this[name] ?? null; },
		setAttribute(name, value) { this[name] = value; },
		hasAttribute(name) { return this[name] !== undefined; },
	});
	const labels = Array.from({ length: 250 }, () => ({
		...createElement({ 'data-i18n': 'common.actions.save' }),
		nodeType: 1,
		tagName: 'SPAN',
		children: [],
		childNodes: [],
		textContent: '',
	}));
	const root = {
		...createElement(),
		nodeType: 1,
		tagName: 'HTML',
		dataset: {},
		children: labels,
		childNodes: [],
		ownerDocument: { createElement: () => ({ dataset: {} }) },
		querySelectorAll: () => labels,
		dispatchEvent: () => true,
	};
	const select = {
		value: '',
		replaceChildren: () => {},
		append: () => {},
		addEventListener: (name, handler) => handlers.set(name, handler),
	};
	const loaded = [];
	let resolveSpanish;
	let yielded = 0;
	const controller = createLocaleController({
		root,
		select,
		storage: memoryStorage({ [I18N_LOCALE_STORAGE_KEY]: 'en' }),
		loadCatalog: async (locale) => {
			loaded.push(locale);
			if (locale === 'es') {
				return new Promise((resolve) => { resolveSpanish = resolve; });
			}
			return { common: { actions: { save: 'Enregistrer' } } };
		},
		yieldToMainTask: async () => {
			await new Promise((resolve) => setTimeout(resolve, 0));
			yielded += 1;
		},
	});
	controller.bind();
	await controller.ready;
	assert.deepEqual(loaded, [], 'English startup must not load other locale catalogs');

	select.value = 'es';
	const staleSelection = handlers.get('change')();
	select.value = 'fr';
	await handlers.get('change')();
	resolveSpanish({ common: { actions: { save: 'Guardar' } } });
	await staleSelection;
	assert.deepEqual(loaded, ['es', 'fr']);
	assert.equal(controller.getLocale(), 'fr', 'a late catalog cannot override the latest selection');
	assert.equal(select.value, 'fr');
	assert.ok(yielded >= 2, 'large translations yield between bounded batches');
	assert.ok(labels.every((label) => label.textContent === 'Enregistrer'));
});

test('File More label and title update on every locale change', async () => {
	const createElement = (attributes = {}) => ({
		...attributes,
		nodeType: 1,
		tagName: 'SPAN',
		children: [],
		childNodes: [],
		textContent: '',
		getAttribute(name) { return this[name] ?? null; },
		setAttribute(name, value) { this[name] = value; },
		hasAttribute(name) { return this[name] !== undefined; },
	});
	const label = createElement({ 'data-i18n': 'ribbon.annotations.more' });
	const button = {
		...createElement({
			'data-i18n-attr': 'title:ribbon.file.moreActions',
			title: 'More file actions',
		}),
		id: 'btn-file-more',
		textContent: 'More',
		children: [label],
		childNodes: [label],
	};
	const root = {
		...createElement(),
		tagName: 'HTML',
		dataset: {},
		ownerDocument: {},
		querySelectorAll: () => [button, label],
		dispatchEvent: () => true,
	};
	const controller = createLocaleController({
		root,
		storage: memoryStorage(),
		catalogs: MESSAGE_CATALOGS,
	});

	await controller.apply('es', { persist: false });
	assert.equal(label.textContent, 'Más');
	assert.equal(button.title, 'Más acciones de archivo');
	await controller.apply('fr', { persist: false });
	assert.equal(label.textContent, 'Plus');
	assert.equal(button.title, 'Plus d’actions sur les fichiers');
});

test('Spanish catalog is complete before the locale is marked ready', () => {
	assert.deepEqual(findMissingMessageKeys(listMessageKeys(EN_MESSAGES), ES_MESSAGES), []);
	assert.deepEqual(findMissingMessageKeys(Object.values(UI_TEXT_KEYS), ES_MESSAGES), []);
	const i18n = createI18n({ locale: 'es', catalogs: { es: ES_MESSAGES } });
	assert.equal(i18n.t('common.actions.save'), 'Guardar');
	assert.equal(i18n.t('settings.languageReady', { language: 'Español' }), 'Español está disponible');
});

test('every supported locale has complete catalog coverage', () => {
	SUPPORTED_LOCALES.forEach((locale) => {
		assert.deepEqual(findMissingMessageKeys(listMessageKeys(EN_MESSAGES), MESSAGE_CATALOGS[locale]), [], locale);
	});
});

test('loading status has reviewed text in every supported locale', () => {
	const translations = {
		en: 'Loading…',
		es: 'Cargando…',
		'pt-br': 'Carregando…',
		fr: 'Chargement…',
		de: 'Wird geladen…',
		ar: 'جارٍ التحميل…',
		ja: '読み込み中…',
		he: 'טוען…',
	};
	SUPPORTED_LOCALES.forEach((locale) => {
		assert.equal(MESSAGE_CATALOGS[locale].ui.loading, translations[locale], locale);
	});
});

test('shared UI text mapping has one stable key per reusable source label', () => {
	const labels = Object.keys(UI_TEXT_KEYS);
	assert.equal(labels.length, new Set(labels).size);
	assert.deepEqual(findMissingMessageKeys(Object.values(UI_TEXT_KEYS), EN_MESSAGES), []);
	assert.deepEqual(findMissingMessageKeys(Object.values(UI_TEXT_KEYS), ES_MESSAGES), []);
});
