import { moveRibbonGroupOrder } from '../app/ribbonGroupOrder.js';
import {
	OPEN_HAND_ICON_PATH,
	RIBBON_DRAG_HANDLE_ICONS,
	RIBBON_GROUP_KEYS,
} from '../core/constants.js';
import { t } from '../i18n/messages.js';
import { createActionTransferController } from './ActionTransferController.js';

const TRANSFER_TYPE = 'application/x-paint-ribbon-group';

const createGripIcon = (documentRef, iconKind = RIBBON_DRAG_HANDLE_ICONS.hand) => {
	const icon = documentRef.createElementNS('http://www.w3.org/2000/svg', 'svg');
	icon.setAttribute('class', 'icon');
	icon.setAttribute('viewBox', '0 0 20 20');
	icon.setAttribute('aria-hidden', 'true');
	icon.setAttribute('focusable', 'false');
	const grip = documentRef.createElementNS('http://www.w3.org/2000/svg', 'path');
	grip.setAttribute('d', iconKind === RIBBON_DRAG_HANDLE_ICONS.grip
		? 'M5 5h.1M10 5h.1M15 5h.1M5 10h.1M10 10h.1M15 10h.1M5 15h.1M10 15h.1M15 15h.1'
		: OPEN_HAND_ICON_PATH);
	grip.setAttribute('fill', 'none');
	grip.setAttribute('stroke', 'currentColor');
	grip.setAttribute('stroke-width', iconKind === RIBBON_DRAG_HANDLE_ICONS.grip ? '2' : '1');
	grip.setAttribute('stroke-linecap', 'round');
	grip.setAttribute('stroke-linejoin', 'round');
	icon.append(grip);
	return icon;
};

export const createRibbonGroupDragController = ({
	documentRef = globalThis.document,
	readOrder,
	applyOrder,
	saveSettings,
	readSettings = () => ({}),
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
		handle.setAttribute('aria-haspopup', 'menu');
		handle.setAttribute('aria-expanded', 'false');
		handle.title = handle.getAttribute('aria-label');
		handle.dataset.ribbonDragHandleIcon = readSettings().ribbonGroupDragHandleIcon;
		handle.append(createGripIcon(documentRef, handle.dataset.ribbonDragHandleIcon));
		handle.addEventListener('click', (event) => {
			if (event.detail === 0) {
				const rect = handle.getBoundingClientRect();
				const ContextMenuEvent = documentRef.defaultView?.MouseEvent || globalThis.MouseEvent;
				if (ContextMenuEvent) {
					handle.dispatchEvent(new ContextMenuEvent('contextmenu', {
						bubbles: true,
						cancelable: true,
						clientX: rect.left,
						clientY: rect.bottom,
					}));
				}
			}
			event.stopPropagation();
		}, {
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

	const refresh = () => {
		const settings = readSettings();
		if (settings.showRibbonGroupDragHandle === false) {
			ribbon.querySelectorAll('[data-ribbon-drag-handle]').forEach((handle) => handle.remove());
			return;
		}
		const iconKind = Object.values(RIBBON_DRAG_HANDLE_ICONS).includes(settings.ribbonGroupDragHandleIcon)
			? settings.ribbonGroupDragHandleIcon
			: RIBBON_DRAG_HANDLE_ICONS.hand;
		ribbon.querySelectorAll('.ribbon-group[data-ribbon-key]').forEach(createHandle);
		ribbon.querySelectorAll('[data-ribbon-drag-handle]').forEach((handle) => {
			if (handle.dataset.ribbonDragHandleIcon === iconKind) return;
			handle.dataset.ribbonDragHandleIcon = iconKind;
			handle.replaceChildren(createGripIcon(documentRef, iconKind));
		});
		updateHandleLabels();
	};

	refresh();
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
		refresh,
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
