import { CUSTOM_ACTION_DEFINITIONS } from '../app/customActionCatalog.js';
import { SHORTCUT_ACTIONS } from '../core/constants.js';
import { t } from '../i18n/messages.js';
import { createActionTransferController } from './ActionTransferController.js';

const ACTION_ID_TRANSFER_TYPE = 'application/x-paint-custom-action';

export const createCustomActionsSourceController = ({
	actionController,
	commandRegistry,
	openMenuAt,
	closeMenus,
	openBrushOptions,
	documentRef = globalThis.document,
} = {}) => {
	const menu = documentRef?.getElementById('custom-actions-context-menu');
	const menuButton = documentRef?.getElementById('custom-actions-context-toggle');
	const menuManageButton = documentRef?.getElementById('custom-actions-context-manage');
	const menuBrushOptionsButton = documentRef?.getElementById('custom-actions-context-brush-options');
	const menuLabel = documentRef?.getElementById('custom-actions-context-label');
	const dropTarget = documentRef?.querySelector('.ribbon-group-custom-actions');

	if (!menu || !menuButton || !menuManageButton || !menuBrushOptionsButton || !menuLabel || !dropTarget
		|| !actionController?.add || !actionController?.remove || !actionController?.isSelected
		|| !commandRegistry?.has || !openMenuAt || !closeMenus) {
		throw new TypeError('Custom Actions sources require the context menu, toolbar, and action controller.');
	}

	const eventController = new AbortController();
	const originalDraggable = new Map();
	const feedbackTimers = new Map();
	const feedbackTokens = new Map();
	let contextAction = null;
	let contextSource = null;
	let contextMenus = [];
	let duplicateDropTarget = null;

	const isInCustomActionsDialog = (element) => Boolean(element.closest?.('#custom-actions-dialog'));

	const findSourceDefinition = (button) => {
		if (!button || isInCustomActionsDialog(button)) return null;
		if (dropTarget.contains(button)) {
			return CUSTOM_ACTION_DEFINITIONS.find(({ id }) => id === button.dataset.customActionId) || null;
		}
		if (button.disabled || button.getAttribute('aria-disabled') === 'true') return null;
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
		menuBrushOptionsButton.hidden = definition.id !== SHORTCUT_ACTIONS.brushTool
			|| typeof openBrushOptions !== 'function';
	};

	const menusContaining = (element) => {
		const menus = [];
		let current = element?.closest?.('.action-menu');
		while (current) {
			menus.push(current);
			current = current.parentElement?.closest?.('.action-menu') || null;
		}
		return menus;
	};

	const clearContext = () => {
		contextSource?.removeAttribute('data-custom-action-context-active');
		contextAction = null;
		contextSource = null;
		contextMenus = [];
	};

	const findCustomActionButton = (actionId) => (
		[...dropTarget.querySelectorAll('[data-custom-action-id]')]
			.find((button) => button.dataset.customActionId === actionId) || null
	);

	const flashAction = (actionId) => {
		const button = findCustomActionButton(actionId);
		if (!button) return;
		const clearTimeoutRef = documentRef.defaultView?.clearTimeout?.bind(documentRef.defaultView)
			|| globalThis.clearTimeout;
		const setTimeoutRef = documentRef.defaultView?.setTimeout?.bind(documentRef.defaultView)
			|| globalThis.setTimeout;
		const previousTimer = feedbackTimers.get(button);
		if (previousTimer) clearTimeoutRef(previousTimer);
		const token = {};
		feedbackTokens.set(button, token);

		button.classList.remove('custom-action-drop-confirmed');
		const scheduleFrame = documentRef.defaultView?.requestAnimationFrame?.bind(documentRef.defaultView)
			|| ((callback) => callback());
		scheduleFrame(() => {
			if (eventController.signal.aborted || feedbackTokens.get(button) !== token || !button.isConnected) return;
			button.classList.add('custom-action-drop-confirmed');
			feedbackTimers.set(button, setTimeoutRef(() => {
				if (feedbackTokens.get(button) !== token) return;
				button.classList.remove('custom-action-drop-confirmed');
				feedbackTimers.delete(button);
				feedbackTokens.delete(button);
			}, 2000));
		});
	};

	const clearDuplicateDropTarget = () => {
		duplicateDropTarget?.classList.remove('custom-action-drop-duplicate');
		duplicateDropTarget = null;
	};

	const handleContextMenu = (event) => {
		const button = event.target.closest?.('button');
		const definition = findSourceDefinition(button);
		if (!definition) return;

		event.preventDefault();
		clearContext();
		contextSource = button;
		contextSource.setAttribute('data-custom-action-context-active', 'true');
		contextMenus = menusContaining(button);
		updateContextMenu(definition);
		const bounds = button.getBoundingClientRect();
		const x = event.clientX || bounds.left;
		const y = event.clientY || bounds.bottom;
		const keepOpen = definition.id === SHORTCUT_ACTIONS.brushTool ? [] : contextMenus;
		if (openMenuAt(menu, { x, y, keepOpen })) menuButton.focus();
		else clearContext();
	};

	const handleContextAction = () => {
		if (!contextAction) return;
		const action = contextAction;
		const source = contextSource;
		const isSelected = actionController.isSelected(action.id);
		if (isSelected) actionController.remove(action.id);
		else if (actionController.add(action.id)) flashAction(action.id);
		closeMenus(contextMenus);
		clearContext();
		(source?.isConnected ? source : documentRef.getElementById('custom-actions-manage'))?.focus();
	};

	const handleContextManage = () => {
		closeMenus();
		clearContext();
		actionController.open();
	};

	const handleBrushOptions = () => {
		if (contextAction?.id !== SHORTCUT_ACTIONS.brushTool || typeof openBrushOptions !== 'function') return;
		closeMenus();
		clearContext();
		openBrushOptions();
	};

	const handleContextKeyDown = (event) => {
		if (!contextAction || event.key !== 'Escape') return;
		event.preventDefault();
		event.stopPropagation();
		closeMenus(contextMenus);
		const source = contextSource;
		clearContext();
		source?.focus();
	};

	const clearDropState = () => {
		dropTarget.classList.remove('custom-actions-drop-active');
		clearDuplicateDropTarget();
	};
	const transferController = createActionTransferController({
		documentRef,
		transferType: ACTION_ID_TRANSFER_TYPE,
		getSource: (target) => {
			const definition = findSourceDefinition(target?.closest?.('button'));
			return definition && commandRegistry.has(definition.id) ? { id: definition.id } : null;
		},
		getTarget: (target) => (
			target?.closest?.('.ribbon-group-custom-actions') === dropTarget ? dropTarget : null
		),
		onDrop: ({ id }) => {
			if (!CUSTOM_ACTION_DEFINITIONS.some(({ id: actionId }) => actionId === id)
				|| !commandRegistry.has(id)) return;
			const alreadySelected = actionController.isSelected(id);
			const added = actionController.add(id);
			if (alreadySelected || added) flashAction(id);
		},
		onTargetChange: (target, active, source) => {
			target.classList.toggle('custom-actions-drop-active', active);
			clearDuplicateDropTarget();
			if (!active || !source?.id) return;
			duplicateDropTarget = findCustomActionButton(source.id);
			duplicateDropTarget?.classList.add('custom-action-drop-duplicate');
		},
	});
	const handleContextDismiss = (event) => {
		if (contextAction && !menu.contains(event.target)) clearContext();
	};

	addDraggableSources();
	menuButton.addEventListener('click', handleContextAction, { signal: eventController.signal });
	menuManageButton.addEventListener('click', handleContextManage, { signal: eventController.signal });
	menuBrushOptionsButton.addEventListener('click', handleBrushOptions, { signal: eventController.signal });
	documentRef.addEventListener('keydown', handleContextKeyDown, {
		capture: true,
		signal: eventController.signal,
	});
	documentRef.addEventListener('contextmenu', handleContextMenu, { signal: eventController.signal });
	documentRef.addEventListener('click', handleContextDismiss, { signal: eventController.signal });
	documentRef.documentElement?.addEventListener('paint:locale-change', () => {
		if (contextAction) updateContextMenu(contextAction);
	}, { signal: eventController.signal });

	return Object.freeze({
		destroy() {
			eventController.abort();
			transferController.destroy();
			closeMenus();
			originalDraggable.forEach((value, button) => {
				if (value === null) button.removeAttribute('draggable');
				else button.setAttribute('draggable', value);
			});
			originalDraggable.clear();
			const clearTimeoutRef = documentRef.defaultView?.clearTimeout?.bind(documentRef.defaultView)
				|| globalThis.clearTimeout;
			feedbackTimers.forEach((timer) => {
				clearTimeoutRef(timer);
			});
			feedbackTimers.forEach((_, button) => button.classList.remove('custom-action-drop-confirmed'));
			feedbackTimers.clear();
			feedbackTokens.clear();
			clearDropState();
		},
	});
};
