import { CUSTOM_ACTION_DEFINITIONS } from '../app/customActionCatalog.js';
import { t } from '../i18n/messages.js';

const ACTION_ID_TRANSFER_TYPE = 'application/x-paint-custom-action';

export const createCustomActionsSourceController = ({
	actionController,
	commandRegistry,
	openMenuAt,
	closeMenus,
	documentRef = globalThis.document,
} = {}) => {
	const menu = documentRef?.getElementById('custom-actions-context-menu');
	const menuButton = documentRef?.getElementById('custom-actions-context-toggle');
	const menuLabel = documentRef?.getElementById('custom-actions-context-label');
	const dropTarget = documentRef?.querySelector('.ribbon-group-custom-actions');

	if (!menu || !menuButton || !menuLabel || !dropTarget
		|| !actionController?.add || !actionController?.remove || !actionController?.isSelected
		|| !commandRegistry?.has || !openMenuAt || !closeMenus) {
		throw new TypeError('Custom Actions sources require the context menu, toolbar, and action controller.');
	}

	const eventController = new AbortController();
	const originalDraggable = new Map();
	let contextAction = null;
	let contextSource = null;

	const isInCustomActionsDialog = (element) => Boolean(element.closest?.('#custom-actions-dialog'));

	const findSourceDefinition = (button) => {
		if (!button || button.disabled || isInCustomActionsDialog(button)) return null;
		if (dropTarget.contains(button)) {
			return CUSTOM_ACTION_DEFINITIONS.find(({ id }) => id === button.dataset.customActionId) || null;
		}
		return CUSTOM_ACTION_DEFINITIONS.find(({ id, sourceSelector }) => (
			commandRegistry.has(id) && button.matches(sourceSelector)
		)) || null;
	};

	const addDraggableSources = () => {
		CUSTOM_ACTION_DEFINITIONS.forEach(({ id, sourceSelector }) => {
			if (!commandRegistry.has(id)) return;
			documentRef.querySelectorAll(sourceSelector).forEach((button) => {
				if (!originalDraggable.has(button)) {
					originalDraggable.set(button, button.getAttribute('draggable'));
				}
				button.draggable = true;
			});
		});
	};

	const updateContextMenu = (definition) => {
		contextAction = definition;
		const selected = actionController.isSelected(definition.id);
		const messageKey = selected ? 'ui.customActionRemove' : 'ui.customActionAdd';
		const label = t(messageKey, { action: t(definition.labelKey) });
		menuLabel.textContent = label;
		menuButton.setAttribute('aria-label', label);
		menuButton.dataset.actionState = selected ? 'remove' : 'add';
	};

	const handleContextMenu = (event) => {
		const button = event.target.closest?.('button');
		const definition = findSourceDefinition(button);
		if (!definition) return;

		event.preventDefault();
		contextSource = button;
		updateContextMenu(definition);
		const bounds = button.getBoundingClientRect();
		const x = event.clientX || bounds.left;
		const y = event.clientY || bounds.bottom;
		if (openMenuAt(menu, { x, y })) menuButton.focus();
	};

	const handleContextAction = () => {
		if (!contextAction) return;
		const isSelected = actionController.isSelected(contextAction.id);
		if (isSelected) actionController.remove(contextAction.id);
		else actionController.add(contextAction.id);
		closeMenus();
		contextSource?.focus();
		contextAction = null;
		contextSource = null;
	};

	const handleContextKeyDown = (event) => {
		if (event.key !== 'Escape') return;
		event.preventDefault();
		event.stopPropagation();
		closeMenus();
		contextSource?.focus();
		contextAction = null;
		contextSource = null;
	};

	const handleDragStart = (event) => {
		const button = event.target.closest?.('button');
		const definition = findSourceDefinition(button);
		if (!definition || !event.dataTransfer) return;
		event.dataTransfer.setData(ACTION_ID_TRANSFER_TYPE, definition.id);
		event.dataTransfer.setData('text/plain', definition.id);
		event.dataTransfer.effectAllowed = 'copy';
	};

	const isCustomActionDrag = (event) => (
		Array.from(event.dataTransfer?.types || []).includes(ACTION_ID_TRANSFER_TYPE)
	);

	const handleDragOver = (event) => {
		if (!event.target.closest?.('.ribbon-group-custom-actions') || !isCustomActionDrag(event)) return;
		event.preventDefault();
		if (event.dataTransfer) event.dataTransfer.dropEffect = 'copy';
		dropTarget.classList.add('custom-actions-drop-active');
	};

	const handleDrop = (event) => {
		if (!event.target.closest?.('.ribbon-group-custom-actions') || !isCustomActionDrag(event)) return;
		event.preventDefault();
		dropTarget.classList.remove('custom-actions-drop-active');
		const actionId = event.dataTransfer.getData(ACTION_ID_TRANSFER_TYPE);
		if (CUSTOM_ACTION_DEFINITIONS.some(({ id }) => id === actionId)) {
			actionController.add(actionId);
		}
	};

	const clearDropState = () => dropTarget.classList.remove('custom-actions-drop-active');

	addDraggableSources();
	menuButton.addEventListener('click', handleContextAction, { signal: eventController.signal });
	menu.addEventListener('keydown', handleContextKeyDown, { signal: eventController.signal });
	documentRef.addEventListener('contextmenu', handleContextMenu, { signal: eventController.signal });
	documentRef.addEventListener('dragstart', handleDragStart, { signal: eventController.signal });
	documentRef.addEventListener('dragover', handleDragOver, { signal: eventController.signal });
	documentRef.addEventListener('drop', handleDrop, { signal: eventController.signal });
	documentRef.addEventListener('dragend', clearDropState, { signal: eventController.signal });
	documentRef.documentElement?.addEventListener('paint:locale-change', () => {
		if (contextAction) updateContextMenu(contextAction);
	}, { signal: eventController.signal });

	return Object.freeze({
		destroy() {
			eventController.abort();
			closeMenus();
			originalDraggable.forEach((value, button) => {
				if (value === null) button.removeAttribute('draggable');
				else button.setAttribute('draggable', value);
			});
			originalDraggable.clear();
			clearDropState();
		},
	});
};
