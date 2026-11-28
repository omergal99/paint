import assert from 'node:assert/strict';
import test from 'node:test';
import { createActionTransferController } from '../../../js/ui/ActionTransferController.js';

const createEventTarget = () => {
	const listeners = new Map();
	return {
		addEventListener(type, listener, options = {}) {
			const handlers = listeners.get(type) || new Set();
			handlers.add(listener);
			listeners.set(type, handlers);
			options.signal?.addEventListener('abort', () => {
				const activeHandlers = listeners.get(type);
				activeHandlers?.delete(listener);
				if (activeHandlers?.size === 0) listeners.delete(type);
			}, { once: true });
		},
		removeEventListener(type, listener) {
			const handlers = listeners.get(type);
			handlers?.delete(listener);
			if (handlers?.size === 0) listeners.delete(type);
		},
		dispatch(type, event) {
			listeners.get(type)?.forEach((listener) => listener(event));
		},
		listenerCount() {
			return [...listeners.values()].reduce((total, handlers) => total + handlers.size, 0);
		},
	};
};

test('action transfer accepts a typed source, marks its target, and clears listeners on destroy', () => {
	const documentRef = createEventTarget();
	const source = { id: 'resizeCanvas' };
	const classes = new Set();
	const target = {
		classList: {
			toggle(name, active) {
				if (active) classes.add(name);
				else classes.delete(name);
			},
		},
	};
	const values = new Map();
	const dataTransfer = {
		types: [],
		setData(type, value) {
			values.set(type, value);
			this.types = [...values.keys()];
		},
		getData(type) { return values.get(type) || ''; },
	};
	let dropped = null;
	const targetChanges = [];
	const controller = createActionTransferController({
		documentRef,
		transferType: 'application/x-paint-action',
		getSource: (element) => element === source ? source : null,
		getTarget: (element) => element === target ? target : null,
		onDrop: (result) => { dropped = result; },
		onTargetChange: (element, active, draggedSource) => {
			targetChanges.push({ active, draggedSource });
			element.classList.toggle('drop-active', active);
		},
	});

	documentRef.dispatch('dragstart', { target: source, dataTransfer });
	assert.equal(dataTransfer.effectAllowed, 'copy');
	assert.equal(dataTransfer.getData('application/x-paint-action'), 'resizeCanvas');

	const dragOver = {
		target,
		dataTransfer,
		preventDefault() { this.defaultPrevented = true; },
	};
	documentRef.dispatch('dragover', dragOver);
	assert.equal(dragOver.defaultPrevented, true);
	assert.equal(dataTransfer.dropEffect, 'copy');
	assert.equal(classes.has('drop-active'), true);
	assert.deepEqual(targetChanges, [{
		active: true,
		draggedSource: source,
	}]);

	const drop = {
		target,
		dataTransfer,
		preventDefault() { this.defaultPrevented = true; },
	};
	documentRef.dispatch('drop', drop);
	assert.equal(drop.defaultPrevented, true);
	assert.equal(dropped.id, 'resizeCanvas');
	assert.equal(dropped.target, target);
	assert.equal(classes.has('drop-active'), false);
	assert.deepEqual(targetChanges[1], { active: false, draggedSource: source });

	controller.destroy();
	assert.equal(documentRef.listenerCount(), 0);
});
