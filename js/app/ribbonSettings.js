// js/app/ribbonSettings.js
// Settings ▸ Ribbon rows: visibility, order, and Details for each group.
import { t } from '../i18n/messages.js';
import { appendDialogIndicator } from '../ui/DialogIndicator.js';
import { applyRibbonGroupOrder, readRibbonGroupOrder } from './ribbonGroupOrder.js';

/** @param {object} deps collaborators owned by main.js */
export const initRibbonSettings = ({ sidebar, saveSettings }) => {
  const eventController = new AbortController();

  const syncRibbonSettingsControls = () => {
    document.querySelectorAll('[data-ribbon-group-setting]').forEach((checkbox) => {
      const group = document.querySelector(`.${checkbox.dataset.ribbonGroupSetting}`);
      if (!group) return;
      checkbox.checked = [...group.children]
        .filter((child) => !child.classList.contains('ribbon-group-title') && child.id !== 'file-input')
        .some((child) => !child.hidden && child.style.display !== 'none');
    });
  };

  const populateRibbonSettings = () => {
    const container = document.getElementById('ribbon-settings-list');
    if (!container) return;
    container.innerHTML = '';
    const groups = readRibbonGroupOrder()
      .map((key) => document.querySelector(`[data-ribbon-key="${key}"]`))
      .filter(Boolean);
    groups.forEach((groupSection) => {
      const title = groupSection.querySelector('.ribbon-group-title');
      if (!title) return;
      const titleText = title.querySelector('[data-i18n]')?.textContent.trim() || title.textContent.trim();
      const groupKey = [...groupSection.classList]
        .find((name) => name.startsWith('ribbon-group-') && name !== 'ribbon-group')
        ?.slice('ribbon-group-'.length);
      if (!groupKey) return;
      const row = document.createElement('div');
      row.className = 'ribbon-setting-row';
      const label = document.createElement('div');
      label.className = 'checkbox-row';
      label.dataset.tag = `ribbon-group-visibility-row-${groupKey}`;
      const checkbox = document.createElement('input');
      checkbox.type = 'checkbox';
      checkbox.id = `ribbon-group-visibility-${groupKey}`;
      checkbox.dataset.tag = checkbox.id;
      const checkboxLabel = document.createElement('label');
      checkboxLabel.htmlFor = checkbox.id;
      checkboxLabel.dataset.tag = `${checkbox.id}-label`;
      checkbox.dataset.ribbonGroupSetting = [...groupSection.classList].find((name) => name.startsWith('ribbon-group-')) || '';
      checkbox.checked = [...groupSection.children]
        .filter((child) => !child.classList.contains('ribbon-group-title') && child.id !== 'file-input')
        .some((child) => !child.hidden && child.style.display !== 'none');
      const isExtras = groupSection.classList.contains('ribbon-group-extras');
      if (isExtras) checkbox.disabled = true;
      checkbox.addEventListener('change', () => {
        if (isExtras) return;
        [...groupSection.children]
          .filter((child) => !child.classList.contains('ribbon-group-title') && child.id !== 'file-input')
          .forEach((child) => {
            child.hidden = !checkbox.checked;
            child.style.display = checkbox.checked ? '' : 'none';
          });
        const separator = groupSection.nextElementSibling;
        groupSection.hidden = !checkbox.checked;
        if (separator?.classList.contains('separator')) separator.style.display = checkbox.checked ? '' : 'none';
        saveSettings();
      });
      checkboxLabel.textContent = isExtras ? t('ui.settingsAlwaysVisible', { group: titleText }) : titleText;
      label.append(checkbox, checkboxLabel);
      const orderControls = document.createElement('div');
      orderControls.className = 'ribbon-group-order-controls';
      const groupOrder = readRibbonGroupOrder();
      const groupIndex = groupOrder.indexOf(groupKey);
      const createOrderButton = (direction) => {
        const button = document.createElement('button');
        const moveUp = direction === 'up';
        const messageKey = moveUp ? 'ui.customActionMoveUp' : 'ui.customActionMoveDown';
        button.type = 'button';
        button.className = 'ribbon-group-order-control';
        button.dataset.ribbonOrderControl = direction;
        button.dataset.ribbonGroupKey = groupKey;
        button.textContent = moveUp ? '↑' : '↓';
        button.disabled = moveUp ? groupIndex <= 0 : groupIndex >= groupOrder.length - 1;
        button.title = t(messageKey, { action: titleText });
        button.setAttribute('aria-label', button.title);
        button.addEventListener('click', () => {
          const nextOrder = readRibbonGroupOrder();
          const index = nextOrder.indexOf(groupKey);
          const nextIndex = index + (moveUp ? -1 : 1);
          if (index < 0 || nextIndex < 0 || nextIndex >= nextOrder.length) return;
          [nextOrder[index], nextOrder[nextIndex]] = [nextOrder[nextIndex], nextOrder[index]];
          const previousOrder = readRibbonGroupOrder();
          applyRibbonGroupOrder(nextOrder);
          if (saveSettings() === false) {
            applyRibbonGroupOrder(previousOrder);
            saveSettings();
          }
          populateRibbonSettings();
          syncRibbonSettingsControls();
          const movedRow = container.querySelector(`[data-ribbon-group-key="${groupKey}"]`)
            ?.closest('.ribbon-setting-row');
          const preferredControl = movedRow?.querySelector(`[data-ribbon-order-control="${direction}"]`);
          const fallbackControl = movedRow?.querySelector(`[data-ribbon-order-control="${moveUp ? 'down' : 'up'}"]`);
          (preferredControl?.disabled ? fallbackControl : preferredControl)?.focus();
        });
        return button;
      };
      orderControls.append(createOrderButton('up'), createOrderButton('down'));
      const tab = document.createElement('button');
      tab.type = 'button';
      tab.className = 'ribbon-setting-details';
      tab.dataset.tag = `ribbon-group-tab-${groupKey}`;
      tab.textContent = t('ui.tab');
      tab.title = t('ui.openGroupSettingsTab', { group: titleText });
      tab.setAttribute('aria-label', tab.title);
      appendDialogIndicator(tab);
      tab.addEventListener('click', () => sidebar.openGroupSettings(groupSection));
      if (groupKey === 'custom-actions') {
        const manage = document.createElement('button');
        manage.type = 'button';
        manage.className = 'ribbon-setting-details';
        manage.dataset.tag = 'ribbon-group-manage-custom-actions';
        manage.textContent = t('ui.customActionsManage');
        manage.setAttribute('aria-label', t('ui.customActionsManageAria'));
        manage.addEventListener('click', () => sidebar.openCustomActionsManager());
        row.append(label, orderControls, manage, tab);
      } else {
        row.append(label, orderControls, tab);
      }
      container.appendChild(row);
    });
  };

  populateRibbonSettings();
  document.documentElement?.addEventListener('paint:locale-change', populateRibbonSettings, {
    signal: eventController.signal,
  });

  return Object.freeze({
    populateRibbonSettings,
    syncRibbonSettingsControls,
    destroy: () => eventController.abort(),
  });
};