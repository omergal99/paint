import { createPersistentDropdown } from './PersistentDropdown.js';
import { highlightDialogSearchMatches, matchesDialogSearchText } from './DialogSearch.js';

const normalizeEntryText = (text) => String(text || '').replace(/\s+/g, ' ').trim();
const OPTION_PREVIEW_LENGTH = 80;

const getPreviewText = (text, fallback) => {
  const normalized = normalizeEntryText(text) || fallback;
  return normalized.length > OPTION_PREVIEW_LENGTH
    ? `${normalized.slice(0, OPTION_PREVIEW_LENGTH - 1)}…`
    : normalized;
};

export const createRecentTextDropdown = ({
  documentRef = globalThis.document,
  label,
  labelId,
  leadingContent = null,
  onSelect,
} = {}) => {
  if (!documentRef?.createElement) throw new Error('Recent text dropdown requires a document');

  const select = documentRef.createElement('select');
  select.id = 'text-history-select';
  select.name = 'textHistorySelect';
  select.className = 'text-history-select';
  select.setAttribute('aria-label', label);
  if (labelId) select.setAttribute('aria-labelledby', labelId);
  select.title = label;
  const persistentDropdown = createPersistentDropdown({
    select,
    documentRef,
    labelledBy: labelId,
    emptyLabel: label,
    leadingContent,
    wrapperId: 'text-history-select',
    triggerId: 'text-history-select-trigger',
    listboxId: 'text-history-select-options',
  });
  persistentDropdown.listbox.classList.add('text-history-dropdown-options');

  let entries = [];
  let query = '';
  const handleChange = () => {
    const entry = entries.find((item) => item.id === select.value);
    if (!entry) return;
    persistentDropdown.title = entry.text;
    onSelect?.(entry);
  };
  select.addEventListener('change', handleChange);

  const setEntries = (nextEntries = []) => {
    const selectedId = select.value;
    entries = nextEntries.map((entry) => ({ ...entry }));
    select.replaceChildren();

    const visibleEntries = entries.filter((entry) => matchesDialogSearchText(entry.text, query));
    visibleEntries.forEach((entry) => {
      const option = documentRef.createElement('option');
      option.value = entry.id;
      option.textContent = getPreviewText(entry.text, label);
      option.title = entry.text || label;
      select.appendChild(option);
    });

    select.disabled = entries.length === 0;
    select.value = visibleEntries.some((entry) => entry.id === selectedId) ? selectedId : '';
    const selected = entries.find((entry) => entry.id === select.value);
    persistentDropdown.title = selected?.text || label;
    persistentDropdown.refresh();
    highlightDialogSearchMatches(persistentDropdown.listbox.children, query);
  };

  const setQuery = (nextQuery = '') => {
    query = String(nextQuery || '');
    setEntries(entries);
    return [...persistentDropdown.listbox.children];
  };

  const destroy = () => {
    select.removeEventListener('change', handleChange);
    persistentDropdown.destroy();
  };

  return Object.freeze({
    element: persistentDropdown.element,
    control: persistentDropdown,
    setEntries,
    setQuery,
    destroy,
  });
};
