export const TEXT_DIRECTION_MODES = Object.freeze({
  auto: 'auto',
  ltr: 'ltr',
  rtl: 'rtl',
});

const isUnicodeLetter = /\p{Letter}/u;
const isRtlLetter = /[\u0590-\u08ff\ufb1d-\ufdff\ufe70-\ufeff]/u;

export const isValidTextDirectionMode = (value) => Object.values(TEXT_DIRECTION_MODES).includes(value);

export const normalizeTextDirectionMode = (value, fallback = TEXT_DIRECTION_MODES.auto) => (
  isValidTextDirectionMode(value) ? value : fallback
);

export const resolveTextDirection = (text) => {
  for (const character of String(text || '')) {
    if (!isUnicodeLetter.test(character)) continue;
    return isRtlLetter.test(character) ? TEXT_DIRECTION_MODES.rtl : TEXT_DIRECTION_MODES.ltr;
  }
  return TEXT_DIRECTION_MODES.ltr;
};
