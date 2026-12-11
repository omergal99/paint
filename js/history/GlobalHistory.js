// js/history/GlobalHistory.js
// Saves sessions across page loads using IndexedDB.
// v2 adds compressed `thumb` + `docId` fields; v1 entries keep working.

import { getDiagnosticsService } from '../services/DiagnosticsService.js';

const DB_NAME = 'omerpaint_global_history';
const DB_VERSION = 2;
const STORE_NAME = 'sessions';
const SETTINGS_STORE = 'settings';
export const DEFAULT_HISTORY_LIMIT = 50;
export const DEFAULT_HISTORY_ENABLED = true;
const THUMB_MAX = 160;

export class GlobalHistory {
  constructor() {
    this.db = null;
    this._initializing = null;
    this.maxHistory = DEFAULT_HISTORY_LIMIT;
    this.historyEnabled = DEFAULT_HISTORY_ENABLED;
  }

  init() {
    if (this.db) return Promise.resolve(this.db);
    if (this._initializing) return this._initializing;
    this._initializing = new Promise((resolve, reject) => {
      const request = indexedDB.open(DB_NAME, DB_VERSION);

      request.onupgradeneeded = (e) => {
        const db = e.target.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME, { keyPath: 'id', autoIncrement: true });
        }
        if (!db.objectStoreNames.contains(SETTINGS_STORE)) {
          db.createObjectStore(SETTINGS_STORE, { keyPath: 'key' });
        }
      };
      
      request.onsuccess = async (e) => {
        this.db = e.target.result;
        this.db.onversionchange = () => {
          getDiagnosticsService().record('indexeddb', 'history-versionchange', { database: DB_NAME });
          this.db?.close?.();
          this.db = null;
        };
        this.db.onclose = () => {
          getDiagnosticsService().record('indexeddb', 'history-close', { database: DB_NAME });
          this.db = null;
        };
        try {
          await this._loadSettings();
          resolve(this.db);
        } catch (error) {
          this.db?.close?.();
          this.db = null;
          reject(error);
        }
      };
      request.onblocked = () => getDiagnosticsService().record('indexeddb', 'history-open-blocked', { database: DB_NAME });
      request.onerror = (e) => {
        getDiagnosticsService().record('indexeddb', 'history-open-error', { database: DB_NAME, error: String(e.target?.error || 'unknown') });
        reject(e.target.error);
      };
    }).finally(() => {
      this._initializing = null;
    });
    return this._initializing;
  }

  async _loadSettings() {
    return new Promise((resolve, reject) => {
      const tx = this.db.transaction(SETTINGS_STORE, 'readonly');
      getDiagnosticsService().trackTransaction(tx, { database: DB_NAME, store: SETTINGS_STORE, mode: 'readonly', operation: 'load-settings' });
      const store = tx.objectStore(SETTINGS_STORE);
      const maxHistoryRequest = store.get('maxHistory');
      const enabledRequest = store.get('historyEnabled');
      maxHistoryRequest.onsuccess = () => {
        if (maxHistoryRequest.result !== undefined) this.maxHistory = maxHistoryRequest.result.value;
      };
      enabledRequest.onsuccess = () => {
        if (enabledRequest.result !== undefined) this.historyEnabled = enabledRequest.result.value;
      };
      tx.oncomplete = resolve;
      tx.onabort = () => reject(tx.error || new Error('IndexedDB settings read aborted'));
      tx.onerror = () => reject(tx.error || new Error('IndexedDB settings read failed'));
    });
  }

  async saveSettings(maxHistory, enabled) {
    if (!await this._ensureDatabase()) return false;
    return new Promise((resolve, reject) => {
      let settled = false;
      const settle = (callback, value) => {
        if (settled) return;
        settled = true;
        callback(value);
      };
      const tx = this.db.transaction(SETTINGS_STORE, 'readwrite');
      getDiagnosticsService().trackTransaction(tx, { database: DB_NAME, store: SETTINGS_STORE, mode: 'readwrite', operation: 'save-settings' });
      const store = tx.objectStore(SETTINGS_STORE);
      store.put({ key: 'maxHistory', value: maxHistory });
      store.put({ key: 'historyEnabled', value: enabled });
      tx.oncomplete = () => {
        this.maxHistory = maxHistory;
        this.historyEnabled = enabled;
        if (!enabled) return settle(resolve);
        this._enforceLimit().then(
          () => settle(resolve),
          (error) => settle(reject, error),
        );
      };
      tx.onabort = () => settle(reject, tx.error || new Error('IndexedDB settings write aborted'));
      tx.onerror = () => settle(reject, tx.error || new Error('IndexedDB settings write failed'));
    }).catch((error) => {
      getDiagnosticsService().record('history-idb', 'save-settings-error', { error: String(error) });
      return false;
    });
  }

  async resetSettings() {
    if (!this.db) return;
    return this.saveSettings(DEFAULT_HISTORY_LIMIT, DEFAULT_HISTORY_ENABLED);
  }

  async addSession(dataUrl, width, height, { docId = null } = {}) {
    const diagnostics = getDiagnosticsService();
    diagnostics.record('history-idb', 'add-start', { width, height, dbReady: Boolean(this.db), historyEnabled: this.historyEnabled });

    if (!this.historyEnabled || !this.db) {
      diagnostics.record('history-idb', 'add-skipped', { reason: 'disabled-or-no-db' });
      return false;
    }
    if (!await this._ensureDatabase()) {
      diagnostics.record('history-idb', 'add-skipped', { reason: 'database-unavailable' });
      return false;
    }

    let thumb = null;
    try {
      diagnostics.mark('history-thumbnail:start');
      thumb = await makeThumbnail(dataUrl, width, height);
      diagnostics.mark('history-thumbnail:end', { thumbSize: thumb?.length || 0 });
    } catch {
      thumb = null;
    }
    // OOM guard: if storage is >90% full, drop oldest first so this write
    // has room instead of throwing QuotaExceededError at the user.
    try {
      diagnostics.record('history-idb', 'quota-cleanup-start', {});
      await this._ensureQuotaRoom();
      diagnostics.record('history-idb', 'quota-cleanup-end', {});
    } catch {
      // Quota guard is best-effort; proceed with the write attempt.
    }

    // Guard against writing to a closed or closing database connection.
    if (!this.db || this.db?.objectStoreNames?.contains?.(STORE_NAME) === false) {
      if (!await this._ensureDatabase()) {
        diagnostics.record('history-idb', 'add-skipped', { reason: 'database-unavailable' });
        return false;
      }
    }

    return new Promise((resolve, reject) => {
      let settled = false;
      const settle = (value) => {
        if (settled) return;
        settled = true;
        diagnostics.record('history-idb', 'add-resolved', { value });
        resolve(value);
      };
      const rejectSettled = (error) => {
        if (settled) return;
        settled = true;
        diagnostics.record('history-idb', 'add-rejected', { error: String(error) });
        reject(error);
      };

      let tx;
      try {
        tx = this.db.transaction(STORE_NAME, 'readwrite');
        diagnostics.trackTransaction(tx, { database: DB_NAME, store: STORE_NAME, mode: 'readwrite', operation: 'add-session' });
      } catch (error) {
        diagnostics.record('history-idb', 'transaction-create-error', { error: String(error) });
        rejectSettled(error);
        return;
      }

      tx.onabort = () => {
        diagnostics.record('history-idb', 'transaction-aborted', {});
        rejectSettled(new Error('IndexedDB transaction aborted'));
      };
      tx.onerror = (event) => {
        diagnostics.record('history-idb', 'transaction-error', { error: String(event?.target?.error || 'unknown') });
        rejectSettled(event?.target?.error || new Error('IndexedDB transaction error'));
      };

      const store = tx.objectStore(STORE_NAME);
      const item = {
        timestamp: Date.now(),
        dataUrl,
        width,
        height,
        docId,
      };
      if (thumb) item.thumb = thumb;

      const request = store.add(item);
      diagnostics.record('history-idb', 'store-add-call', { store: STORE_NAME });
      request.onsuccess = () => {
        diagnostics.record('history-idb', 'store-add-success', {});
      };
      request.onerror = () => {
        diagnostics.record('history-idb', 'store-add-error', { error: String(request.error) });
        rejectSettled(request.error || new Error('IndexedDB add failed'));
      };
      tx.oncomplete = () => {
        // The request can succeed even when a later transaction error aborts
        // the write; report success only after the transaction commits.
        void this._enforceLimit().catch((error) => diagnostics.record('history-idb', 'limit-enforcement-error', { error: String(error) }));
        settle(true);
      };
    });
  }

  async getSessions() {
    if (!await this._ensureDatabase()) return [];
    if (!this.db) return [];
    return new Promise((resolve, reject) => {
      let settled = false;
      const settle = (value) => {
        if (settled) return;
        settled = true;
        resolve(value);
      };
      const rejectSettled = (error) => {
        if (settled) return;
        settled = true;
        reject(error);
      };

      let tx;
      try {
        tx = this.db.transaction(STORE_NAME, 'readonly');
        getDiagnosticsService().trackTransaction(tx, { database: DB_NAME, store: STORE_NAME, mode: 'readonly', operation: 'get-sessions' });
      } catch (error) {
        rejectSettled(error);
        return;
      }

      tx.onabort = () => rejectSettled(new Error('IndexedDB transaction aborted'));
      tx.onerror = (event) => rejectSettled(event?.target?.error || new Error('IndexedDB transaction error'));

      const store = tx.objectStore(STORE_NAME);
      const request = store.getAll();
      request.onsuccess = () => {
        try {
          const sessions = request.result.sort((a, b) => b.timestamp - a.timestamp);
          settle(sessions);
        } catch (error) {
          rejectSettled(error);
        }
      };
      request.onerror = () => rejectSettled(request.error || new Error('IndexedDB getAll failed'));
    });
  }

  async clearAll() {
    if (!await this._ensureDatabase()) return;
    if (!this.db) return;
    return new Promise((resolve, reject) => {
      let settled = false;
      const settle = () => {
        if (settled) return;
        settled = true;
        resolve();
      };
      const rejectSettled = (error) => {
        if (settled) return;
        settled = true;
        reject(error);
      };

      let tx;
      try {
        tx = this.db.transaction(STORE_NAME, 'readwrite');
        getDiagnosticsService().trackTransaction(tx, { database: DB_NAME, store: STORE_NAME, mode: 'readwrite', operation: 'clear-all' });
      } catch (error) {
        rejectSettled(error);
        return;
      }

      tx.onabort = () => rejectSettled(new Error('IndexedDB transaction aborted'));
      tx.onerror = (event) => rejectSettled(event?.target?.error || new Error('IndexedDB transaction error'));

      const store = tx.objectStore(STORE_NAME);
      store.clear();
      tx.oncomplete = settle;
    });
  }

  async deleteSession(id) {
    if (id === undefined || !await this._ensureDatabase()) return;
    return new Promise((resolve, reject) => {
      let settled = false;
      const settle = () => {
        if (settled) return;
        settled = true;
        resolve();
      };
      const rejectSettled = (error) => {
        if (settled) return;
        settled = true;
        reject(error);
      };

      let tx;
      try {
        tx = this.db.transaction(STORE_NAME, 'readwrite');
        getDiagnosticsService().trackTransaction(tx, { database: DB_NAME, store: STORE_NAME, mode: 'readwrite', operation: 'delete-session' });
      } catch (error) {
        rejectSettled(error);
        return;
      }

      tx.onabort = () => rejectSettled(new Error('IndexedDB transaction aborted'));
      tx.onerror = (event) => rejectSettled(event?.target?.error || new Error('IndexedDB transaction error'));

      tx.objectStore(STORE_NAME).delete(id);
      tx.oncomplete = settle;
    });
  }

  async _enforceLimit() {
    if (!this.db) return;
    return new Promise((resolve, reject) => {
      let settled = false;
      const settle = (callback, value) => {
        if (settled) return;
        settled = true;
        callback(value);
      };

      let tx;
      try {
        tx = this.db.transaction(STORE_NAME, 'readwrite');
        getDiagnosticsService().trackTransaction(tx, { database: DB_NAME, store: STORE_NAME, mode: 'readwrite', operation: 'enforce-history-limit' });
      } catch (error) {
        settle(reject, error);
        return;
      }

      const store = tx.objectStore(STORE_NAME);
      const request = store.getAll();
      request.onsuccess = () => {
        const sessions = request.result.sort((a, b) => b.timestamp - a.timestamp);
        const limit = Math.max(0, Math.floor(Number(this.maxHistory) || 0));
        sessions.slice(limit).forEach((session) => store.delete(session.id));
      };
      request.onerror = () => settle(reject, request.error || new Error('IndexedDB history limit read failed'));
      tx.onabort = () => settle(reject, tx.error || new Error('IndexedDB limit transaction aborted'));
      tx.onerror = () => settle(reject, tx.error || new Error('IndexedDB limit transaction failed'));
      tx.oncomplete = () => settle(resolve);
    });
  }

  // Drop oldest entries when the origin quota is nearly full (OOM safety).
  async _ensureQuotaRoom() {
    try {
      const estimate = await navigator.storage?.estimate?.();
      if (!estimate?.quota) return;
      if ((estimate.usage || 0) / estimate.quota < 0.9) return;

      return new Promise((resolve, reject) => {
        let settled = false;
        const settle = (callback, value) => {
          if (settled) return;
          settled = true;
          callback(value);
        };

        let tx;
        try {
          tx = this.db.transaction(STORE_NAME, 'readwrite');
          getDiagnosticsService().trackTransaction(tx, { database: DB_NAME, store: STORE_NAME, mode: 'readwrite', operation: 'ensure-quota-room' });
        } catch (error) {
          settle(reject, error);
          return;
        }

        const store = tx.objectStore(STORE_NAME);
        const request = store.getAll();
        request.onsuccess = () => {
          const sessions = request.result.sort((a, b) => b.timestamp - a.timestamp);
          const count = Math.max(1, Math.ceil(sessions.length * 0.2));
          sessions.slice(-count).forEach((session) => store.delete(session.id));
        };
        request.onerror = () => settle(reject, request.error || new Error('IndexedDB quota read failed'));
        tx.onabort = () => settle(reject, tx.error || new Error('IndexedDB quota transaction aborted'));
        tx.onerror = () => settle(reject, tx.error || new Error('IndexedDB quota transaction failed'));
        tx.oncomplete = () => settle(resolve);
      });
    } catch {}
  }

  async _ensureDatabase() {
    if (this.db) return true;
    try {
      await this.init();
      return Boolean(this.db);
    } catch (error) {
      getDiagnosticsService().record('indexeddb', 'history-reopen-error', { error: String(error) });
      return false;
    }
  }
}

// Downscaled preview (max 160px, webp q0.6 → jpeg fallback) used by the
// history grid. Full image is kept in `dataUrl` and decoded only on load,
// so this runs once per save, never on the stroke hot path.
export const makeThumbnail = async (dataUrl, width, height) => {
  const bitmap = await createImageBitmapFromDataUrl(dataUrl);
  const scale = Math.min(1, THUMB_MAX / Math.max(1, Math.max(bitmap.width, bitmap.height)));
  const w = Math.max(1, Math.round(bitmap.width * scale));
  const h = Math.max(1, Math.round(bitmap.height * scale));
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  canvas.getContext('2d').drawImage(bitmap, 0, 0, w, h);
  bitmap.close?.();
  for (const type of ['image/webp', 'image/jpeg']) {
    try {
      const url = canvas.toDataURL(type, 0.6);
      if (url && url.length < (dataUrl?.length || Infinity)) return url;
    } catch {}
  }
  return null;
}

const createImageBitmapFromDataUrl = (dataUrl) => {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      if (typeof createImageBitmap === 'function') {
        createImageBitmap(img).then(resolve, () => resolve(img));
      } else resolve(img);
    };
    img.onerror = () => reject(new Error('Thumbnail decode failed'));
    img.src = dataUrl;
  });
}
