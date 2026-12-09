// Small reusable choice control. It mirrors a native select so existing form
// and keyboard logic can keep using the select while the visible control gives
// users fast, clear buttons with a single selected-state indicator.

let nextChoiceLabelId = 0;

export const createSegmentedChoice = ({ root, select, selectedLabel } = {}) => {
  const label = selectedLabel || root?.querySelector('[data-selected-label]');
  if (!root || !select) return Object.freeze({ render() {} });

  // The label mirrors the option text, which the select already translates
  // through its own data-i18n entries. Keep LocaleController from tagging the
  // label with a runtime key on its first text, or its mutation observer
  // would revert every later render back to that original value.
  label?.setAttribute('data-i18n-ignore', '');
  select.classList.add('visually-hidden-control');
  select.setAttribute('aria-hidden', 'true');
  select.tabIndex = -1;

  const fieldLabel = select.labels?.[0]
    || select.closest?.('.settings-field')?.querySelector(':scope > label, :scope > span');
  const existingLabelledBy = select.getAttribute('aria-labelledby');
  const explicitLabel = select.getAttribute('aria-label');
  root.setAttribute('role', 'group');
  if (existingLabelledBy) {
    root.setAttribute('aria-labelledby', existingLabelledBy);
  } else if (fieldLabel) {
    if (!fieldLabel.id) {
      nextChoiceLabelId += 1;
      fieldLabel.id = `segmented-choice-label-${nextChoiceLabelId}`;
    }
    root.setAttribute('aria-labelledby', fieldLabel.id);
  } else if (explicitLabel) {
    root.setAttribute('aria-label', explicitLabel);
  }

  const render = () => {
    root.querySelectorAll('button[data-choice]').forEach((button) => button.remove());
    [...select.options].forEach((option) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.dataset.choice = option.value;
      button.className = 'segmented-choice-option';
      button.textContent = '';
      button.disabled = Boolean(select.disabled || option.disabled);
      if (select.id === 'setting-ribbon-drag-handle-icon') {
        const icon = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
        icon.setAttribute('class', 'icon');
        icon.setAttribute('viewBox', '0 0 20 20');
        icon.setAttribute('aria-hidden', 'true');
        const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
        if (option.value === 'grip') {
          path.setAttribute('d', 'M5 5h.1M10 5h.1M15 5h.1M5 10h.1M10 10h.1M15 10h.1M5 15h.1M10 15h.1M15 15h.1');
          path.setAttribute('stroke-width', '2');
        } else {
          path.setAttribute('d', 'M6.5 9V4.5a1 1 0 0 1 2 0V9V3.5a1 1 0 0 1 2 0V9V4.5a1 1 0 0 1 2 0V9V6a1 1 0 0 1 2 0v5.2c0 3.2-2.1 5.3-5.1 5.3H8.6c-1.6 0-2.8-.8-3.6-2.1L3.6 12a1.2 1.2 0 0 1 2.1-1.1L6.5 12V9Z');
          path.setAttribute('stroke-width', '1');
        }
        path.setAttribute('fill', 'none');
        path.setAttribute('stroke', 'currentColor');
        path.setAttribute('stroke-linecap', 'round');
        icon.append(path);
        button.append(icon);
      }
      const text = document.createElement('span');
      text.textContent = option.textContent;
      if (typeof button.append === 'function') button.append(text);
      if (option.dataset?.choicePreview) button.dataset.choicePreview = option.dataset.choicePreview;
      button.classList.toggle('selected', option.value === select.value);
      button.setAttribute('aria-pressed', String(option.value === select.value));
      button.addEventListener('click', () => {
        select.value = option.value;
        select.dispatchEvent(new Event('change', { bubbles: true }));
      });
      root.appendChild(button);
    });
    if (label) {
      const option = select.options[select.selectedIndex];
      label.textContent = option ? option.textContent : '';
      label.hidden = true;
    }
    const hasCustomChoice = root.dataset.customValue !== undefined;
    const customSelected = hasCustomChoice && select.value === root.dataset.customValue;
    const summaryLabel = root.querySelector('.choice-summary-label');
    const customInputs = root.querySelector('[data-custom-inputs]');
    if (summaryLabel) summaryLabel.hidden = true;
    if (customInputs) customInputs.hidden = !customSelected;
  }

  select.addEventListener('change', render);
  render();
  return Object.freeze({ render });
}
