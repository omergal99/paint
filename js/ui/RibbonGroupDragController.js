import { moveRibbonGroupOrder } from '../app/ribbonGroupOrder.js';
import { RIBBON_GROUP_KEYS } from '../core/constants.js';
import { t } from '../i18n/messages.js';
import { createActionTransferController } from './ActionTransferController.js';

const TRANSFER_TYPE = 'application/x-paint-ribbon-group';

const createGripIcon = (documentRef) => {
	const icon = documentRef.createElementNS('http://www.w3.org/2000/svg', 'svg');
	icon.setAttribute('class', 'icon');
	icon.setAttribute('viewBox', '0 0 16 16');
	icon.setAttribute('aria-hidden', 'true');
	icon.setAttribute('focusable', 'false');
	for (const y of [4, 8, 12]) {
		const line = documentRef.createElementNS('http://www.w3.org/2000/svg', 'path');
		line.setAttribute('d', `M3 ${y}h10`);
		line.setAttribute('fill', 'none');
		line.setAttribute('stroke', 'currentColor');
		line.setAttribute('stroke-width', '1.5');
		line.setAttribute('stroke-linecap', 'round');
		icon.append(line);
	}
	return icon;
};

export const createRibbonGroupDragController = ({
	documentRef = globalThis.document,
	readOrder,
	applyOrder,
	saveSettings,
} = {}) => {
	const ribbon = documentRef?.getElementById('ribbon');
	if (!ribbon || typeof readOrder !== 'function'
		|| typeof applyOrder !== 'function' || typeof saveSettings !== 'function') {
		throw new TypeError('Ribbon group dragging requires the ribbon, order, and persistence collaborators.');
	}

	const eventController = new AbortController();
	const createHandle = (group) => {
		const key = group.dataset.ribbonKey;
		const title = group.querySelector('.ribbon-group-title');
		const anchor = group.querySelector('[data-ribbon-drag-anchor]');
		const insertionPoint = title || (key === 'history' ? anchor : null);
		if (!insertionPoint || !RIBBON_GROUP_KEYS.includes(key)
			|| insertionPoint.querySelector('[data-ribbon-drag-handle]')) return;

		const handle = documentRef.createElement('button');
		handle.type = 'button';
		handle.className = 'ribbon-group-drag-handle';
		handle.dataset.ribbonDragHandle = '';
		handle.dataset.ribbonGroupKey = key;
		handle.draggable = true;
		const groupLabel = title?.querySelector('[data-i18n]')?.textContent.trim()
			|| title?.textContent.trim()
			|| (key === 'history' ? t('ribbon.groups.history') : key);
		handle.setAttribute('aria-label', t('ui.ribbonGroupDrag', { group: groupLabel }));
		handle.title = handle.getAttribute('aria-label');
		handle.append(createGripIcon(documentRef));
		handle.addEventListener('click', (event) => event.stopPropagation(), {
			signal: eventController.signal,
		});
		insertionPoint.prepend(handle);
	};

	const updateHandleLabels = () => {
		ribbon.querySelectorAll('[data-ribbon-drag-handle]').forEach((handle) => {
			const title = handle.closest('.ribbon-group')?.querySelector('.ribbon-group-title');
			const key = handle.dataset.ribbonGroupKey;
			const groupLabel = title?.querySelector('[data-i18n]')?.textContent.trim()
				|| title?.textContent.trim()
				|| (key === 'history' ? t('ribbon.groups.history') : key);
			const label = t('ui.ribbonGroupDrag', { group: groupLabel });
			handle.setAttribute('aria-label', label);
			handle.title = label;
		});
	};

	ribbon.querySelectorAll('.ribbon-group[data-ribbon-key]').forEach(createHandle);
	const transfer = createActionTransferController({
		documentRef,
		transferType: TRANSFER_TYPE,
		effectAllowed: 'move',
		dropEffect: 'move',
		getSource: (target) => {
			const handle = target?.closest?.('[data-ribbon-drag-handle]');
			const id = handle?.dataset.ribbonGroupKey;
			return RIBBON_GROUP_KEYS.includes(id) ? { id } : null;
		},
		getTarget: (target) => target?.closest?.('#ribbon > .ribbon-group[data-ribbon-key]') || null,
		onTargetChange: (target, active) => {
			target.classList.toggle('ribbon-group-drop-target', active);
		},
		onDrop: ({ id: sourceKey, target, event }) => {
			const targetKey = target.dataset.ribbonKey;
			if (sourceKey === targetKey) return;
			const position = documentRef.getElementById('app')?.dataset.ribbonPosition;
			const isVertical = position === 'left' || position === 'right';
			const bounds = target.getBoundingClientRect();
			const before = isVertical
				? event.clientY < bounds.top + bounds.height / 2
				: (documentRef.documentElement.dir === 'rtl'
					? event.clientX > bounds.left + bounds.width / 2
					: event.clientX < bounds.left + bounds.width / 2);
			const previousOrder = readOrder();
			const nextOrder = moveRibbonGroupOrder({
				order: previousOrder,
				sourceKey,
				targetKey,
				placement: before ? 'before' : 'after',
			});
			if (nextOrder.every((key, index) => key === previousOrder[index])) return;
			applyOrder(nextOrder);
			if (saveSettings() === false) {
				applyOrder(previousOrder);
				return;
			}
			documentRef.defaultView?.dispatchEvent(new CustomEvent('paint:ribbon-change'));
		},
	});

	documentRef.documentElement?.addEventListener('paint:locale-change', updateHandleLabels, {
		signal: eventController.signal,
	});

	return Object.freeze({
		destroy() {
			eventController.abort();
			transfer.destroy();
			ribbon.querySelectorAll('[data-ribbon-drag-handle]').forEach((handle) => handle.remove());
			ribbon.querySelectorAll('.ribbon-group-drop-target').forEach((group) => {
				group.classList.remove('ribbon-group-drop-target');
			});
		},
	});
};
