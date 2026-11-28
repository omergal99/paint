import assert from 'node:assert/strict';
import test from 'node:test';
import { CUSTOM_ACTION_DEFINITIONS, isValidCustomActionList, normalizeCustomActionIds } from '../../../js/app/customActionCatalog.js';

test('Custom Actions exposes unique stable command IDs and rejects unknown or duplicate IDs', () => {
	const ids = CUSTOM_ACTION_DEFINITIONS.map(({ id }) => id);
	assert.equal(new Set(ids).size, ids.length);
	assert.ok(CUSTOM_ACTION_DEFINITIONS.every(({ iconSelector, sourceSelector }) => (
		typeof iconSelector === 'string' && typeof sourceSelector === 'string'
	)));
	assert.equal(isValidCustomActionList(['brushTool', 'undo']), true);
	assert.equal(isValidCustomActionList(['brushTool', 'unknown']), false);
	assert.equal(isValidCustomActionList(['brushTool', 'brushTool']), false);
	assert.equal(isValidCustomActionList('brushTool'), false);
});

test('Custom Actions normalization preserves eligible order while removing invalid entries', () => {
	assert.deepEqual(
		normalizeCustomActionIds(['brushTool', 'unknown', 'undo', 'brushTool']),
		['brushTool', 'undo'],
	);
	assert.deepEqual(normalizeCustomActionIds(null), []);
});
