import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
	EN_MESSAGES,
	ANNOTATED_MESSAGE_KEYS,
	findInvalidAnnotatedMessages,
	getMessageTemplate,
	getMessageDefinition,
	listMessageKeys,
	RICH_TEXT_MESSAGE_KEYS,
} from '../js/i18n/messages.js';
import { MESSAGE_CATALOGS } from '../js/i18n/catalogs/allCatalogs.js';
import { inspectMessageAnnotations, isAnnotatedMessage } from '../js/i18n/messageAnnotations.js';
import { validateRichTextTranslations } from '../js/i18n/richText.js';
import { UI_TEXT_KEYS, UI_TEXT_PATTERNS } from '../js/i18n/uiText.js';
import { LOCALE_METADATA, SUPPORTED_LOCALES } from '../js/i18n/localeRegistry.js';

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const errors = [];
const englishKeys = new Set(listMessageKeys(EN_MESSAGES));

const readTemplate = (locale, catalog, key) => {
	try {
		return getMessageTemplate(catalog, key);
	} catch (error) {
		const issue = `${locale}: ${key} ${error.message}`;
		if (!errors.includes(issue)) errors.push(issue);
		return undefined;
	}
};

const checkCatalog = (locale, catalog) => {
	if (!catalog) {
		errors.push(`${locale}: ready locale has no catalog`);
		return;
	}
	for (const key of englishKeys) {
		if (readTemplate(locale, catalog, key) === undefined && getMessageDefinition(catalog, key) === undefined) {
			errors.push(`${locale}: missing ${key}`);
		}
	}
};

SUPPORTED_LOCALES.filter((locale) => LOCALE_METADATA[locale]?.status === 'ready')
	.forEach((locale) => checkCatalog(locale, MESSAGE_CATALOGS[locale]));

const placeholderPattern = /\{([A-Za-z0-9_.-]+)\}/g;
const extractPlaceholders = (template) => {
	const names = new Set();
	for (const match of template.matchAll(placeholderPattern)) names.add(match[1]);
	return [...names].sort();
};
const sortedSetDifference = (left, right) => left.filter((value) => !right.includes(value));

for (const key of englishKeys) {
	const englishTemplate = readTemplate('en', EN_MESSAGES, key);
	if (typeof englishTemplate !== 'string') continue;
	const englishPlaceholders = extractPlaceholders(englishTemplate);
	for (const locale of SUPPORTED_LOCALES.filter((value) => LOCALE_METADATA[value]?.status === 'ready')) {
		const template = readTemplate(locale, MESSAGE_CATALOGS[locale], key);
		if (typeof template !== 'string') continue;
		const placeholders = extractPlaceholders(template);
		const missing = sortedSetDifference(englishPlaceholders, placeholders);
		const unexpected = sortedSetDifference(placeholders, englishPlaceholders);
		if (missing.length) errors.push(`${locale}: ${key} missing interpolation placeholders: ${missing.join(', ')}`);
		if (unexpected.length) errors.push(`${locale}: ${key} unexpected interpolation placeholders: ${unexpected.join(', ')}`);
	}
}

for (const key of ANNOTATED_MESSAGE_KEYS) {
	const englishMessage = getMessageDefinition(EN_MESSAGES, key);
	const englishAnnotations = inspectMessageAnnotations(englishMessage);
	for (const locale of SUPPORTED_LOCALES.filter((value) => LOCALE_METADATA[value]?.status === 'ready')) {
		const message = getMessageDefinition(MESSAGE_CATALOGS[locale], key);
		if (!isAnnotatedMessage(message)) {
			errors.push(`${locale}: missing annotated message ${key}`);
			continue;
		}
		const annotations = inspectMessageAnnotations(message);
		const missingLinks = sortedSetDifference(englishAnnotations.namedLinks, annotations.namedLinks);
		const unexpectedLinks = sortedSetDifference(annotations.namedLinks, englishAnnotations.namedLinks);
		if (missingLinks.length) errors.push(`${locale}: ${key} missing named links: ${missingLinks.join(', ')}`);
		if (unexpectedLinks.length) errors.push(`${locale}: ${key} unexpected named links: ${unexpectedLinks.join(', ')}`);
	}
}
for (const key of RICH_TEXT_MESSAGE_KEYS) {
	errors.push(...validateRichTextTranslations({
		key,
		source: getMessageDefinition(EN_MESSAGES, key),
		translations: SUPPORTED_LOCALES
			.filter((locale) => locale !== 'en' && LOCALE_METADATA[locale]?.status === 'ready')
			.map((locale) => ({ locale, message: getMessageDefinition(MESSAGE_CATALOGS[locale], key) })),
	}));
}
for (const error of findInvalidAnnotatedMessages(EN_MESSAGES)) errors.push(`en: ${error}`);
for (const locale of SUPPORTED_LOCALES.filter((value) => LOCALE_METADATA[value]?.status === 'ready')) {
	for (const error of findInvalidAnnotatedMessages(MESSAGE_CATALOGS[locale])) errors.push(`${locale}: ${error}`);
}

for (const key of Object.values(UI_TEXT_KEYS)) {
	if (!englishKeys.has(key)) errors.push(`UI_TEXT_KEYS points to missing English key: ${key}`);
}
for (const { key } of UI_TEXT_PATTERNS) {
	if (!englishKeys.has(key)) errors.push(`UI_TEXT_PATTERNS points to missing English key: ${key}`);
}

const markup = fs.readFileSync(path.join(projectRoot, 'index.html'), 'utf8');
for (const key of markup.matchAll(/data-i18n="([^"]+)"/g)) {
	if (!englishKeys.has(key[1])) errors.push(`index.html references missing key: ${key[1]}`);
}
for (const key of markup.matchAll(/data-i18n-annotated="([^"]+)"/g)) {
	if (!ANNOTATED_MESSAGE_KEYS.includes(key[1])) errors.push(`index.html references missing annotated message: ${key[1]}`);
}
for (const key of markup.matchAll(/data-i18n-rich-text="([^"]+)"/g)) {
	if (!RICH_TEXT_MESSAGE_KEYS.includes(key[1])) errors.push(`index.html references missing rich text message: ${key[1]}`);
}

const walk = (directory) => fs.readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
	const fullPath = path.join(directory, entry.name);
	if (entry.isDirectory()) return walk(fullPath);
	return entry.name.endsWith('.js') ? [fullPath] : [];
});

for (const file of walk(path.join(projectRoot, 'js'))) {
	const source = fs.readFileSync(file, 'utf8');
	for (const match of source.matchAll(/\bt\(\s*(['"])([^'"]+)\1/g)) {
		if (!englishKeys.has(match[2])) errors.push(`${path.relative(projectRoot, file)} references missing key: ${match[2]}`);
	}
}
for (const attribute of markup.matchAll(/data-i18n-attr="([^"]+)"/g)) {
	for (const mapping of attribute[1].split(',')) {
		const key = mapping.split(':').slice(1).join(':').trim();
		if (key && !englishKeys.has(key)) errors.push(`index.html references missing key: ${key}`);
	}
}

if (errors.length > 0) {
	console.error(`i18n check failed (${errors.length} issue${errors.length === 1 ? '' : 's'}):`);
	errors.forEach((error) => console.error(`- ${error}`));
	process.exitCode = 1;
} else {
	const ready = SUPPORTED_LOCALES.filter((locale) => LOCALE_METADATA[locale]?.status === 'ready');
	console.log(`i18n check passed: ${ready.join(', ')} cover ${englishKeys.size} keys; ${Object.keys(UI_TEXT_KEYS).length} UI labels mapped.`);
}
