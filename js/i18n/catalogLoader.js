import { EN_MESSAGES } from './messages.js';
import { resolveLocale } from './localeRegistry.js';

const catalogLoaders = Object.freeze({
	es: async () => (await import('./catalogs/es.js')).ES_MESSAGES,
	'pt-br': async () => {
		const catalog = await import('./catalogs/pt-br.js');
		catalog.initializePtBr(EN_MESSAGES);
		return catalog.PT_BR_MESSAGES;
	},
	fr: async () => {
		const catalog = await import('./catalogs/fr.js');
		catalog.initializeFr(EN_MESSAGES);
		return catalog.FR_MESSAGES;
	},
	de: async () => {
		const catalog = await import('./catalogs/de.js');
		catalog.initializeDe(EN_MESSAGES);
		return catalog.DE_MESSAGES;
	},
	ar: async () => {
		const catalog = await import('./catalogs/ar.js');
		catalog.initializeAr(EN_MESSAGES);
		return catalog.AR_MESSAGES;
	},
	ja: async () => {
		const catalog = await import('./catalogs/ja.js');
		catalog.initializeJa(EN_MESSAGES);
		return catalog.JA_MESSAGES;
	},
	he: async () => {
		const catalog = await import('./catalogs/he.js');
		catalog.initializeHe(EN_MESSAGES);
		return catalog.HE_MESSAGES;
	},
});

const loadedCatalogs = new Map([['en', Promise.resolve(EN_MESSAGES)]]);

export const loadLocaleCatalog = (locale) => {
	const normalized = resolveLocale(locale);
	if (loadedCatalogs.has(normalized)) return loadedCatalogs.get(normalized);
	const loader = catalogLoaders[normalized];
	if (!loader) return Promise.reject(new RangeError(`No message catalog loader for locale "${normalized}"`));

	const pending = loader().catch((error) => {
		loadedCatalogs.delete(normalized);
		throw error;
	});
	loadedCatalogs.set(normalized, pending);
	return pending;
};
