// js/app/historyControls.js
// History preferences, the save-limit mirrors and history export/clear.
// Phase 3 modularisation: Settings owns the values, this module owns every
// control surface that writes or displays them.
import { renderSegmentedChoices } from '../ui/segmentedChoices.js';
import { t } from '../i18n/messages.js';
import {
	AUTOSAVE_MODES,
	AUTOSAVE_ACTION_QUICK_OPTIONS,
	DEFAULT_SETTINGS,
	HISTORY_AUTOSAVE_INTERVAL_OPTIONS,
	HISTORY_AUTOSAVE_MODES,
	HISTORY_LIMIT_OPTIONS,
	HISTORY_VIEWS,
	isValidAutoSaveActionsPerSave,
	isValidAutoSaveIntervalSeconds,
} from '../core/constants.js';
import {
  SESSION_AUTOSAVE_MODES,
  SESSION_SAVE_LIMIT_OPTIONS,
  SESSION_AUTOSAVE_INTERVAL_OPTIONS,
} from '../core/constants.js';

const setSettingsFieldDisabled = (id, disabled) => {
	const control = document.getElementById(id);
	if (!control) return;
	control.disabled = disabled;
	control.closest('.settings-field')?.setAttribute('aria-disabled', String(disabled));
};

const AUTOSAVE_INTERVAL_PRESET_LABEL_KEYS = Object.freeze({
	10: 'ui.sessionInterval10Seconds',
	30: 'ui.sessionInterval30Seconds',
	60: 'ui.sessionInterval1Minute',
	300: 'ui.sessionInterval5Minutes',
});

/**
 * @param {object} deps collaborators owned by main.js
 */
export const initHistoryControls = ({
  settingsStore,
  sidebar,
  statusBar,
  dialogService,
  readSettings,
  getHistoryPrefs,
  saveSettings,
  historyManager = null,
  setLocalizedText,
}) => {
	const readActionThreshold = (id, settingsKey) => {
		const current = Number(document.getElementById(id)?.value);
		if (isValidAutoSaveActionsPerSave(current)) return current;
		return Number(readSettings()[settingsKey] ?? DEFAULT_SETTINGS[settingsKey]);
	};
	const readIntervalSeconds = (id, settingsKey) => {
		const current = Number(document.getElementById(id)?.value);
		if (isValidAutoSaveIntervalSeconds(current)) return current;
		return Number(readSettings()[settingsKey] ?? DEFAULT_SETTINGS[settingsKey]);
	};
	const fillPresetButtons = ({
		containerSelector,
		values,
		valueDataKey,
		labelForValue,
		labelKeyForValue,
		ariaLabelForValue,
	} = {}) => {
		document.querySelectorAll(containerSelector).forEach((container) => {
			container.replaceChildren(...values.map((value) => {
				const button = document.createElement('button');
				button.type = 'button';
				button.className = 'autosave-quick-choice';
				button.dataset[valueDataKey] = String(value);
				button.textContent = labelForValue(value);
				button.setAttribute('aria-pressed', 'false');
				if (ariaLabelForValue) button.setAttribute('aria-label', ariaLabelForValue(value));
				if (labelKeyForValue) button.dataset.i18n = labelKeyForValue(value);
				return button;
			}));
		});
	};
	fillPresetButtons({
		containerSelector: '[data-history-autosave-actions-presets]',
		values: AUTOSAVE_ACTION_QUICK_OPTIONS,
		valueDataKey: 'historyAutosaveActionsPreset',
		labelForValue: String,
		ariaLabelForValue: (count) => t('ui.sessionAutoSaveActionsCount', { count }),
	});
	fillPresetButtons({
		containerSelector: '[data-session-autosave-actions-presets]',
		values: AUTOSAVE_ACTION_QUICK_OPTIONS,
		valueDataKey: 'sessionAutosaveActionsPreset',
		labelForValue: String,
		ariaLabelForValue: (count) => t('ui.sessionAutoSaveActionsCount', { count }),
	});
	fillPresetButtons({
		containerSelector: '[data-history-autosave-interval-presets]',
		values: HISTORY_AUTOSAVE_INTERVAL_OPTIONS,
		valueDataKey: 'historyAutosaveIntervalPreset',
		labelForValue: (seconds) => t(AUTOSAVE_INTERVAL_PRESET_LABEL_KEYS[seconds]),
		labelKeyForValue: (seconds) => AUTOSAVE_INTERVAL_PRESET_LABEL_KEYS[seconds],
	});
	fillPresetButtons({
		containerSelector: '[data-session-autosave-interval-presets]',
		values: SESSION_AUTOSAVE_INTERVAL_OPTIONS,
		valueDataKey: 'sessionAutosaveIntervalPreset',
		labelForValue: (seconds) => t(AUTOSAVE_INTERVAL_PRESET_LABEL_KEYS[seconds]),
		labelKeyForValue: (seconds) => AUTOSAVE_INTERVAL_PRESET_LABEL_KEYS[seconds],
	});
	let syncActionPresetButtons = () => {};
	let syncSessionActionPresetButtons = () => {};
	let syncIntervalPresetButtons = () => {};
	let syncSessionIntervalPresetButtons = () => {};
	const syncActionModeLabels = () => {
		[
			['setting-history-auto-save-mode', 'setting-history-auto-save-actions', 'historyAutoSaveActionsPerSave'],
			['setting-session-auto-save-mode', 'setting-session-auto-save-actions', 'sessionAutoSaveActionsPerSave'],
		].forEach(([modeId, actionsId, settingsKey]) => {
			const mode = document.getElementById(modeId);
			const option = mode?.querySelector(`option[value="${AUTOSAVE_MODES.actions10}"]`);
			if (!option) return;
			option.textContent = t('ui.sessionAutoSaveActionsCount', {
				count: readActionThreshold(actionsId, settingsKey),
			});
		});
		document.querySelectorAll(
			'[data-history-autosave-actions-presets] button, [data-session-autosave-actions-presets] button',
		).forEach((button) => {
			button.setAttribute('aria-label', t('ui.sessionAutoSaveActionsCount', {
				count: button.dataset.historyAutosaveActionsPreset
					?? button.dataset.sessionAutosaveActionsPreset,
			}));
		});
	};
	const syncAutoSaveQuickChoices = () => {
		syncActionPresetButtons();
		syncSessionActionPresetButtons();
		syncIntervalPresetButtons();
		syncSessionIntervalPresetButtons();
		syncActionModeLabels();
	};
	const bindQuickChoices = ({ inputId, buttonSelector, valueDataKey, onInput } = {}) => {
		const input = document.getElementById(inputId);
		const buttons = [...document.querySelectorAll(buttonSelector)];
		const sync = () => {
			const value = Number(input?.value);
			buttons.forEach((button) => {
				const selected = Number.isFinite(value) && Number(button.dataset[valueDataKey]) === value;
				button.classList.toggle('selected', selected);
				button.setAttribute('aria-pressed', String(selected));
				button.disabled = Boolean(input?.disabled);
			});
		};
		input?.addEventListener('input', () => {
			sync();
			onInput?.();
		});
		buttons.forEach((button) => button.addEventListener('click', () => {
			if (!input || input.disabled) return;
			input.value = button.dataset[valueDataKey];
			input.dispatchEvent(new Event('input', { bubbles: true }));
			input.dispatchEvent(new Event('change', { bubbles: true }));
		}));
		sync();
		return sync;
	};
	const syncSaveControlAvailability = () => {
		const historyAutoSave = document.getElementById('setting-history-auto-save');
		const historyMode = document.getElementById('setting-history-auto-save-mode');
		const historyActions = document.getElementById('setting-history-auto-save-actions');
		const sessionAutoSave = document.getElementById('setting-session-auto-save');
		const sessionMode = document.getElementById('setting-session-auto-save-mode');
		const sessionActions = document.getElementById('setting-session-auto-save-actions');
		const sessionEnabled = sessionAutoSave?.checked === true;

		setSettingsFieldDisabled(
			'setting-history-auto-save-mode',
			historyAutoSave?.checked === false,
		);
		setSettingsFieldDisabled(
			'setting-history-auto-save-interval',
			historyAutoSave?.checked === false || historyMode?.value !== AUTOSAVE_MODES.interval,
		);
		setSettingsFieldDisabled(
			'setting-history-auto-save-actions',
			historyAutoSave?.checked === false || historyMode?.value !== AUTOSAVE_MODES.actions10,
		);
		setSettingsFieldDisabled('setting-session-auto-save-mode', !sessionEnabled);
		setSettingsFieldDisabled('setting-session-save-limit', !sessionEnabled);
		setSettingsFieldDisabled(
			'setting-session-auto-save-interval',
			!sessionEnabled || sessionMode?.value !== AUTOSAVE_MODES.interval,
		);
		setSettingsFieldDisabled(
			'setting-session-auto-save-actions',
			!sessionEnabled || sessionMode?.value !== AUTOSAVE_MODES.actions10,
		);
		syncAutoSaveQuickChoices();
		renderSegmentedChoices();
	};

	const syncHistoryControls = (saved) => {
		const prefs = saved
			? {
				autoSave: saved.historyAutoSave !== false,
				mode: saved.historyAutoSaveMode === AUTOSAVE_MODES.legacyClose
					? AUTOSAVE_MODES.lifecycle
					: (HISTORY_AUTOSAVE_MODES.includes(saved.historyAutoSaveMode)
						? saved.historyAutoSaveMode
						: DEFAULT_SETTINGS.historyAutoSaveMode),
			}
			: getHistoryPrefs();
		const sessionSettings = saved || readSettings();
		const t1 = document.getElementById('history-auto-save-toggle');
		const t2 = document.getElementById('setting-history-auto-save');
		const m = document.getElementById('setting-history-auto-save-mode');
		const historyInterval = document.getElementById('setting-history-auto-save-interval');
		const historyActions = document.getElementById('setting-history-auto-save-actions');
		const restore = document.getElementById('setting-restore-last-image');
		if (t1) t1.checked = prefs.autoSave;
		if (t2) t2.checked = prefs.autoSave;
		if (m) m.value = prefs.mode;
		if (historyInterval) {
			const interval = Number(sessionSettings.historyAutoSaveIntervalSeconds
				?? DEFAULT_SETTINGS.historyAutoSaveIntervalSeconds);
			historyInterval.value = String(isValidAutoSaveIntervalSeconds(interval)
				? interval
				: DEFAULT_SETTINGS.historyAutoSaveIntervalSeconds);
		}
		if (historyActions) {
			const threshold = Number(sessionSettings.historyAutoSaveActionsPerSave
				?? DEFAULT_SETTINGS.historyAutoSaveActionsPerSave);
			historyActions.value = String(isValidAutoSaveActionsPerSave(threshold)
				? threshold
				: DEFAULT_SETTINGS.historyAutoSaveActionsPerSave);
		}
		if (restore) restore.checked = readSettings().restoreLastImage === true;
		const sessionAutoSave = document.getElementById('setting-session-auto-save');
		const sessionMode = document.getElementById('setting-session-auto-save-mode');
		const sessionLimit = document.getElementById('setting-session-save-limit');
		const sessionInterval = document.getElementById('setting-session-auto-save-interval');
		const sessionActions = document.getElementById('setting-session-auto-save-actions');
		if (sessionAutoSave) sessionAutoSave.checked = sessionSettings.sessionAutoSave !== false;
		if (sessionMode) {
			sessionMode.value = SESSION_AUTOSAVE_MODES.includes(sessionSettings.sessionAutoSaveMode)
				? sessionSettings.sessionAutoSaveMode
				: DEFAULT_SETTINGS.sessionAutoSaveMode;
		}
		if (sessionLimit) {
			const limit = Number(sessionSettings.sessionSaveLimit ?? DEFAULT_SETTINGS.sessionSaveLimit);
			sessionLimit.value = String(SESSION_SAVE_LIMIT_OPTIONS.includes(limit)
				? limit
				: DEFAULT_SETTINGS.sessionSaveLimit);
		}
		if (sessionInterval) {
			const interval = Number(sessionSettings.sessionAutoSaveIntervalSeconds
				?? DEFAULT_SETTINGS.sessionAutoSaveIntervalSeconds);
			sessionInterval.value = String(isValidAutoSaveIntervalSeconds(interval)
				? interval
				: DEFAULT_SETTINGS.sessionAutoSaveIntervalSeconds);
		}
		if (sessionActions) {
			const threshold = Number(sessionSettings.sessionAutoSaveActionsPerSave
				?? DEFAULT_SETTINGS.sessionAutoSaveActionsPerSave);
			sessionActions.value = String(isValidAutoSaveActionsPerSave(threshold)
				? threshold
				: DEFAULT_SETTINGS.sessionAutoSaveActionsPerSave);
		}
		const status = document.getElementById('history-auto-status');
		const modeKeys = {
			[AUTOSAVE_MODES.lifecycle]: 'ui.autoSaveLifecycle',
			[AUTOSAVE_MODES.all]: 'ui.allAutomaticEvents',
			[AUTOSAVE_MODES.interval]: 'ui.sessionAutoSaveInterval',
			[AUTOSAVE_MODES.manual]: 'ui.onlyManualShort',
		};
		if (prefs.autoSave && prefs.mode === AUTOSAVE_MODES.actions10) {
			if (status) {
				status.textContent = t('ui.sessionAutoSaveActionsCount', {
					count: readActionThreshold(
						'setting-history-auto-save-actions',
						'historyAutoSaveActionsPerSave',
					),
				});
				status.removeAttribute('data-i18n-runtime');
			}
		} else {
			setLocalizedText(status, prefs.autoSave ? (modeKeys[prefs.mode] ?? null) : 'ui.off');
		}
		syncSaveControlAvailability();
	}

	const syncHistoryLimitSelect = (value) => {
		const sidebarSel = document.getElementById('history-save-limit');
		const settingsSel = document.getElementById('setting-history-save-limit');
		if (sidebarSel) sidebarSel.value = String(value);
		if (settingsSel) settingsSel.value = String(value);
		const limitStatus = document.getElementById('history-limit-status');
		// Concise one-line summary (Phase 2 step-04): the row shows the plain
		// number; the Settings dialog keeps the worded "50 images" labels.
		if (value > 0) {
			if (limitStatus) {
				limitStatus.textContent = String(value);
				limitStatus.removeAttribute('data-i18n-runtime');
			}
		} else {
			setLocalizedText(limitStatus, 'ui.off');
		}
		renderSegmentedChoices();
	}

	const exportHistoryItem = async (session, index) => {
		const stamp = session.timestamp
			? new Date(session.timestamp).toISOString().replace(/[:.]/g, '-').slice(0, 19)
			: 'session-step';
		const name = `history-${index + 1}-${stamp}.png`;
		const a = document.createElement('a');
		a.href = session.dataUrl;
		a.download = name;
		document.body.appendChild(a);
		a.click();
		a.remove();
	}

	const exportSessionEntry = async (entry, index) => {
		const a = document.createElement('a');
		a.href = entry.dataUrl;
		a.download = `session-${index + 1}.png`;
		document.body.appendChild(a);
		a.click();
		a.remove();
	}

	const exportAllHistory = async () => {
		const sessionView = sidebar.historyView === HISTORY_VIEWS.session;
		if (sessionView) {
			const entries = sidebar.historyManager?.getSessionEntries?.() || [];
			if (!entries.length) {
				statusBar.flash(t('status.noSessionStepsToExport'));
				return;
			}
			for (let i = 0; i < entries.length; i += 1) {
				await exportSessionEntry(entries[i], i);
				await new Promise((resolve) => setTimeout(resolve, 250));
			}
			statusBar.flash(t('status.exportedSessionImages', { count: entries.length }));
			return;
		}
		if (!await sidebar.ensureHistoryReady()) return;
		const sessions = await sidebar.globalHistory.getSessions();
		if (!sessions.length) {
			statusBar.flash(t('status.noHistoryToExport'));
			return;
		}
		// Preferred: let the user pick a folder and write every image into it.
		if (window.showDirectoryPicker) {
			try {
				const dir = await window.showDirectoryPicker({ mode: 'readwrite' });
				for (let i = 0; i < sessions.length; i += 1) {
					const stamp = new Date(sessions[i].timestamp).toISOString().replace(/[:.]/g, '-').slice(0, 19);
					const name = `history-${sessions.length - i}-${stamp}.png`;
					const blob = await (await fetch(sessions[i].dataUrl)).blob();
					const handle = await dir.getFileHandle(name, { create: true });
					const writable = await handle.createWritable();
					await writable.write(blob);
					await writable.close();
				}
				statusBar.flash(`Exported ${sessions.length} images to folder`);
				return;
			} catch (err) {
				if (err && err.name === 'AbortError') return;
				console.warn('Directory export failed, falling back to downloads:', err);
			}
		}
		// Fallback: sequential downloads (newest first, matching grid order).
		for (let i = 0; i < sessions.length; i += 1) {
			await exportHistoryItem(sessions[i], sessions.length - 1 - i);
			await new Promise((resolve) => setTimeout(resolve, 250));
		}
		statusBar.flash(t('status.exportedImages', { count: sessions.length }));
	}

	// Phase 3 / step-01: Settings is the only owner of the save limit. Both selects
	// and the sidebar summary are views; IndexedDB keeps only the enforcement copy.
	const applyHistoryLimit = (val) => {
		const parsed = parseInt(val, 10);
		const safe = HISTORY_LIMIT_OPTIONS.includes(parsed)
			? parsed
			: Number(readSettings().historyLimit ?? DEFAULT_SETTINGS.historyLimit);
		settingsStore.set({ historyLimit: safe });
		syncHistoryLimitSelect(safe);
		if (sidebar?.globalHistory?.db) {
			sidebar.globalHistory.saveSettings(safe, safe > 0);
		}
	}

	// Startup restore + one-time migration: when the store still holds the default
	// and IndexedDB has another valid limit (someone changed it before the setting
	// existed), adopt the IndexedDB value so their choice is not lost.
	const restoreHistoryLimit = () => {
		const stored = Number(readSettings().historyLimit);
		const indexed = Number(sidebar.globalHistory.maxHistory);
		const migrateFromIndexedDb = stored === DEFAULT_SETTINGS.historyLimit
			&& HISTORY_LIMIT_OPTIONS.includes(indexed)
			&& indexed !== stored;
		const limit = migrateFromIndexedDb
			? indexed
			: (HISTORY_LIMIT_OPTIONS.includes(stored) ? stored : DEFAULT_SETTINGS.historyLimit);
		if (limit !== stored) settingsStore.set({ historyLimit: limit });
		syncHistoryLimitSelect(limit);
		if (limit !== indexed) sidebar.globalHistory.saveSettings(limit, limit > 0);
	}

	const applyHistoryState = () => {
		const { autoSave } = getHistoryPrefs();
		statusBar?.flash?.(t(autoSave ? 'status.historyAutoSaveOn' : 'status.historyAutoSaveOff'));
		syncHistoryControls();
	}

		// ---------- control wiring ----------
	const autoSaveToggle = document.getElementById('history-auto-save-toggle');
	const settingAutoSave = document.getElementById('setting-history-auto-save');
	const settingAutoMode = document.getElementById('setting-history-auto-save-mode');
	const settingAutoInterval = document.getElementById('setting-history-auto-save-interval');
	const settingAutoActions = document.getElementById('setting-history-auto-save-actions');
	const historyLimitSel = document.getElementById('history-save-limit');
	const settingLimit = document.getElementById('setting-history-save-limit');

	syncActionPresetButtons = bindQuickChoices({
		inputId: 'setting-history-auto-save-actions',
		buttonSelector: '[data-history-autosave-actions-preset]',
		valueDataKey: 'historyAutosaveActionsPreset',
		onInput: () => {
			syncActionModeLabels();
			renderSegmentedChoices();
		},
	});
	syncIntervalPresetButtons = bindQuickChoices({
		inputId: 'setting-history-auto-save-interval',
		buttonSelector: '[data-history-autosave-interval-preset]',
		valueDataKey: 'historyAutosaveIntervalPreset',
	});
	const persistHistoryPrefs = () => {
		const state = {
			historyAutoSave: autoSaveToggle ? autoSaveToggle.checked : (settingAutoSave ? settingAutoSave.checked : true),
			historyAutoSaveMode: settingAutoMode ? settingAutoMode.value : DEFAULT_SETTINGS.historyAutoSaveMode,
			historyAutoSaveIntervalSeconds: readIntervalSeconds(
				'setting-history-auto-save-interval',
				'historyAutoSaveIntervalSeconds',
			),
			historyAutoSaveActionsPerSave: readActionThreshold(
				'setting-history-auto-save-actions',
				'historyAutoSaveActionsPerSave',
			),
		};
		try {
			settingsStore.set(state);
		} catch (err) {
			console.warn('Unable to save history prefs:', err);
		}
	}

	const onAutoSaveChange = (event) => {
		const enabled = event?.target?.checked ?? settingAutoSave?.checked ?? autoSaveToggle?.checked ?? true;
		if (settingAutoSave) settingAutoSave.checked = enabled;
		if (autoSaveToggle) autoSaveToggle.checked = enabled;
		persistHistoryPrefs();
		applyHistoryState();
		saveSettings();
	};
	autoSaveToggle?.addEventListener('change', onAutoSaveChange);
	settingAutoSave?.addEventListener('change', onAutoSaveChange);
	settingAutoMode?.addEventListener('change', () => {
		persistHistoryPrefs();
		syncHistoryControls();
		renderSegmentedChoices();
	});
	settingAutoInterval?.addEventListener('change', () => {
		if (!settingAutoInterval.reportValidity()) {
			syncHistoryControls();
			return;
		}
		persistHistoryPrefs();
		renderSegmentedChoices();
	});
	settingAutoActions?.addEventListener('change', () => {
		if (!settingAutoActions.reportValidity()) {
			syncHistoryControls();
			return;
		}
		persistHistoryPrefs();
		syncHistoryControls();
		saveSettings();
	});
	const sessionAutoSave = document.getElementById('setting-session-auto-save');
	const sessionMode = document.getElementById('setting-session-auto-save-mode');
	const sessionLimit = document.getElementById('setting-session-save-limit');
	const sessionInterval = document.getElementById('setting-session-auto-save-interval');
	const sessionActions = document.getElementById('setting-session-auto-save-actions');
	syncSessionActionPresetButtons = bindQuickChoices({
		inputId: 'setting-session-auto-save-actions',
		buttonSelector: '[data-session-autosave-actions-preset]',
		valueDataKey: 'sessionAutosaveActionsPreset',
		onInput: () => {
			syncActionModeLabels();
			renderSegmentedChoices();
		},
	});
	syncSessionIntervalPresetButtons = bindQuickChoices({
		inputId: 'setting-session-auto-save-interval',
		buttonSelector: '[data-session-autosave-interval-preset]',
		valueDataKey: 'sessionAutosaveIntervalPreset',
	});
	const persistSessionPrefs = () => {
		const mode = sessionMode?.value || DEFAULT_SETTINGS.sessionAutoSaveMode;
		const limit = Number(sessionLimit?.value ?? DEFAULT_SETTINGS.sessionSaveLimit);
		const interval = readIntervalSeconds(
			'setting-session-auto-save-interval',
			'sessionAutoSaveIntervalSeconds',
		);
		const actionsPerSave = readActionThreshold(
			'setting-session-auto-save-actions',
			'sessionAutoSaveActionsPerSave',
		);
		settingsStore.set({
			sessionAutoSave: sessionAutoSave?.checked === true,
			sessionAutoSaveMode: SESSION_AUTOSAVE_MODES.includes(mode) ? mode : DEFAULT_SETTINGS.sessionAutoSaveMode,
			sessionSaveLimit: SESSION_SAVE_LIMIT_OPTIONS.includes(limit) ? limit : DEFAULT_SETTINGS.sessionSaveLimit,
			sessionAutoSaveIntervalSeconds: isValidAutoSaveIntervalSeconds(interval)
				? interval
				: DEFAULT_SETTINGS.sessionAutoSaveIntervalSeconds,
			sessionAutoSaveActionsPerSave: actionsPerSave,
		});
		historyManager?.configureSessionPersistence({
			enabled: sessionAutoSave?.checked === true,
			mode: SESSION_AUTOSAVE_MODES.includes(mode) ? mode : DEFAULT_SETTINGS.sessionAutoSaveMode,
			limit: SESSION_SAVE_LIMIT_OPTIONS.includes(limit) ? limit : DEFAULT_SETTINGS.sessionSaveLimit,
			intervalSeconds: isValidAutoSaveIntervalSeconds(interval)
				? interval
				: DEFAULT_SETTINGS.sessionAutoSaveIntervalSeconds,
			actionsPerSave,
		});
		syncSaveControlAvailability();
		saveSettings();
	};
	sessionAutoSave?.addEventListener('change', persistSessionPrefs);
	sessionMode?.addEventListener('change', persistSessionPrefs);
	sessionLimit?.addEventListener('change', persistSessionPrefs);
	sessionInterval?.addEventListener('change', () => {
		if (!sessionInterval.reportValidity()) {
			syncHistoryControls();
			return;
		}
		persistSessionPrefs();
	});
	sessionActions?.addEventListener('change', () => {
		if (!sessionActions.reportValidity()) {
			syncHistoryControls();
			return;
		}
		persistSessionPrefs();
	});
	document.getElementById('setting-restore-last-image')?.addEventListener('change', saveSettings);
	historyLimitSel?.addEventListener('change', (e) => applyHistoryLimit(e.target.value));
	settingLimit?.addEventListener('change', (e) => applyHistoryLimit(e.target.value));

	const localeTarget = document.documentElement;
	const onLocaleChange = () => syncHistoryControls();
	localeTarget?.addEventListener('paint:locale-change', onLocaleChange);

		// ---------- export / clear wiring ----------
	document.getElementById('history-export-all-btn')?.addEventListener('click', () => exportAllHistory());
	window.addEventListener('paint:history-export-item', (e) => {
		exportHistoryItem(e.detail.session, e.detail.index);
		statusBar.flash(t('status.historySaved'));
	});
	document.getElementById('settings-history-export-all')?.addEventListener('click', () => exportAllHistory());
	document.getElementById('settings-history-clear')?.addEventListener('click', async () => {
		const confirmed = await dialogService.confirm({
			title: t('history.clearTitle'),
			message: t('history.clearConfirm'),
			confirmLabel: t('history.clearTitle'),
			actionTag: 'clear-history',
			danger: true,
		});
		if (!confirmed) return;
		if (!await sidebar.ensureHistoryReady()) return;
		await sidebar.globalHistory.clearAll();
		if (sidebar.activeTab === HISTORY_VIEWS.history) await sidebar.refreshHistory();
		statusBar.flash(t('status.historyCleared'));
	});

  return Object.freeze({
    syncHistoryControls,
    syncHistoryLimitSelect,
    exportAllHistory,
    exportHistoryItem,
    applyHistoryLimit,
    restoreHistoryLimit,
    applyHistoryState,
    destroy: () => localeTarget?.removeEventListener('paint:locale-change', onLocaleChange),
  });
};
