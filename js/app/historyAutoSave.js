import {
	AUTOSAVE_ACTIONS_PER_SAVE,
	AUTOSAVE_MODES,
	isValidAutoSaveActionsPerSave,
	isValidAutoSaveIntervalSeconds,
} from '../core/constants.js';
import { getDiagnosticsService } from '../services/DiagnosticsService.js';

const isChangeDrivenMode = (mode) => [
	AUTOSAVE_MODES.all,
	AUTOSAVE_MODES.interval,
	AUTOSAVE_MODES.actions10,
].includes(mode);

export const createHistoryAutoSaveController = ({
	getPreferences,
	saveCurrentToHistory,
	now = () => Date.now(),
	setTimeoutFn = globalThis.setTimeout,
	clearTimeoutFn = globalThis.clearTimeout,
	debounceMs = 700,
} = {}) => {
	let timer = null;
	let pending = false;
	let saving = false;
	let actionCount = 0;
	let lastSavedAt = 0;
	let lastConfiguration = null;

	const readConfiguration = () => {
		const preferences = getPreferences?.() || {};
		const intervalSeconds = Number(preferences.intervalSeconds);
		const configuredActionsPerSave = Number(preferences.actionsPerSave);
		return {
			enabled: preferences.autoSave === true,
			mode: preferences.mode,
			intervalSeconds: isValidAutoSaveIntervalSeconds(intervalSeconds)
				? intervalSeconds
				: 60,
			actionsPerSave: isValidAutoSaveActionsPerSave(configuredActionsPerSave)
				? configuredActionsPerSave
				: AUTOSAVE_ACTIONS_PER_SAVE,
		};
	};

	const clearTimer = () => {
		if (timer === null) return;
		clearTimeoutFn(timer);
		timer = null;
	};

	const schedulePending = ({ replace = false } = {}) => {
		if (!pending || saving || timer !== null && !replace) return;
		clearTimer();
		const configuration = readConfiguration();
		if (!configuration.enabled || !isChangeDrivenMode(configuration.mode)) {
			pending = false;
			return;
		}
		const delay = configuration.mode === AUTOSAVE_MODES.interval && lastSavedAt
			? Math.max(0, configuration.intervalSeconds * 1000 - (now() - lastSavedAt))
			: debounceMs;
		timer = setTimeoutFn(() => {
			timer = null;
			return persistPending();
		}, delay);
	};

	const persistPending = async () => {
		const diagnostics = getDiagnosticsService();
		diagnostics.record('history-autosave', 'persist-start', { pending, saving });
		if (!pending || saving) {
			diagnostics.record('history-autosave', 'persist-skipped', { pending, saving });
			return false;
		}
		const configuration = readConfiguration();
		if (!configuration.enabled || !isChangeDrivenMode(configuration.mode)) {
			pending = false;
			diagnostics.record('history-autosave', 'persist-disabled', { mode: configuration.mode });
			return false;
		}
		pending = false;
		saving = true;
		diagnostics.record('history-autosave', 'capture-start', {});
		try {
			const saved = await saveCurrentToHistory?.();
			if (saved === true) lastSavedAt = now();
			diagnostics.record('history-autosave', 'capture-end', { saved });
			return saved === true;
		} catch (error) {
			console.warn('Unable to auto-save current document to history:', error);
			diagnostics.record('history-autosave', 'capture-error', { error: String(error) });
			return false;
		} finally {
			saving = false;
			diagnostics.record('history-autosave', 'persist-end', { pending });
			if (pending) schedulePending();
		}
	};

	const configure = () => {
		const configuration = readConfiguration();
		if (lastConfiguration
			&& lastConfiguration.enabled === configuration.enabled
			&& lastConfiguration.mode === configuration.mode
			&& lastConfiguration.intervalSeconds === configuration.intervalSeconds
			&& lastConfiguration.actionsPerSave === configuration.actionsPerSave) return;
		const previousMode = lastConfiguration?.mode;
		const actionThresholdChanged = lastConfiguration
			&& lastConfiguration.actionsPerSave !== configuration.actionsPerSave;
		lastConfiguration = configuration;
		clearTimer();
		if (!configuration.enabled || !isChangeDrivenMode(configuration.mode)) {
			pending = false;
			actionCount = 0;
			return;
		}
		if (previousMode !== configuration.mode || actionThresholdChanged) {
			pending = false;
			actionCount = 0;
		} else if (pending) {
			schedulePending();
		}
	};

	const onDocumentChanged = () => {
		getDiagnosticsService().record('history-autosave', 'document-changed', { saving, pending, actionCount });
		const configuration = readConfiguration();
		if (!configuration.enabled) return;
		if (configuration.mode === AUTOSAVE_MODES.all) {
			pending = true;
			schedulePending({ replace: true });
			return;
		}
		if (configuration.mode === AUTOSAVE_MODES.interval) {
			pending = true;
			schedulePending();
			return;
		}
		if (configuration.mode === AUTOSAVE_MODES.actions10) {
			actionCount += 1;
			if (actionCount >= configuration.actionsPerSave) {
				actionCount = 0;
				pending = true;
				schedulePending({ replace: true });
			}
		}
	};

	const flush = () => {
		clearTimer();
		return persistPending();
	};

	const cancel = () => {
		clearTimer();
		pending = false;
		actionCount = 0;
	};

	configure();
	return Object.freeze({
		configure,
		onDocumentChanged,
		flush,
		cancel,
	});
};
