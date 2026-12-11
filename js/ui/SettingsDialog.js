// Functional settings-dialog seam. It standardizes tab roles, panel
// visibility, focus restoration, and URL-facing change notifications while
// the composition root keeps feature-specific settings persistence.
import { KEYBOARD_KEYS } from '../core/constants.js';
import { getDiagnosticsService } from '../services/DiagnosticsService.js';

export const createSettingsDialog = ({
  dialog,
  tabs = [],
  panels = [],
  onChange = () => {},
} = {}) => {
  const tabList = [...tabs];
  const panelList = [...panels];
  let activeTab = tabList.find((tab) => tab.classList.contains('active'))?.dataset.settingsTab || 'general';
  let returnFocus = null;
  let highlightedRow = null;
  let highlightTimer = 0;

  const clearHighlight = () => {
    if (highlightTimer) globalThis.clearTimeout(highlightTimer);
    highlightTimer = 0;
    highlightedRow?.classList.remove('settings-target-highlight');
    highlightedRow = null;
  };

  const sync = (name = activeTab) => {
    activeTab = tabList.some((tab) => tab.dataset.settingsTab === name) ? name : 'general';
    tabList.forEach((tab) => {
      const selected = tab.dataset.settingsTab === activeTab;
      const panelId = `settings-panel-${tab.dataset.settingsTab}`;
      tab.setAttribute('role', 'tab');
      tab.setAttribute('aria-selected', String(selected));
      tab.setAttribute('tabindex', selected ? '0' : '-1');
      tab.setAttribute('aria-controls', panelId);
      tab.classList.toggle('active', selected);
    });
    panelList.forEach((panel) => {
      const panelId = `settings-panel-${panel.dataset.settingsPanel}`;
      if (!panel.id) panel.id = panelId;
      panel.setAttribute('role', 'tabpanel');
      panel.setAttribute('aria-labelledby', `settings-tab-${panel.dataset.settingsPanel}`);
      panel.hidden = panel.dataset.settingsPanel !== activeTab;
    });
    tabList.forEach((tab) => {
      if (!tab.id) tab.id = `settings-tab-${tab.dataset.settingsTab}`;
    });
  };

  const setTab = (name) => {
    sync(name);
    onChange(activeTab);
    return activeTab;
  };

  const open = (name = 'general', trigger = document.activeElement) => {
    getDiagnosticsService().record('settings', 'dialog-open', { tab: name });
    returnFocus = trigger instanceof HTMLElement ? trigger : null;
    if (!dialog?.open) dialog?.showModal();
    setTab(name);
    // Native dialog autofocus selects the first focusable control, which is
    // the settings search field in our header. Keep initial focus on the
    // selected tab so opening Settings never starts typing into search.
    const focusTarget = tabList.find((tab) => tab.dataset.settingsTab === activeTab)
      || dialog?.querySelector('.settings-close');
    focusTarget?.focus?.({ preventScroll: true });
  };

  const close = () => dialog?.close();

  const openSetting = ({
    tab = 'general',
    controlId,
    highlightGroupId,
    trigger = document.activeElement,
  } = {}) => {
    clearHighlight();
    open(tab, trigger);
    if (!controlId) return;
    const focusControl = () => {
      const control = dialog?.querySelector?.(`#${controlId}`);
      if (!control) return;
      const target = (highlightGroupId && dialog?.querySelector?.(`#${highlightGroupId}`))
        || control.closest?.('.settings-field, .checkbox-row')
        || control;
      target.scrollIntoView?.({ block: 'center', behavior: 'auto' });
      target.classList.add('settings-target-highlight');
      highlightedRow = target;
      control.focus?.({ preventScroll: true });
      highlightTimer = globalThis.setTimeout(clearHighlight, 1500);
    };
    if (typeof globalThis.requestAnimationFrame === 'function') {
      globalThis.requestAnimationFrame(focusControl);
    } else {
      globalThis.setTimeout(focusControl, 0);
    }
  };

  const bind = () => {
    const tabListEl = tabList[0]?.parentElement;
    tabListEl?.setAttribute('role', 'tablist');
    tabList.forEach((tab) => {
      tab.addEventListener('click', () => setTab(tab.dataset.settingsTab));
      tab.addEventListener('keydown', (event) => {
        if (!KEYBOARD_KEYS.arrows.includes(event.key)) return;
        event.preventDefault();
        const index = tabList.indexOf(tab);
        const forward = event.key === KEYBOARD_KEYS.arrowDown || event.key === KEYBOARD_KEYS.arrowRight;
        const nextIndex = forward
          ? (index + 1) % tabList.length
          : (index - 1 + tabList.length) % tabList.length;
        const next = tabList[nextIndex];
        setTab(next.dataset.settingsTab);
        next.focus();
      });
    });
    dialog?.addEventListener('close', () => {
      clearHighlight();
      const focusTarget = returnFocus;
      returnFocus = null;
      focusTarget?.focus?.();
    });
    sync();
  };

  return Object.freeze({ bind, open, openSetting, close, setTab, sync, getTab: () => activeTab });
};
