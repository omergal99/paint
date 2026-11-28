import { CUSTOM_ACTION_DEFINITIONS, normalizeCustomActionIds } from '../app/customActionCatalog.js';
import { CUSTOM_ACTION_LAYOUTS } from '../core/constants.js';
import { t } from '../i18n/messages.js';

const findAction = (actionId) => CUSTOM_ACTION_DEFINITIONS.find(({ id }) => id === actionId);

export const createCustomActionsController = ({
	commandRegistry,
	settingsStore,
	statusBar,
	documentRef = globalThis.document,
} = {}) => {
	const toolbar = documentRef?.getElementById('custom-actions-toolbar');
	const dialog = documentRef?.getElementById('custom-actions-dialog');
	const availableList = documentRef?.getElementById('custom-actions-available');
	const selectedList = documentRef?.getElementById('custom-actions-selected');
	const layoutInputs = dialog?.querySelectorAll('input[name="custom-actions-layout"]');
	const emptyMessage = documentRef?.getElementById('custom-actions-empty');
	const manageButton = documentRef?.getElementById('custom-actions-manage');
	const saveButton = documentRef?.getElementById('custom-actions-save');
	const cancelButton = documentRef?.getElementById('custom-actions-cancel');

	if (!toolbar || !dialog || !availableList || !selectedList || !emptyMessage
		|| !manageButton || !saveButton || !cancelButton || !commandRegistry?.has
		|| !settingsStore || !statusBar?.flash) {
		throw new TypeError('Custom Actions requires its toolbar, dialog, lists, settings store, and status bar.');
	}

	const eventController = new AbortController();
	let draft = null;
	let draftLayout = null;
	let currentIds = normalizeCustomActionIds(settingsStore.get().customActions);
	let currentLayout = settingsStore.get().customActionsLayout;

	const availableDefinitions = () => CUSTOM_ACTION_DEFINITIONS
		.filter(({ id }) => commandRegistry?.has(id));

	const createIcon = (definition) => {
		if (!definition.iconSelector) {
			throw new Error(`Custom Action "${definition.id}" has no available icon source.`);
		}
		const source = documentRef.querySelector(definition.iconSelector)?.querySelector('svg.icon');
		if (!source) throw new Error(`Custom Action "${definition.id}" has no available icon source.`);
		const icon = source.cloneNode(true);
		icon.removeAttribute('id');
		icon.setAttribute('aria-hidden', 'true');
		icon.setAttribute('focusable', 'false');
		return icon;
	};

	const createActionLabel = (definition, className = 'custom-action-label') => {
		const label = documentRef.createElement('span');
		label.className = className;
		label.textContent = t(definition.labelKey);
		label.setAttribute('data-i18n-runtime', definition.labelKey);
		return label;
	};

	const renderToolbar = () => {
		const settings = settingsStore.get();
		currentIds = normalizeCustomActionIds(settings.customActions);
		currentLayout = settings.customActionsLayout;
		toolbar.dataset.layout = currentLayout;
		toolbar.hidden = currentIds.length === 0;
		const fragment = documentRef.createDocumentFragment();
		currentIds.forEach((id) => {
			const definition = findAction(id);
			if (!definition || !commandRegistry?.has(id)) return;
			const item = documentRef.createElement('li');
			item.className = 'custom-action-toolbar-item';
			const button = documentRef.createElement('button');
			button.type = 'button';
			button.className = 'rbtn custom-action-command';
			button.dataset.action = id;
			button.dataset.customActionId = id;
			button.dataset.tag = `custom-action-${id}`;
			button.title = t(definition.labelKey);
			const icon = createIcon(definition);
			if (icon) button.append(icon);
			button.append(createActionLabel(definition));
			item.append(button);
			fragment.append(item);
		});
		toolbar.replaceChildren(fragment);
	};

	const createControl = ({ actionId, type, messageKey, text, disabled = false }) => {
		const button = documentRef.createElement('button');
		button.type = 'button';
		button.className = `custom-action-control custom-action-control-${type}`;
		button.dataset.customActionControl = type;
		button.dataset.customActionId = actionId;
		button.dataset.tag = `custom-action-${type}-${actionId}`;
		button.textContent = text;
		button.disabled = disabled;
		button.setAttribute('aria-label', t(messageKey, { action: t(findAction(actionId).labelKey) }));
		return button;
	};

	const renderManager = ({ focusActionId, focusControl } = {}) => {
		if (!Array.isArray(draft)) return;
		const allowed = availableDefinitions();
		const selected = normalizeCustomActionIds(draft)
			.filter((id) => allowed.some((definition) => definition.id === id));
		draft = selected;
		layoutInputs?.forEach((input) => {
			input.checked = input.value === draftLayout;
		});

		const availableFragment = documentRef.createDocumentFragment();
		allowed.filter(({ id }) => !selected.includes(id)).forEach((definition) => {
			const item = documentRef.createElement('li');
			item.className = 'custom-action-available-item';
			const button = documentRef.createElement('button');
			button.type = 'button';
			button.className = 'custom-action-add';
			button.dataset.customActionAdd = definition.id;
			button.dataset.customActionId = definition.id;
			button.dataset.tag = `custom-action-add-${definition.id}`;
			button.draggable = true;
			button.setAttribute('aria-label', t('ui.customActionAdd', {
				action: t(definition.labelKey),
			}));
			const icon = createIcon(definition);
			if (icon) button.append(icon);
			button.append(createActionLabel(definition));
			item.append(button);
			availableFragment.append(item);
		});
		availableList.replaceChildren(availableFragment);

		const selectedFragment = documentRef.createDocumentFragment();
		selected.forEach((id, index) => {
			const definition = findAction(id);
			const item = documentRef.createElement('li');
			item.className = 'custom-action-selected-item';
			item.dataset.customActionItem = id;
			item.dataset.customActionId = id;
			item.draggable = true;
			const label = createActionLabel(definition, 'custom-action-name');
			item.append(label);
			item.append(createControl({
				actionId: id,
				type: 'up',
				messageKey: 'ui.customActionMoveUp',
				text: '↑',
				disabled: index === 0,
			}));
			item.append(createControl({
				actionId: id,
				type: 'down',
				messageKey: 'ui.customActionMoveDown',
				text: '↓',
				disabled: index === selected.length - 1,
			}));
			item.append(createControl({
				actionId: id,
				type: 'remove',
				messageKey: 'ui.customActionRemove',
				text: '×',
			}));
			selectedFragment.append(item);
		});
		selectedList.replaceChildren(selectedFragment);
		emptyMessage.hidden = selected.length > 0;

		if (focusActionId && focusControl === 'add') {
			availableList.querySelector(`[data-custom-action-add="${focusActionId}"]`)?.focus();
		} else if (focusActionId && focusControl) {
			const control = [...selectedList.querySelectorAll('[data-custom-action-control]')]
				.find((button) => (
					button.dataset.customActionId === focusActionId
					&& button.dataset.customActionControl === focusControl
				));
			control?.focus();
		}
	};

	const openManager = () => {
		if (dialog.open) return;
		draft = [...currentIds];
		draftLayout = currentLayout;
		renderManager();
		dialog.showModal();
		[...dialog.querySelectorAll('button:not(.settings-close):not(:disabled)')][0]?.focus();
	};

	const addAction = (actionId) => {
		if (!findAction(actionId) || !commandRegistry?.has(actionId) || draft.includes(actionId)) return;
		draft.push(actionId);
		renderManager({ focusActionId: actionId, focusControl: 'remove' });
	};

	const removeAction = (actionId) => {
		draft = draft.filter((id) => id !== actionId);
		renderManager({ focusActionId: actionId, focusControl: 'add' });
	};

	const moveAction = (actionId, direction) => {
		const index = draft.indexOf(actionId);
		const nextIndex = index + direction;
		if (index < 0 || nextIndex < 0 || nextIndex >= draft.length) return;
		[draft[index], draft[nextIndex]] = [draft[nextIndex], draft[index]];
		renderManager({ focusActionId: actionId, focusControl: direction < 0 ? 'down' : 'up' });
	};

	const handleDialogClick = (event) => {
		const addButton = event.target.closest?.('[data-custom-action-add]');
		if (addButton) {
			addAction(addButton.dataset.customActionAdd);
			return;
		}
		const control = event.target.closest?.('[data-custom-action-control]');
		if (!control || control.disabled) return;
		const actionId = control.dataset.customActionId;
		if (control.dataset.customActionControl === 'remove') removeAction(actionId);
		else moveAction(actionId, control.dataset.customActionControl === 'up' ? -1 : 1);
	};

	const handleDragStart = (event) => {
		const item = event.target.closest?.('[data-custom-action-id][draggable="true"]');
		if (!item || !event.dataTransfer) return;
		event.dataTransfer.setData('text/plain', item.dataset.customActionId);
		event.dataTransfer.effectAllowed = 'move';
	};

	const handleDragOver = (event) => {
		if (!event.target.closest?.('#custom-actions-selected')) return;
		event.preventDefault();
		if (event.dataTransfer) event.dataTransfer.dropEffect = 'move';
	};

	const handleDrop = (event) => {
		if (!event.target.closest?.('#custom-actions-selected')) return;
		const actionId = event.dataTransfer?.getData('text/plain');
		if (!findAction(actionId) || !commandRegistry?.has(actionId)) return;
		event.preventDefault();

		const target = event.target.closest?.('[data-custom-action-item]');
		if (target?.dataset.customActionItem === actionId) {
			event.preventDefault();
			return;
		}
		const next = draft.filter((id) => id !== actionId);
		let targetIndex = target ? next.indexOf(target.dataset.customActionItem) : next.length;
		if (targetIndex < 0) targetIndex = next.length;
		if (target && event.clientY > target.getBoundingClientRect().top + target.getBoundingClientRect().height / 2) {
			targetIndex += 1;
		}
		next.splice(targetIndex, 0, actionId);
		draft = next;
		renderManager({ focusActionId: actionId, focusControl: 'remove' });
	};

	const saveDraft = () => {
		const previousIds = currentIds;
		const previousLayout = currentLayout;
		const nextIds = normalizeCustomActionIds(draft);
		const result = settingsStore.set({
			customActions: nextIds,
			customActionsLayout: draftLayout,
		});
		if (!result.persisted) {
			settingsStore.set({
				customActions: previousIds,
				customActionsLayout: previousLayout,
			});
			draft = nextIds;
			renderManager();
			statusBar.flash(t('ui.customActionsSaveFailed'));
			return;
		}
		dialog.close();
	};

	const persistActionIds = (nextIds) => {
		const previous = normalizeCustomActionIds(settingsStore.get().customActions);
		const result = settingsStore.set({ customActions: nextIds });
		if (result.persisted) return true;
		settingsStore.set({ customActions: previous });
		statusBar.flash(t('ui.customActionsSaveFailed'));
		return false;
	};

	const addPinnedAction = (actionId) => {
		const current = normalizeCustomActionIds(settingsStore.get().customActions);
		if (!findAction(actionId) || !commandRegistry.has(actionId) || current.includes(actionId)) return false;
		return persistActionIds([...current, actionId]);
	};

	const removePinnedAction = (actionId) => {
		const current = normalizeCustomActionIds(settingsStore.get().customActions);
		if (!current.includes(actionId)) return false;
		return persistActionIds(current.filter((id) => id !== actionId));
	};

	manageButton?.addEventListener('click', openManager, { signal: eventController.signal });
	dialog.addEventListener('click', handleDialogClick, { signal: eventController.signal });
	dialog.addEventListener('change', (event) => {
		const input = event.target.closest?.('input[name="custom-actions-layout"]');
		if (input && Object.values(CUSTOM_ACTION_LAYOUTS).includes(input.value)) {
			draftLayout = input.value;
		}
	}, { signal: eventController.signal });
	dialog.addEventListener('dragstart', handleDragStart, { signal: eventController.signal });
	selectedList.addEventListener('dragover', handleDragOver, { signal: eventController.signal });
	selectedList.addEventListener('drop', handleDrop, { signal: eventController.signal });
	saveButton?.addEventListener('click', saveDraft, { signal: eventController.signal });
	cancelButton?.addEventListener('click', () => dialog.close(), { signal: eventController.signal });
	dialog.addEventListener('close', () => {
		draft = null;
		draftLayout = null;
	}, { signal: eventController.signal });
	documentRef.documentElement?.addEventListener('paint:locale-change', () => {
		renderToolbar();
		renderManager();
	}, { signal: eventController.signal });

	const unsubscribe = settingsStore.subscribe((settings) => {
		const nextIds = normalizeCustomActionIds(settings.customActions);
		const actionsChanged = nextIds.length !== currentIds.length
			|| nextIds.some((id, index) => id !== currentIds[index]);
		const layoutChanged = settings.customActionsLayout !== currentLayout;
		if (!actionsChanged && !layoutChanged) return;
		currentIds = nextIds;
		currentLayout = settings.customActionsLayout;
		renderToolbar();
		if (Array.isArray(draft)) {
			draft = [...nextIds];
			draftLayout = currentLayout;
			renderManager();
		}
	});
	renderToolbar();

	return Object.freeze({
		open: openManager,
		add: addPinnedAction,
		remove: removePinnedAction,
		isSelected: (actionId) => normalizeCustomActionIds(
			settingsStore.get().customActions,
		).includes(actionId),
		destroy() {
			unsubscribe();
			eventController.abort();
			if (dialog.open) dialog.close();
		},
	});
};
