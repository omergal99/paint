const MAX_ENTRIES = 1500;

const getParams = () => {
	try {
		return new URLSearchParams(globalThis.location?.search || '');
	} catch {
		return new URLSearchParams();
	}
};

const isLocalDevelopmentContext = () => {
	const location = globalThis.location;
	const hostname = location?.hostname?.replace(/^\[|\]$/g, '').toLowerCase();
	return Boolean(hostname) && (
		hostname === 'localhost'
		|| hostname.endsWith('.localhost')
		|| hostname === '127.0.0.1'
		|| hostname === '::1'
	);
};

export const createDiagnosticsService = ({ params = getParams(), now = () => performance.now(), consoleTarget = console } = {}) => {
	let entries = [];
	let enabled = isLocalDevelopmentContext() && params.get('debugFreeze') === '1';
	let internal = enabled && params.get('debugInternal') === '1';
	let longTaskObserver = null;
	let canvasObserver = null;
	let canvasCountFrame = null;
	let lastCanvasCount = null;
	let nextSequence = 0;
	let listeners = [];

	const startTime = now();

	const record = (category, event, detail = {}) => {
		if (!enabled) return null;
		const entry = {
			seq: ++nextSequence,
			timestamp: now(),
			wallTime: Date.now(),
			category,
			event,
			detail,
		};
		entries.push(entry);
		if (entries.length > MAX_ENTRIES) entries = entries.slice(-MAX_ENTRIES);
		if (internal) consoleTarget.debug(`[paint:${category}:${event}]`, detail);
		return entry;
	};

	const mark = (name, detail = {}) => {
		if (!enabled) return null;
		try { performance.mark(name); } catch {}
		record('performance', 'mark', { name, ...detail });
		return name;
	};

	const measure = (name, startMark, endMark, detail = {}) => {
		if (!enabled) return null;
		let duration = null;
		try {
			performance.measure(name, startMark, endMark);
			const sample = performance.getEntriesByName(name).at(-1);
			duration = sample?.duration ?? null;
		} catch (error) {
			record('performance', 'measure-error', { name, error: String(error) });
		}
		record('performance', 'measure', { name, duration, startMark, endMark, ...detail });
		return duration;
	};

	const trackTransaction = (transaction, { database, store, mode, operation, slowMs = 2000 } = {}) => {
		if (!enabled || typeof transaction?.addEventListener !== 'function') return transaction;
		const startedAt = now();
		const detail = { database, store, mode, operation };
		let settled = false;
		const slowTimer = setTimeout(() => {
			record('indexeddb', 'transaction-slow', { ...detail, durationMs: now() - startedAt, thresholdMs: slowMs });
		}, slowMs);
		const finish = (event) => {
			if (settled) return;
			settled = true;
			clearTimeout(slowTimer);
			record('indexeddb', `transaction-${event.type}`, {
				...detail,
				durationMs: now() - startedAt,
				error: transaction.error ? String(transaction.error) : null,
			});
		};
		record('indexeddb', 'transaction-start', { ...detail, startedAt });
		transaction.addEventListener('error', (event) => record('indexeddb', 'transaction-error', {
			...detail,
			durationMs: now() - startedAt,
			error: String(transaction.error || event.target?.error || 'unknown'),
		}));
		transaction.addEventListener('complete', finish, { once: true });
		transaction.addEventListener('abort', finish, { once: true });
		return transaction;
	};

	const exportJson = () => {
		const payload = {
			schemaVersion: 1,
			capturedAt: new Date().toISOString(),
			startTime,
			enabled,
			internal,
			location: globalThis.location?.href || '',
			viewport: {
				width: globalThis.innerWidth,
				height: globalThis.innerHeight,
				deviceScaleFactor: globalThis.devicePixelRatio,
			},
			entries,
		};
		const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
		const url = URL.createObjectURL(blob);
		const link = document.createElement('a');
		link.href = url;
		link.download = `paint-diagnostics-${Date.now()}.json`;
		link.click();
		setTimeout(() => URL.revokeObjectURL(url), 1000);
		return payload;
	};

	const installListeners = () => {
		if (!enabled || listeners.length || typeof window === 'undefined' || typeof document === 'undefined') return;
		let selectionEventCount = 0;
		const selectionHandler = (event) => record('selection', event.type, {
			eventNumber: ++selectionEventCount,
			eventTimeStamp: event.timeStamp,
			text: window.getSelection?.()?.toString?.()?.slice(0, 500) || '',
			...(internal ? { stack: new Error().stack?.split('\n').slice(0, 5).join('\n') || '' } : {}),
		});
		const pointerHandler = (event) => record('pointer', event.type, {
			eventTimeStamp: event.timeStamp,
			pointerId: event.pointerId,
			pointerType: event.pointerType,
			button: event.button,
			defaultPrevented: event.defaultPrevented,
			target: event.target?.id || event.target?.getAttribute?.('data-tag') || event.target?.tagName || null,
		});
		const lifecycleHandler = (event) => record('lifecycle', event.type, {
			visibilityState: document.visibilityState,
			hasFocus: document.hasFocus?.() ?? null,
		});
		for (const type of ['pointerdown', 'pointermove', 'pointerup', 'pointercancel', 'gotpointercapture', 'lostpointercapture']) {
			document.addEventListener(type, pointerHandler, true);
			listeners.push(() => document.removeEventListener(type, pointerHandler, true));
		}
		for (const type of ['selectstart', 'selectionchange']) {
			document.addEventListener(type, selectionHandler, true);
			listeners.push(() => document.removeEventListener(type, selectionHandler, true));
		}
		const recordCanvasCount = (reason) => {
			const count = document.querySelectorAll('canvas').length;
			if (count === lastCanvasCount) return;
			lastCanvasCount = count;
			record('canvas', 'count', { count, reason });
		};
		recordCanvasCount('diagnostics-start');
		if (typeof MutationObserver === 'function') {
			canvasObserver = new MutationObserver(() => {
				if (canvasCountFrame !== null) return;
				canvasCountFrame = requestAnimationFrame(() => {
					canvasCountFrame = null;
					recordCanvasCount('dom-mutation');
				});
			});
			canvasObserver.observe(document.documentElement, { childList: true, subtree: true });
		}
		window.addEventListener('blur', lifecycleHandler);
		document.addEventListener('visibilitychange', lifecycleHandler);
		listeners.push(() => window.removeEventListener('blur', lifecycleHandler));
		listeners.push(() => document.removeEventListener('visibilitychange', lifecycleHandler));

		if ('PerformanceObserver' in globalThis) {
			try {
				longTaskObserver = new PerformanceObserver((list) => {
					for (const entry of list.getEntries()) {
						record('performance', 'longtask', {
							name: entry.name,
							startTime: entry.startTime,
							duration: entry.duration,
							blockingTime: Math.max(0, entry.duration - 50),
							attribution: entry.attribution?.map((item) => ({
								name: item.name,
								containerType: item.containerType,
								containerName: item.containerName,
							})) || [],
						});
					}
				});
				longTaskObserver.observe({ type: 'longtask', buffered: true });
			} catch (error) {
				record('performance', 'longtask-observer-error', { error: String(error) });
			}
		}
		record('lifecycle', 'diagnostics-enabled', { internal });

		const exportHandler = (event) => {
			if (event.ctrlKey && event.shiftKey && event.key.toLowerCase() === 'd') {
				event.preventDefault();
				exportJson();
			}
		};
		window.addEventListener('keydown', exportHandler);
		listeners.push(() => window.removeEventListener('keydown', exportHandler));
	};

	const configure = ({ enabled: nextEnabled, internal: nextInternal = false } = {}) => {
		if (typeof nextEnabled === 'boolean') enabled = nextEnabled && isLocalDevelopmentContext();
		if (typeof nextInternal === 'boolean') internal = enabled && nextInternal;
		if (!enabled) dispose();
		if (enabled) globalThis.paintDiagnostics = api;
		else if (globalThis.paintDiagnostics === api) delete globalThis.paintDiagnostics;
		installListeners();
	};

	const dispose = () => {
		for (const unsubscribe of listeners) unsubscribe();
		listeners = [];
		longTaskObserver?.disconnect?.();
		longTaskObserver = null;
		canvasObserver?.disconnect?.();
		canvasObserver = null;
		if (canvasCountFrame !== null) cancelAnimationFrame(canvasCountFrame);
		canvasCountFrame = null;
	};

	const api = Object.freeze({
		isEnabled: () => enabled,
		isInternal: () => internal,
		record,
		mark,
		measure,
		trackTransaction,
		exportJson,
		getEntries: () => entries.map((entry) => ({ ...entry, detail: { ...entry.detail } })),
		configure,
		dispose,
	});

	if (enabled && typeof globalThis !== 'undefined') {
		globalThis.paintDiagnostics = api;
	}
	installListeners();
	return api;
};

let singleton = null;
export const getDiagnosticsService = () => {
	if (!singleton) singleton = createDiagnosticsService();
	return singleton;
};
