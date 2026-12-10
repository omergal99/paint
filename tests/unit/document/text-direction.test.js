import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { createTextDocumentStore } from '../../../js/document/TextDocumentStore.js';
import {
	normalizeTextDirectionMode,
	resolveTextDirection,
	TEXT_DIRECTION_MODES,
} from '../../../js/document/textDirection.js';

test('text direction follows the first strong letter, ignoring numbers and punctuation', () => {
	assert.equal(resolveTextDirection(' 123 😀 العربية English'), TEXT_DIRECTION_MODES.rtl);
	assert.equal(resolveTextDirection('… ١٢ 😀 Paint שלום'), TEXT_DIRECTION_MODES.ltr);
	assert.equal(resolveTextDirection('  שלום Paint'), TEXT_DIRECTION_MODES.rtl);
	assert.equal(resolveTextDirection('123 😀'), TEXT_DIRECTION_MODES.ltr);
});

test('text direction modes normalize safely and committed text stores its resolved direction', () => {
	assert.equal(normalizeTextDirectionMode('rtl'), TEXT_DIRECTION_MODES.rtl);
	assert.equal(normalizeTextDirectionMode('invalid'), TEXT_DIRECTION_MODES.auto);
	const store = createTextDocumentStore();
	assert.equal(store.add({ text: 'שלום' }).direction, TEXT_DIRECTION_MODES.rtl);
	assert.equal(store.add({ text: 'Paint' }).direction, TEXT_DIRECTION_MODES.ltr);
});

test('text direction is available in the text editor and Tools settings only', () => {
	const html = readFileSync(new URL('../../../index.html', import.meta.url), 'utf8');
	const textTool = readFileSync(new URL('../../../js/tools/TextTool.js', import.meta.url), 'utf8');
	const settings = readFileSync(new URL('../../../js/app/settingsStore.js', import.meta.url), 'utf8');
	assert.doesNotMatch(html, /id="text-direction-mode"/);
	assert.match(html, /data-settings-tab="tools"/);
	assert.match(html, /id="text-tool-settings-link"/);
	assert.match(html, /id="setting-text-direction-mode"/);
	assert.match(textTool, /nextEditor\.dir = editorDirectionMode/);
	assert.match(textTool, /ctx\.setTextDirectionMode\(nextMode\)/);
	assert.match(textTool, /paint:text-direction-mode-change/);
	assert.match(settings, /textDirectionMode: isValidTextDirectionMode/);
});
