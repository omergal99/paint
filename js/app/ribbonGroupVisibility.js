import { EVENTS } from '../core/constants.js';

const isRibbonContent = (child) => (
	!child.classList.contains('ribbon-group-title') && child.id !== 'file-input'
);

export const createRibbonGroupVisibilityController = ({
	settingsStore,
	documentRef = globalThis.document,
	onPersistenceFailure,
} = {}) => {
	if (!settingsStore?.get || !settingsStore?.set || !settingsStore?.replace
		|| !documentRef?.querySelectorAll || typeof onPersistenceFailure !== 'function') {
		throw new TypeError('Ribbon group visibility requires settings, a document, and failure reporting.');
	}

	const findGroup = (groupKey) => [...documentRef.querySelectorAll('.ribbon-group[data-ribbon-key]')]
		.find((group) => group.dataset.ribbonKey === groupKey);

	const applyVisibility = (group, groupKey, visible) => {
		group.hidden = !visible;
		[...group.children].filter(isRibbonContent).forEach((child) => {
			child.hidden = !visible;
			child.style.display = visible ? '' : 'none';
		});
		const separator = group.nextElementSibling;
		if (separator?.classList.contains('separator')) {
			separator.style.display = visible ? '' : 'none';
		}
		const EventCtor = documentRef.defaultView?.CustomEvent || globalThis.CustomEvent;
		if (EventCtor) {
			(documentRef.documentElement || documentRef).dispatchEvent(new EventCtor(
				EVENTS.ribbonGroupVisibilityChange,
				{ detail: { groupKey, visible } },
			));
		}
	};

	const setVisibility = ({ groupKey, visible, settingsPatch = {} } = {}) => {
		if (typeof groupKey !== 'string' || !groupKey || typeof visible !== 'boolean'
			|| !settingsPatch || typeof settingsPatch !== 'object' || Array.isArray(settingsPatch)) {
			throw new TypeError('Ribbon visibility updates require a group key, boolean state, and settings patch.');
		}
		const group = findGroup(groupKey);
		if (!group) throw new Error(`Ribbon group "${groupKey}" is not available.`);

		const previous = settingsStore.get();
		const result = settingsStore.set({
			...settingsPatch,
			ribbonVisibility: {
				...(previous.ribbonVisibility || {}),
				[groupKey]: visible,
			},
		});
		if (!result.persisted) {
			const rollback = settingsStore.replace(previous);
			if (!rollback.persisted) {
				console.warn('Unable to roll back settings after a ribbon visibility save failure.');
			}
			onPersistenceFailure();
			return false;
		}

		applyVisibility(group, groupKey, visible);
		return true;
	};

	return Object.freeze({ setVisibility });
};
