import { CUSTOM_ACTION_DEFINITIONS, normalizeCustomActionIds } from '../app/customActionCatalog.js';
import {
	CUSTOM_ACTION_DISPLAY_MODES,
	CUSTOM_ACTION_LAYOUTS,
	CUSTOM_ACTIONS_RIBBON_GROUP_KEY,
} from '../core/constants.js';
import { t } from '../i18n/messages.js';

const findAction = (actionId) => CUSTOM_ACTION_DEFINITIONS.find(({ id }) => id === actionId);

export const createCustomActionsController = ({
	commandRegistry,
	settingsStore,
	statusBar,
	ribbonGroupVisibility,
	documentRef = globalThis.document,
} = {}) => {
	const toolbar = documentRef?.getElementById('custom-actions-toolbar');
	const dialog = documentRef?.getElementById('custom-actions-dialog');
	const availableList = documentRef?.getElementById('custom-actions-available');
	const selectedList = documentRef?.getElementById('custom-actions-selected');
	const layoutSelect = documentRef?.getElementById('custom-actions-layout');
	const displaySelect = documentRef?.getElementById('custom-actions-display');
	const emptyMessage = documentRef?.getElementById('custom-actions-empty');
	const manageButton = documentRef?.getElementById('custom-actions-manage');
	const saveButton = documentRef?.getElementById('custom-actions-save');
	const cancelButton = documentRef?.getElementById('custom-actions-cancel');

	if (!toolbar || !dialog || !availableList || !selectedList || !layoutSelect || !displaySelect || !emptyMessage
		|| !manageButton || !saveButton || !cancelButton || !commandRegistry?.has
		|| !settingsStore || !statusBar?.flash || !ribbonGroupVisibility?.setVisibility) {
		throw new TypeError('Custom Actions requires its toolbar, dialog, lists, settings store, and status bar.');
	}

	const eventController = new AbortController();
	const MutationObserverCtor = documentRef.defaultView?.MutationObserver || globalThis.MutationObserver;
	const availabilityObserver = typeof MutationObserverCtor === 'function'
		? new MutationObserverCtor(() => syncToolbarAvailability())
		: null;
	let draft = null;
	let draftLayout = null;
	let draftDisplay = null;
	let currentIds = normalizeCustomActionIds(settingsStore.get().customActions);
	let currentLayout = settingsStore.get().customActionsLayout;
	let currentDisplay = settingsStore.get().customActionsDisplay;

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

	const createActionLabel = (definition, className = 'custom-action-label', labelKey = definition.labelKey) => {
		const label = documentRef.createElement('span');
		label.className = className;
		label.textContent = t(labelKey);
		label.setAttribute('data-i18n-runtime', labelKey);
		return label;
	};

	const syncToolbarAvailability = () => {
		toolbar.querySelectorAll('[data-custom-action-id]').forEach((button) => {
			const definition = findAction(button.dataset.customActionId);
			const sources = definition
				? [...documentRef.querySelectorAll(definition.sourceSelector)]
				: [];
			const disabled = sources.length > 0 && sources.every((source) => (
				source.disabled || source.getAttribute('aria-disabled') === 'true'
			));
			button.disabled = disabled;
			button.setAttribute('aria-disabled', String(disabled));
		});
	};

	const renderToolbar = () => {
		const settings = settingsStore.get();
		currentIds = normalizeCustomActionIds(settings.customActions);
		currentLayout = settings.customActionsLayout;
		currentDisplay = settings.customActionsDisplay;
		toolbar.dataset.layout = currentLayout;
		toolbar.dataset.display = currentDisplay;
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
			button.setAttribute('aria-label', t(definition.labelKey));
			const icon = createIcon(definition);
			if (icon) button.append(icon);
			if (currentDisplay === CUSTOM_ACTION_DISPLAY_MODES.labels) {
				button.append(createActionLabel(
					definition,
					'custom-action-label',
					definition.toolbarLabelKey || definition.labelKey,
				));
			}
			item.append(button);
			fragment.append(item);
		});
		toolbar.replaceChildren(fragment);
		syncToolbarAvailability();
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
		layoutSelect.value = draftLayout;
		displaySelect.value = draftDisplay;
		layoutSelect.dispatchEvent(new Event('change', { bubbles: true }));
		displaySelect.dispatchEvent(new Event('change', { bubbles: true }));

		const availableFragment = documentRef.createDocumentFragment();
		allowed.forEach((definition) => {
			const isSelected = selected.includes(definition.id);
			const item = documentRef.createElement('li');
			item.className = 'custom-action-available-item';
			const button = documentRef.createElement('button');
			button.type = 'button';
			button.className = 'custom-action-add';
			button.classList.toggle('is-selected', isSelected);
			button.dataset.customActionAdd = definition.id;
			button.dataset.customActionId = definition.id;
			button.dataset.tag = `custom-action-add-${definition.id}`;
			button.draggable = true;
			button.setAttribute('aria-pressed', String(isSelected));
			button.setAttribute('aria-label', t(isSelected ? 'ui.customActionRemove' : 'ui.customActionAdd', {
				action: t(definition.labelKey),
			}));
			const icon = createIcon(definition);
			if (icon) button.append(icon);
			button.append(createActionLabel(definition));
			if (isSelected) {
				const indicator = documentRef.createElement('span');
				indicator.className = 'custom-action-added-indicator';
				indicator.textContent = '✓';
				indicator.setAttribute('aria-hidden', 'true');
				button.append(indicator);
			}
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
		draftDisplay = currentDisplay;
		renderManager();
		dialog.showModal();
		availableList.querySelector('[data-custom-action-add]:not(:disabled)')?.focus();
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
			if (draft.includes(addButton.dataset.customActionAdd)) removeAction(addButton.dataset.customActionAdd);
			else addAction(addButton.dataset.customActionAdd);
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
		const previous = settingsStore.get();
		const nextIds = normalizeCustomActionIds(draft);
		const settingsPatch = {
			customActions: nextIds,
			customActionsLayout: draftLayout,
			customActionsDisplay: draftDisplay,
		};
		const addedAction = nextIds.some((id) => !currentIds.includes(id));
		const persisted = addedAction
			? ribbonGroupVisibility.setVisibility({
				groupKey: CUSTOM_ACTIONS_RIBBON_GROUP_KEY,
				visible: true,
				settingsPatch,
			})
			: settingsStore.set(settingsPatch).persisted;
		if (!persisted) {
			if (!addedAction) {
				settingsStore.replace(previous);
				statusBar.flash(t('ui.customActionsSaveFailed'));
			}
			draft = nextIds;
			renderManager();
			return;
		}
		dialog.close();
	};

	const persistActionIds = (nextIds) => {
		const previous = settingsStore.get();
		const current = normalizeCustomActionIds(previous.customActions);
		const addedAction = nextIds.some((id) => !current.includes(id));
		const persisted = addedAction
			? ribbonGroupVisibility.setVisibility({
				groupKey: CUSTOM_ACTIONS_RIBBON_GROUP_KEY,
				visible: true,
				settingsPatch: { customActions: nextIds },
			})
			: settingsStore.set({ customActions: nextIds }).persisted;
		if (persisted) return true;
		if (!addedAction) {
			settingsStore.replace(previous);
			statusBar.flash(t('ui.customActionsSaveFailed'));
		}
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

	manageButton?.addEventListener('click', (event) => {
		event.stopPropagation();
		openManager();
	}, { signal: eventController.signal });
	dialog.addEventListener('click', handleDialogClick, { signal: eventController.signal });
	dialog.addEventListener('change', (event) => {
		if (event.target === layoutSelect && Object.values(CUSTOM_ACTION_LAYOUTS).includes(layoutSelect.value)) {
			draftLayout = layoutSelect.value;
		}
		if (event.target === displaySelect && Object.values(CUSTOM_ACTION_DISPLAY_MODES).includes(displaySelect.value)) {
			draftDisplay = displaySelect.value;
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
		draftDisplay = null;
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
		const displayChanged = settings.customActionsDisplay !== currentDisplay;
		if (!actionsChanged && !layoutChanged && !displayChanged) return;
		currentIds = nextIds;
		currentLayout = settings.customActionsLayout;
		currentDisplay = settings.customActionsDisplay;
		renderToolbar();
		if (Array.isArray(draft)) {
			draft = [...nextIds];
			draftLayout = currentLayout;
			draftDisplay = currentDisplay;
			renderManager();
		}
	});

	const observedSources = new Set();
	CUSTOM_ACTION_DEFINITIONS.forEach(({ sourceSelector }) => {
		documentRef.querySelectorAll(sourceSelector).forEach((source) => {
			if (observedSources.has(source)) return;
			observedSources.add(source);
			availabilityObserver?.observe(source, {
				attributes: true,
				attributeFilter: ['disabled', 'aria-disabled'],
			});
		});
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
			availabilityObserver?.disconnect();
			eventController.abort();
			if (dialog.open) dialog.close();
		},
	});
};
