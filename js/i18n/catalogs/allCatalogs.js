import { EN_MESSAGES } from '../messages.js';
import { ES_MESSAGES } from './es.js';
import { PT_BR_MESSAGES, initializePtBr } from './pt-br.js';
import { FR_MESSAGES, initializeFr } from './fr.js';
import { DE_MESSAGES, initializeDe } from './de.js';
import { AR_MESSAGES, initializeAr } from './ar.js';
import { JA_MESSAGES, initializeJa } from './ja.js';
import { HE_MESSAGES, initializeHe } from './he.js';

initializePtBr(EN_MESSAGES);
initializeFr(EN_MESSAGES);
initializeDe(EN_MESSAGES);
initializeAr(EN_MESSAGES);
initializeJa(EN_MESSAGES);
initializeHe(EN_MESSAGES);

export const MESSAGE_CATALOGS = Object.freeze({
	en: EN_MESSAGES,
	es: ES_MESSAGES,
	'pt-br': PT_BR_MESSAGES,
	fr: FR_MESSAGES,
	de: DE_MESSAGES,
	ar: AR_MESSAGES,
	ja: JA_MESSAGES,
	he: HE_MESSAGES,
});
