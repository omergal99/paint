import assert from 'node:assert/strict';
import test from 'node:test';
import { createHistoryAutoSaveController } from '../../../js/app/historyAutoSave.js';

class FakeTimers {
	now = 0;
	nextId = 0;
	jobs = new Map();

	setTimeout = (callback, delay) => {
		const id = ++this.nextId;
		this.jobs.set(id, { callback, due: this.now + delay });
		return id;
	};

	clearTimeout = (id) => this.jobs.delete(id);

	async advance(milliseconds) {
		const target = this.now + milliseconds;
		while (true) {
			const next = [...this.jobs.entries()]
				.filter(([, job]) => job.due <= target)
				.sort((left, right) => left[1].due - right[1].due)[0];
			if (!next) break;
			const [id, job] = next;
			this.jobs.delete(id);
			this.now = job.due;
			await job.callback();
		}
		this.now = target;
	}
}

const createHarness = (preferences) => {
	const timers = new FakeTimers();
	let saves = 0;
	const controller = createHistoryAutoSaveController({
		getPreferences: () => preferences,
		saveCurrentToHistory: () => {
			saves += 1;
			return true;
		},
		now: () => timers.now,
		setTimeoutFn: timers.setTimeout,
		clearTimeoutFn: timers.clearTimeout,
		debounceMs: 700,
	});
	return { controller, timers, getSaves: () => saves };
};

test('History all-events autosave debounces document changes', async () => {
	const harness = createHarness({ autoSave: true, mode: 'all', intervalSeconds: 60 });
	harness.controller.onDocumentChanged();
	await harness.timers.advance(300);
	harness.controller.onDocumentChanged();
	await harness.timers.advance(699);
	assert.equal(harness.getSaves(), 0);
	await harness.timers.advance(1);
	assert.equal(harness.getSaves(), 1);
});

test('History action mode saves at its configured document-change threshold', async () => {
	const harness = createHarness({
		autoSave: true,
		mode: 'actions10',
		intervalSeconds: 60,
		actionsPerSave: 3,
	});
	for (let action = 0; action < 2; action += 1) harness.controller.onDocumentChanged();
	await harness.timers.advance(5000);
	assert.equal(harness.getSaves(), 0);
	harness.controller.onDocumentChanged();
	await harness.timers.advance(700);
	assert.equal(harness.getSaves(), 1);
});

test('History resets its action count when the configured threshold changes', async () => {
	const preferences = {
		autoSave: true,
		mode: 'actions10',
		intervalSeconds: 60,
		actionsPerSave: 3,
	};
	const harness = createHarness(preferences);
	harness.controller.onDocumentChanged();
	harness.controller.onDocumentChanged();
	preferences.actionsPerSave = 4;
	harness.controller.configure();
	for (let action = 0; action < 3; action += 1) harness.controller.onDocumentChanged();
	await harness.timers.advance(5000);
	assert.equal(harness.getSaves(), 0);
	harness.controller.onDocumentChanged();
	await harness.timers.advance(700);
	assert.equal(harness.getSaves(), 1);
});

test('History interval mode saves the latest change when its interval elapses', async () => {
	const harness = createHarness({ autoSave: true, mode: 'interval', intervalSeconds: 10 });
	harness.controller.onDocumentChanged();
	await harness.timers.advance(700);
	assert.equal(harness.getSaves(), 1);
	harness.controller.onDocumentChanged();
	await harness.timers.advance(9999);
	assert.equal(harness.getSaves(), 1);
	await harness.timers.advance(1);
	assert.equal(harness.getSaves(), 2);
});

test('History autosave does not create entries without document changes or after disabling', async () => {
	const preferences = { autoSave: true, mode: 'all', intervalSeconds: 60 };
	const harness = createHarness(preferences);
	await harness.timers.advance(120000);
	assert.equal(harness.getSaves(), 0);
	harness.controller.onDocumentChanged();
	preferences.autoSave = false;
	harness.controller.configure();
	await harness.timers.advance(1000);
	assert.equal(harness.getSaves(), 0);
});
