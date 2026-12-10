import { positionPopup } from './PopupPositioner.js';

const getEnabledOptions = (select) => [...select.options].filter((option) => !option.disabled);
const openDropdowns = new Set();

export const closePersistentDropdowns = () => {
	openDropdowns.forEach((dropdown) => dropdown.close());
};

export const createPersistentDropdown = ({
	select,
	documentRef = globalThis.document,
	labelledBy,
	emptyLabel = '',
	popupContent = null,
	wrapperId = '',
	triggerId = '',
	popupId = '',
	listboxId = '',
} = {}) => {
	if (!select || !documentRef?.createElement) {
		throw new TypeError('Persistent dropdown requires a select element and document');
	}

	const id = select.id;
	const name = select.name;
	const original = {
		id,
		className: select.className,
		title: select.title,
		ariaLabel: select.getAttribute('aria-label'),
		ariaLabelledBy: select.getAttribute('aria-labelledby'),
		tabIndex: select.getAttribute('tabindex'),
		dataTag: select.dataset?.tag,
	};
	const wrapper = documentRef.createElement('div');
	wrapper.className = `persistent-dropdown ${select.className || ''}`.trim();
	if (wrapperId) wrapper.id = wrapperId;
	if (name) wrapper.setAttribute('name', name);
	if (select.dataset?.tag) {
		wrapper.dataset.tag = select.dataset.tag;
		delete select.dataset.tag;
	}

	const trigger = documentRef.createElement('button');
	trigger.type = 'button';
	trigger.className = 'persistent-dropdown-trigger';
	// By default the original select id moves to the labelable trigger. A
	// composite dropdown can provide a separate trigger id and reserve the
	// original id for its wrapper.
	if (triggerId || id) trigger.id = triggerId || id;
	trigger.setAttribute('role', 'combobox');
	trigger.setAttribute('aria-haspopup', 'listbox');
	trigger.setAttribute('aria-expanded', 'false');
	trigger.setAttribute('data-i18n-ignore', '');
	if (labelledBy || select.getAttribute('aria-labelledby')) {
		trigger.setAttribute('aria-labelledby', labelledBy || select.getAttribute('aria-labelledby'));
	} else if (select.getAttribute('aria-label')) {
		trigger.setAttribute('aria-label', select.getAttribute('aria-label'));
	}
	trigger.title = select.title || '';

	const popup = documentRef.createElement('div');
	popup.className = 'persistent-dropdown-options';
	popup.hidden = true;
	if (popupId) popup.id = popupId;

	const listbox = documentRef.createElement('div');
	listbox.className = 'persistent-dropdown-listbox';
	listbox.setAttribute('role', 'listbox');
	if (listboxId || id) listbox.id = listboxId || `${id}-options`;
	trigger.setAttribute('aria-controls', listbox.id);

	const nativeId = id ? `${id}-native` : '';
	select.id = nativeId;
	select.classList?.add('persistent-dropdown-source');
	select.tabIndex = -1;
	select.setAttribute('aria-hidden', 'true');
	select.removeAttribute('aria-labelledby');
	select.removeAttribute('aria-label');

	const parent = select.parentNode;
	if (parent) parent.replaceChild(wrapper, select);
	if (popupContent) popup.append(popupContent);
	popup.append(listbox);
	wrapper.append(trigger, popup, select);

	let activeIndex = -1;
	let isOpen = false;
	let destroyed = false;
	const view = documentRef.defaultView;

	const positionOptions = () => {
		if (!isOpen || !view?.innerWidth || !view?.innerHeight
			|| typeof popup.getBoundingClientRect !== 'function') return;
		const previousVisibility = popup.style.visibility;
		popup.style.visibility = 'hidden';
		const triggerWidth = trigger.getBoundingClientRect().width;
		const maxWidth = Math.max(120, view.innerWidth - 24);
		popup.style.maxWidth = `${maxWidth}px`;
		popup.style.width = `${Math.min(Math.max(triggerWidth, 280), maxWidth)}px`;
		void popup.offsetWidth;
		const { width, height } = popup.getBoundingClientRect();
		const positioning = {
			popup,
			anchor: trigger,
			placement: 'below',
			rtl: documentRef.documentElement?.dir === 'rtl',
			viewportWidth: view.innerWidth,
			viewportHeight: view.innerHeight,
		};
		positionPopup({ ...positioning, width, height });
		popup.style.visibility = previousVisibility;
	};

	const restorePopup = () => {
		if (popup.parentNode !== wrapper) wrapper.append(popup);
		if (popup.style) {
			popup.style.position = '';
			popup.style.width = '';
			popup.style.maxWidth = '';
			popup.style.left = '';
			popup.style.right = '';
			popup.style.top = '';
			popup.style.visibility = '';
		}
	};

	const updateActive = (index, { scrollIntoView = true } = {}) => {
		const enabled = getEnabledOptions(select);
		if (!enabled.length) {
			activeIndex = -1;
			trigger.removeAttribute('aria-activedescendant');
			return;
		}
		activeIndex = Math.max(0, Math.min(enabled.length - 1, index));
		const active = enabled[activeIndex];
		const activeItem = listbox.children[[...select.options].indexOf(active)];
		trigger.setAttribute('aria-activedescendant', activeItem.id);
		[...listbox.children].forEach((option) => {
			option.classList.toggle('is-active', option === activeItem);
		});
		if (scrollIntoView) active.scrollIntoView?.({ block: 'nearest' });
	};

	const selectValue = (value, { dispatch = true } = {}) => {
		select.value = value;
		refresh();
		close({ restoreFocus: true });
		if (dispatch) {
			const EventConstructor = documentRef.defaultView?.Event || globalThis.Event;
			select.dispatchEvent(new EventConstructor('change', { bubbles: true }));
		}
	};

	const onOptionClick = (event) => {
		const option = event.target?.closest?.('.persistent-dropdown-option');
		if (!option || !listbox.contains(option) || option.disabled) return;
		selectValue(option.dataset.value);
	};

	const open = () => {
		if (trigger.disabled) return;
		closePersistentDropdowns();
		openDropdowns.add(api);
		isOpen = true;
		popup.style.position = 'fixed';
		popup.hidden = false;
		trigger.setAttribute('aria-expanded', 'true');
		positionOptions();
		const selectedIndex = getEnabledOptions(select).findIndex((option) => option.value === select.value);
		updateActive(selectedIndex >= 0 ? selectedIndex : 0, { scrollIntoView: false });
	};

	const close = ({ restoreFocus = false } = {}) => {
		isOpen = false;
		openDropdowns.delete(api);
		popup.hidden = true;
		trigger.setAttribute('aria-expanded', 'false');
		trigger.removeAttribute('aria-activedescendant');
		restorePopup();
		if (restoreFocus) trigger.focus();
	};

	const refresh = () => {
		const selected = [...select.options].find((option) => option.value === select.value);
		trigger.textContent = selected?.textContent || emptyLabel;
		trigger.title = selected?.title || select.title || selected?.textContent || emptyLabel;
		trigger.disabled = select.disabled;
		listbox.replaceChildren();
		[...select.options].forEach((option, index) => {
			const item = documentRef.createElement('button');
			item.type = 'button';
			item.id = `${listbox.id || id || 'dropdown'}-option-${index}`;
			item.className = 'persistent-dropdown-option';
			item.setAttribute('role', 'option');
			item.setAttribute('aria-selected', String(option.value === select.value));
			item.setAttribute('aria-disabled', String(option.disabled));
			item.setAttribute('data-i18n-ignore', '');
			item.dataset.value = option.value;
			item.disabled = option.disabled;
			item.textContent = option.textContent;
			item.title = option.title || option.textContent;
			listbox.append(item);
		});
		if (isOpen) {
			popup.hidden = false;
			trigger.setAttribute('aria-expanded', 'true');
			const selectedIndex = getEnabledOptions(select).findIndex((option) => option.value === select.value);
			updateActive(selectedIndex >= 0 ? selectedIndex : 0, { scrollIntoView: false });
			positionOptions();
		}
	};

	const moveActive = (direction) => {
		const enabled = getEnabledOptions(select);
		if (!enabled.length) return;
		const nextIndex = activeIndex < 0 ? 0 : (activeIndex + direction + enabled.length) % enabled.length;
		updateActive(nextIndex);
	};

	const onTriggerClick = () => isOpen ? close() : open();
	const onKeyDown = (event) => {
		if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
			event.preventDefault();
			if (!isOpen) open();
			else moveActive(event.key === 'ArrowDown' ? 1 : -1);
			return;
		}
		if (event.key === 'Home' || event.key === 'End') {
			if (!isOpen) return;
			event.preventDefault();
			updateActive(event.key === 'Home' ? 0 : getEnabledOptions(select).length - 1);
			return;
		}
		if (event.key === 'Enter' || event.key === ' ') {
			event.preventDefault();
			if (!isOpen) open();
			else if (activeIndex >= 0) selectValue(getEnabledOptions(select)[activeIndex].value);
			return;
		}
		if (event.key === 'Escape' && isOpen) {
			event.preventDefault();
			close({ restoreFocus: true });
		}
	};
	const onSourceChange = () => refresh();
	const onLocaleChange = () => refresh();
	const onDocumentPointerDown = (event) => {
		if (isOpen && !wrapper.contains?.(event.target) && !listbox.contains?.(event.target)) close();
	};
	trigger.addEventListener('click', onTriggerClick);
	trigger.addEventListener('keydown', onKeyDown);
	listbox.addEventListener('click', onOptionClick);
	select.addEventListener('change', onSourceChange);
	documentRef.addEventListener?.('pointerdown', onDocumentPointerDown, true);
	documentRef.documentElement?.addEventListener('paint:locale-change', onLocaleChange);
	view?.addEventListener?.('resize', positionOptions);
	view?.addEventListener?.('scroll', positionOptions, true);
	refresh();

	const api = {
		element: wrapper,
		trigger,
		popup,
		listbox,
		source: select,
		get value() { return select.value; },
		set value(value) { selectValue(value, { dispatch: false }); },
		get options() { return select.options; },
		get disabled() { return select.disabled; },
		set disabled(value) { select.disabled = Boolean(value); refresh(); },
		get title() { return trigger.title; },
		set title(value) { trigger.title = value; select.title = value; },
		addEventListener: (...args) => select.addEventListener(...args),
		removeEventListener: (...args) => select.removeEventListener(...args),
		focus: () => trigger.focus(),
		refresh,
		setValue: selectValue,
		close,
		destroy() {
			if (destroyed) return;
			destroyed = true;
			close();
			trigger.removeEventListener('click', onTriggerClick);
			trigger.removeEventListener('keydown', onKeyDown);
			listbox.removeEventListener('click', onOptionClick);
			select.removeEventListener('change', onSourceChange);
			documentRef.removeEventListener?.('pointerdown', onDocumentPointerDown, true);
			documentRef.documentElement?.removeEventListener('paint:locale-change', onLocaleChange);
			view?.removeEventListener?.('resize', positionOptions);
			view?.removeEventListener?.('scroll', positionOptions, true);
			if (parent) {
				wrapper.replaceWith(select);
				select.id = original.id;
				select.className = original.className;
				select.title = original.title;
				select.removeAttribute('aria-hidden');
				if (original.ariaLabel === null) select.removeAttribute('aria-label');
				else select.setAttribute('aria-label', original.ariaLabel);
				if (original.ariaLabelledBy === null) select.removeAttribute('aria-labelledby');
				else select.setAttribute('aria-labelledby', original.ariaLabelledBy);
				if (original.tabIndex === null) select.removeAttribute('tabindex');
				else select.setAttribute('tabindex', original.tabIndex);
				if (original.dataTag) select.dataset.tag = original.dataTag;
				wrapper.remove();
			} else {
				wrapper.remove();
			}
		},
	};
	return Object.freeze(api);
};
