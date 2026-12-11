// js/history/HistoryManager.js
// Snapshot-based undo/redo. Full-resolution entries are encoded as PNG Blobs
// at the mutation boundary, then exposed to older UI code through an owned
// object URL in `dataUrl`. This keeps the public session-entry shape stable
// without retaining base64 strings for every undo step.

import { estimateHistoryEntryBytes, summarizeHistoryMemory } from '../storage/MemoryBudget.js';
import {
	AUTOSAVE_ACTIONS_PER_SAVE,
	AUTOSAVE_MODES,
	EVENTS,
	SESSION_AUTOSAVE_MODES,
	isValidAutoSaveActionsPerSave,
	isValidAutoSaveIntervalSeconds,
} from '../core/constants.js';

export const MAX_HISTORY = 20;
export const MAX_HISTORY_BYTES = 64 * 1024 * 1024;
// PNG encoding needs temporary working memory in addition to the final Blob.
// Keep this below the 32 Mi-pixel import/canvas ceiling so undo never turns a
// valid large document into an avoidable encode-time allocation spike.
export const MAX_HISTORY_SNAPSHOT_PIXELS = 16 * 1024 * 1024;
export const HISTORY_SNAPSHOT_REASONS = Object.freeze({
  invalidDimensions: 'invalid-dimensions',
  tooManyPixels: 'too-many-pixels',
});
const SESSION_BACKUP_KEY = 'paint:session-backup';
// A tiny, valid preview while canvas.toBlob settles. It is deliberately not a
// restore source: a pending entry waits for its original PNG before restoring.
const PENDING_PREVIEW_DATA_URL = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///ywAAAAAAQABAAACAUwAOw==';

const isBlobLike = (value) => value
  && typeof value === 'object'
  && Number.isFinite(Number(value.size))
  && Number(value.size) >= 0;

const isInlineDataUrl = (value) => typeof value === 'string' && value.startsWith('data:');

const canvasDataUrl = (canvasManager) => canvasManager.toDataURL?.('image/png')
  || canvasManager.canvas?.toDataURL?.('image/png');

const getSessionStorageSafely = () => {
  try { return globalThis.sessionStorage; } catch { return null; }
}

const readDimension = (primary, fallback) => {
  const value = Number(primary);
  if (Number.isFinite(value)) return value;
  const fallbackValue = Number(fallback);
  return Number.isFinite(fallbackValue) ? fallbackValue : 0;
}

const canvasDimensions = (canvasManager) => ({
  width: readDimension(canvasManager?.width, canvasManager?.canvas?.width),
  height: readDimension(canvasManager?.height, canvasManager?.canvas?.height),
});

export const assessHistorySnapshotAdmission = ({
  width,
  height,
  maxPixels = MAX_HISTORY_SNAPSHOT_PIXELS,
} = {}) => {
  const normalizedWidth = Math.round(Number(width));
  const normalizedHeight = Math.round(Number(height));
  const limit = Math.max(1, Math.floor(Number(maxPixels) || MAX_HISTORY_SNAPSHOT_PIXELS));
  if (!Number.isFinite(normalizedWidth) || !Number.isFinite(normalizedHeight)
    || normalizedWidth < 1 || normalizedHeight < 1) {
    return {
      ok: false,
      reason: HISTORY_SNAPSHOT_REASONS.invalidDimensions,
      message: 'Undo snapshot skipped because the canvas size is invalid.',
      width: normalizedWidth,
      height: normalizedHeight,
      pixels: 0,
      maxPixels: limit,
    };
  }
  const pixels = normalizedWidth * normalizedHeight;
  if (!Number.isSafeInteger(pixels) || pixels > limit) {
    return {
      ok: false,
      reason: HISTORY_SNAPSHOT_REASONS.tooManyPixels,
      message: `Undo snapshot skipped above ${Math.floor(limit / (1024 * 1024))} Mi pixels to protect memory.`,
      width: normalizedWidth,
      height: normalizedHeight,
      pixels,
      maxPixels: limit,
    };
  }
  return {
    ok: true,
    reason: null,
    message: '',
    width: normalizedWidth,
    height: normalizedHeight,
    pixels,
    maxPixels: limit,
  };
}

// Call toBlob immediately. Calling it later in a Promise callback would encode
// pixels after the tool mutation and turn an undo snapshot into the wrong image.
const beginBlobCapture = (canvasManager) => {
  try {
    if (typeof canvasManager?.toBlob === 'function') {
      const result = canvasManager.toBlob('image/png');
      if (isBlobLike(result)) return Promise.resolve(result);
      if (result && typeof result.then === 'function') return Promise.resolve(result);
    }
  } catch {
    // Fall through to the raw canvas API, then to a legacy data URL below.
  }

  const canvas = canvasManager?.canvas;
  if (typeof canvas?.toBlob !== 'function') return null;
  try {
    return new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
  } catch {
    return null;
  }
}

const blobToDataUrl = (blob) => new Promise((resolve) => {
  try {
    if (typeof FileReader === 'undefined') return resolve(null);
    const reader = new FileReader();
    reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : null);
    reader.onerror = () => resolve(null);
    reader.readAsDataURL(blob);
  } catch {
    resolve(null);
  }
});

/**
 * The manager keeps snapshot reservation synchronous because every tool calls
 * snapshot immediately before it mutates pixels. Blob encoding itself settles
 * asynchronously, preserving a responsive drawing path.
 */
export class HistoryManager {
  constructor(canvasManager, {
    urlApi = globalThis.URL,
    sessionStorage: sessionStore,
    maxSnapshotPixels = MAX_HISTORY_SNAPSHOT_PIXELS,
    eventTarget = globalThis,
    captureState = null,
    restoreState = null,
  } = {}) {
    this.canvasManager = canvasManager;
    this.eventTarget = eventTarget;
    this.undoStack = [];
    this.redoStack = [];
    this._suppressed = false;
    this._idCounter = 0;
    this._sessionBackup = null;
    this._showCurrent = true;
    this._currentEntry = null;
    this._currentSignature = null;
    this._transaction = null;
    this.captureState = captureState;
    this.restoreState = restoreState;
    // Finalizes overlay state before undo/redo/restore captures or replaces
    // canvas pixels, keeping the raster and floating selection in sync.
    this.onBeforeRestore = null;
    this._urlApi = urlApi;
    this._sessionStorage = sessionStore === undefined ? getSessionStorageSafely() : sessionStore;
    this.maxSnapshotPixels = Math.max(1, Math.floor(Number(maxSnapshotPixels) || MAX_HISTORY_SNAPSHOT_PIXELS));
    this.lastSnapshotRejection = null;
    this._sessionBackupGeneration = 0;
    this._operationInFlight = false;
    this._operationTail = Promise.resolve();
    this._pendingEntries = new Set();
    this._disposed = false;
    this.onChange = null; // callback(canUndo, canRedo)
    this._sessionPersistence = {
      enabled: true,
      mode: AUTOSAVE_MODES.lifecycle,
      limit: MAX_HISTORY,
      intervalSeconds: 60,
    };
    this._sessionActionCount = 0;
    this._sessionLastPersistAt = 0;
    this._sessionLifecycleHandler = () => {
      if (this._sessionPersistence.enabled
        && this._sessionPersistence.limit > 0
        && this._sessionPersistence.mode === AUTOSAVE_MODES.lifecycle) {
        this._persistSessionBackup();
      }
    };
    this.eventTarget?.addEventListener?.('pagehide', this._sessionLifecycleHandler);
    this._restoreSessionBackup();
  }

  _newId(prefix) {
    this._idCounter += 1;
    return `${prefix}-${Date.now().toString(36)}-${this._idCounter}`;
  }

  _newEntry({ id = this._newId('session'), kind = 'session', label = null } = {}) {
    const { width, height } = canvasDimensions(this.canvasManager);
    return {
      id,
      kind,
      label,
      width,
      height,
      blob: null,
      byteSize: 0,
      // `dataUrl` remains the compatibility field consumed by Sidebar/main.
      // After settlement it contains an object URL, not a base64 PNG string.
      dataUrl: PENDING_PREVIEW_DATA_URL,
      objectUrl: null,
      pending: false,
      failed: false,
      _placeholderPreview: true,
      _ownsObjectUrl: false,
      _released: false,
      ready: Promise.resolve(null),
    };
  }

  _snapshotAdmission() {
    return assessHistorySnapshotAdmission({
      ...canvasDimensions(this.canvasManager),
      maxPixels: this.maxSnapshotPixels,
    });
  }

  _reportSnapshotRejection(admission) {
    this.lastSnapshotRejection = admission;
    try { this.onSnapshotRejected?.(admission); } catch {}
  }

  _isManagedEntry(entry) {
    return this.undoStack.includes(entry)
      || this.redoStack.includes(entry)
      || this._transaction?.entry === entry
      || this._currentEntry === entry;
  }

  _createObjectUrl(entry) {
    if (!entry?.blob || entry.objectUrl || entry._released) return entry?.objectUrl || null;
    try {
      if (typeof this._urlApi?.createObjectURL !== 'function') return null;
      const objectUrl = this._urlApi.createObjectURL(entry.blob);
      if (typeof objectUrl !== 'string' || !objectUrl) return null;
      entry.objectUrl = objectUrl;
      entry.dataUrl = objectUrl;
      entry._placeholderPreview = false;
      entry._ownsObjectUrl = true;
      return objectUrl;
    } catch {
      return null;
    }
  }

  _releaseEntry(entry) {
    if (!entry || entry._released) return;
    entry._released = true;
    if (entry._ownsObjectUrl && entry.objectUrl) {
      try { this._urlApi?.revokeObjectURL?.(entry.objectUrl); } catch {}
    }
    entry.objectUrl = null;
    entry._ownsObjectUrl = false;
    entry.blob = null;
    entry.byteSize = 0;
    entry.dataUrl = null;
    entry._placeholderPreview = false;
  }

  _releaseEntries(entries) {
    entries.forEach((entry) => this._releaseEntry(entry));
  }

  _removeManagedEntry(entry) {
    const remove = (stack) => {
      const index = stack.indexOf(entry);
      if (index < 0) return false;
      stack.splice(index, 1);
      return true;
    };
    const removed = remove(this.undoStack) || remove(this.redoStack);
    if (this._transaction?.entry === entry) {
      this._transaction.entry = null;
      return true;
    }
    if (this._currentEntry === entry) {
      this._currentEntry = null;
      this._currentSignature = null;
      return true;
    }
    return removed;
  }

  _failEntry(entry) {
    if (!entry || entry._released) return null;
    entry.pending = false;
    entry.failed = true;
    const wasManaged = this._removeManagedEntry(entry);
    this._releaseEntry(entry);
    if (wasManaged) {
      this._maybePersistSessionBackup();
      this._notify();
    }
    return null;
  }

  _settleBlob(entry, blob) {
    if (!isBlobLike(blob) || entry?._released || !this._isManagedEntry(entry)) {
      return this._failEntry(entry);
    }
    entry.blob = blob;
    entry.byteSize = Number(blob.size) || 0;
    entry.pending = false;
    entry.failed = false;
    // Browser object URLs are just a display/load handle. The Blob remains the
    // canonical bytes and the URL is revoked by every removal path below.
    this._createObjectUrl(entry);
    const trimmed = this._trimToLimits();
    if ((entry._persistOnSettle && this._isManagedEntry(entry)) || trimmed) this._maybePersistSessionBackup();
    this._notify();
    return entry;
  }

  _captureEntry(options = {}) {
    const entry = this._newEntry(options);
    entry.state = Object.hasOwn(options, 'state')
      ? options.state
      : this.captureState?.();
    const admission = this._snapshotAdmission();
    if (!admission.ok) {
      entry.failed = true;
      entry.rejection = admission;
      entry.dataUrl = null;
      entry._placeholderPreview = false;
      entry.ready = Promise.resolve(null);
      if (options.notifyRejected) this._reportSnapshotRejection(admission);
      return entry;
    }
    const pendingBlob = beginBlobCapture(this.canvasManager);
    if (pendingBlob) {
      entry.pending = true;
      this._pendingEntries.add(entry);
      entry.ready = pendingBlob
        .then((blob) => this._settleBlob(entry, blob))
        .catch(() => this._failEntry(entry))
        .finally(() => this._pendingEntries.delete(entry));
      return entry;
    }

    // Keep legacy data-URL capture for test doubles and browsers without toBlob.
    try {
      const dataUrl = canvasDataUrl(this.canvasManager);
      if (!isInlineDataUrl(dataUrl)) throw new Error('Canvas snapshot unavailable');
      entry.dataUrl = dataUrl;
      entry._placeholderPreview = false;
      entry.byteSize = estimateHistoryEntryBytes(entry);
      entry.ready = Promise.resolve(entry);
    } catch {
      entry.failed = true;
      entry.dataUrl = null;
      entry._placeholderPreview = false;
      entry.ready = Promise.resolve(null);
    }
    return entry;
  }

  _clearRedoStack() {
    this._releaseEntries(this.redoStack);
    this.redoStack = [];
  }

  _trimToLimits() {
    let trimmed = false;
    while (this.undoStack.length > MAX_HISTORY) {
      this._releaseEntry(this.undoStack.shift());
      trimmed = true;
    }
    while (this.redoStack.length > MAX_HISTORY) {
      this._releaseEntry(this.redoStack.shift());
      trimmed = true;
    }

    // Enforce the byte cap over both stacks. A single oversize entry is removed
    // too: keeping it would make the advertised budget untrue on low-memory
    // devices. Undo entries are evicted oldest-first, then redo entries.
    while (summarizeHistoryMemory([...this.undoStack, ...this.redoStack]).undoBytes > MAX_HISTORY_BYTES) {
      const victim = this.undoStack.shift() || this.redoStack.shift();
      if (!victim) break;
      this._releaseEntry(victim);
      trimmed = true;
    }
    return trimmed;
  }

  // Session survives refresh (sessionStorage dies only with the browser tab).
  // Store thumbnails only: object URLs and Blobs cannot survive a reload.
  configureSessionPersistence({
    enabled = true,
    mode = AUTOSAVE_MODES.lifecycle,
    limit = MAX_HISTORY,
    intervalSeconds = 60,
    actionsPerSave = AUTOSAVE_ACTIONS_PER_SAVE,
  } = {}) {
    const normalizedLimit = Number.isInteger(Number(limit)) ? Math.max(0, Number(limit)) : MAX_HISTORY;
    const normalizedInterval = isValidAutoSaveIntervalSeconds(intervalSeconds)
      ? Number(intervalSeconds)
      : 60;
    this._sessionPersistence = {
      enabled: Boolean(enabled),
      mode: SESSION_AUTOSAVE_MODES.includes(mode) ? mode : AUTOSAVE_MODES.lifecycle,
      limit: normalizedLimit,
      intervalSeconds: normalizedInterval,
      actionsPerSave: isValidAutoSaveActionsPerSave(actionsPerSave)
        ? Number(actionsPerSave)
        : AUTOSAVE_ACTIONS_PER_SAVE,
    };
    this._sessionActionCount = 0;
    this._sessionLastPersistAt = 0;
    if (!enabled || normalizedLimit <= 0) this._persistSessionBackup();
  }

  _maybePersistSessionBackup() {
    if (!this._sessionPersistence?.enabled || this._sessionPersistence.limit <= 0) {
      this._persistSessionBackup();
      return;
    }
    const mode = this._sessionPersistence.mode;
    if (mode === AUTOSAVE_MODES.all) {
      this._persistSessionBackup();
      return;
    }
    if (mode === AUTOSAVE_MODES.actions10) {
      this._sessionActionCount += 1;
      if (this._sessionActionCount >= this._sessionPersistence.actionsPerSave) {
        this._sessionActionCount = 0;
        this._persistSessionBackup();
      }
      return;
    }
    if (mode === AUTOSAVE_MODES.interval) {
      const now = Date.now();
      const elapsed = now - this._sessionLastPersistAt;
      if (!this._sessionLastPersistAt
        || elapsed >= this._sessionPersistence.intervalSeconds * 1000) {
        this._sessionLastPersistAt = now;
        this._persistSessionBackup();
      }
    }
  }

  _persistSessionBackup() {
    if (!this._sessionPersistence?.enabled || this._sessionPersistence.limit <= 0) {
      this._sessionBackupGeneration += 1;
      try { this._sessionStorage?.removeItem?.(SESSION_BACKUP_KEY); } catch {}
      this._sessionBackup = null;
      return;
    }
    try {
      const generation = ++this._sessionBackupGeneration;
      const snapshots = this._getSnapshotEntries()
        .filter((entry) => !entry.pending && !entry.failed && !entry._released);
      void makeSessionThumbs(snapshots, 96).then((entries) => {
        if (generation !== this._sessionBackupGeneration) return;
        const serializable = entries
          .filter((entry) => entry && isInlineDataUrl(entry.dataUrl))
          .slice(0, this._sessionPersistence.limit)
          .map((entry) => ({
            id: entry.id,
            kind: 'session',
            label: entry.label,
            width: entry.width,
            height: entry.height,
            dataUrl: entry.dataUrl,
          }));
        try {
          this._sessionStorage?.setItem?.(SESSION_BACKUP_KEY, JSON.stringify(serializable));
        } catch { /* quota/blocked - session simply won't survive refresh */ }
      }).catch(() => {});
    } catch {}
  }

  _restoreSessionBackup() {
    try {
      const raw = this._sessionStorage?.getItem?.(SESSION_BACKUP_KEY);
      if (!raw) return;
      const entries = JSON.parse(raw);
      if (!Array.isArray(entries)) return;
      this._sessionBackup = entries.filter((entry) => entry && isInlineDataUrl(entry.dataUrl)
        && entry.kind !== 'current' && entry.label !== 'Current').map((entry, index) => ({
        ...entry,
        id: entry.id || `session-backup-${index}`,
        kind: 'session',
      }));
    } catch { this._sessionBackup = null; }
  }

  /**
   * Call BEFORE an action mutates the canvas. It synchronously reserves an
   * ordered entry and starts toBlob immediately; encoding settles off the hot
   * path. `force` records a snapshot even if sampled pixels are unchanged.
   */
  snapshot({ force = false } = {}) {
    if (this._suppressed || this._disposed) return false;
    const admission = this._snapshotAdmission();
    if (!admission.ok) {
      this._reportSnapshotRejection(admission);
      return false;
    }
    const sig = this.canvasManager._pixelsSignature?.();
    if (!force && sig && sig === this._lastSnapshotSig) return false;

    const id = this._newId('session');
    const entry = this._takeCurrentPreviewForSnapshot(sig, id)
      || this._captureEntry({ id, kind: 'session' });
    entry.state = this.captureState?.();
    entry._persistOnSettle = true;
    if (entry.failed) return false;

    this._lastSnapshotSig = sig || null;
    this.undoStack.push(entry);
    this._clearRedoStack();
    this._trimToLimits();
    this._showCurrent = true;
    this._notify();
    // Legacy data-URL entries can be persisted now. Blob entries call this
    // again after their thumbnail has safely settled.
    if (!entry.pending) this._maybePersistSessionBackup();
    return true;
  }

  saveCurrentSession() {
    if (this.canvasManager.isCleanDocument?.() === true) return false;
    return this.snapshot();
  }

  /**
   * Begin an atomic transaction.
   *
   * A selection move spans many pixel mutations (lift the region, clear it,
   * then re-composite it somewhere else). Snapshotting at `pointerdown` left a
   * half-applied state on the stack, and leaving the floating selection alive
   * during undo made the first Ctrl+Z look like a no-op - users had to press it
   * twice. So a transaction captures the "before" pixels now and records a
   * single entry only when it commits.
   *
   * Transactions do not nest: a second `beginTransaction()` commits the first.
   */
  beginTransaction() {
    if (this._suppressed || this._disposed) return false;
    if (this._transaction) this.commitTransaction();
    // A selection can move just a few pixels and evade the sampled canvas
    // signature. Always capture the pre-lift state; the owning gesture marks
    // actual movement, and commit drops an unchanged lift.
    const captured = this.snapshot({ force: true });
    if (!captured) this._transaction = { entry: null, signature: this.canvasManager._pixelsSignature?.() || null, changed: false };
    else this._transaction = { entry: this.undoStack.pop(), signature: this._lastSnapshotSig, changed: false };
    this._notify();
    return true;
  }

  setTransactionChanged(changed) {
    if (!this._transaction) return false;
    this._transaction.changed = Boolean(changed);
    return true;
  }

  /** Record the transaction's single undo entry. */
  commitTransaction() {
    const transaction = this._transaction;
    this._transaction = null;
    if (!transaction || this._disposed) return false;
    const sig = this.canvasManager._pixelsSignature?.() || null;
    // Nothing changed inside the transaction (e.g. a click that lifted and
    // dropped the selection in place): record nothing rather than a no-op step.
    if (!transaction.entry || (!transaction.changed && sig && sig === transaction.signature)) {
      if (transaction.entry) this._releaseEntry(transaction.entry);
      this._notify();
      return false;
    }
    // A marked move can be visually distinct even when it aliases the sampled
    // pixel signature; the next transaction always takes its own forced capture.
    this.undoStack.push(transaction.entry);
    this._clearRedoStack();
    this._trimToLimits();
    this._showCurrent = true;
    this._notify();
    if (!transaction.entry.pending) this._maybePersistSessionBackup();
    return true;
  }

  /** Throw the transaction away without touching the undo stack. */
  abortTransaction() {
    const transaction = this._transaction;
    this._transaction = null;
    if (transaction?.entry) this._releaseEntry(transaction.entry);
    if (transaction) this._notify();
    return Boolean(transaction);
  }

  get hasOpenTransaction() {
    return Boolean(this._transaction);
  }

  async _entrySource(entry) {
    const sourceEntry = entry?._sourceEntry || entry;
    if (!sourceEntry || sourceEntry._released) return null;
    await sourceEntry.ready;
    if (sourceEntry._released || sourceEntry.failed) return null;
    if (sourceEntry.blob) {
      // Session-panel rows are shallow compatibility views. Resolve through
      // their owning entry so a later restore neither leaks a second URL nor
      // tries to use a URL that its owner has already revoked.
      const objectUrl = sourceEntry.objectUrl
        || (this._isManagedEntry(sourceEntry) ? this._createObjectUrl(sourceEntry) : null);
      if (objectUrl) return objectUrl;
      return blobToDataUrl(sourceEntry.blob);
    }
    if (!sourceEntry._placeholderPreview && typeof sourceEntry.dataUrl === 'string') return sourceEntry.dataUrl;
    return null;
  }

  async _restoreEntry(entry) {
    const sourceEntry = entry?._sourceEntry || entry;
    const source = await this._entrySource(sourceEntry);
    if (!source || typeof this.canvasManager?.loadImageDataUrl !== 'function') return false;
    this._suppressed = true;
    try {
      const restored = await this.canvasManager.loadImageDataUrl(source, sourceEntry.width, sourceEntry.height);
      if (restored === false) return false;
      if (sourceEntry.state !== undefined) this.restoreState?.(sourceEntry.state);
      this._lastSnapshotSig = null;
      this.canvasManager.persistToStorage?.();
      this._showCurrent = true;
      return true;
    } finally {
      this._suppressed = false;
    }
  }

  _enqueueOperation(operation) {
    const run = async () => {
      if (this._disposed) return false;
      this._operationInFlight = true;
      try {
        return await operation();
      } catch {
        return false;
      } finally {
        this._operationInFlight = false;
      }
    };
    const queued = this._operationTail.then(run, run);
    // A failed operation must not poison the next Ctrl/Cmd+Z request.
    this._operationTail = queued.catch(() => false);
    return queued;
  }

  undo() {
    return this._enqueueOperation(() => this._undoNow());
  }

  async _undoNow() {
    const stateBeforeFinalizing = this.captureState?.();
    // Finalize a float first: committing it also commits its open atomic
    // selection transaction, preserving exactly one pre-lift undo entry.
    this.onBeforeRestore?.();
    // A non-selection transaction may still be open; settle it before the
    // empty-stack guard because its entry is held outside the undo stack.
    if (this._transaction) this.commitTransaction();
    if (this.undoStack.length === 0 || this._disposed) return false;
    const admission = this._snapshotAdmission();
    if (!admission.ok) {
      this._reportSnapshotRejection(admission);
      return false;
    }
    const prev = this.undoStack[this.undoStack.length - 1];
    // Capture the current pixels before awaiting a pending old snapshot.
    const current = this._captureEntry({
      id: this._newId('redo'),
      kind: 'session',
      state: stateBeforeFinalizing,
    });
    // Make the reservation owned before the first await. A fast/mock toBlob
    // can settle in the next microtask, and must not be mistaken for an orphan.
    if (!current.failed) this.redoStack.push(current);
    this._trimToLimits();
    let moved = false;
    try {
      const source = await this._entrySource(prev);
      if (!source || !this.undoStack.includes(prev)) {
        const index = this.redoStack.indexOf(current);
        if (index >= 0) this.redoStack.splice(index, 1);
        this._releaseEntry(current);
        return false;
      }
      this.undoStack.pop();
      moved = true;
      const restored = await this._restoreEntry(prev);
      if (!restored) {
        const index = this.redoStack.indexOf(current);
        if (index >= 0) this.redoStack.splice(index, 1);
        this._releaseEntry(current);
        this.undoStack.push(prev);
        return false;
      }
      // Once decoded into the active canvas, this popped source has no owner.
      this._releaseEntry(prev);
      this._maybePersistSessionBackup();
      this._notify();
      return true;
    } catch {
      const index = this.redoStack.indexOf(current);
      if (index >= 0) this.redoStack.splice(index, 1);
      this._releaseEntry(current);
      if (moved && !prev._released && !this.undoStack.includes(prev)) this.undoStack.push(prev);
      this._notify();
      return false;
    }
  }

  redo() {
    return this._enqueueOperation(() => this._redoNow());
  }

  async _redoNow() {
    const stateBeforeFinalizing = this.captureState?.();
    this.onBeforeRestore?.();
    if (this._transaction) this.commitTransaction();
    if (this.redoStack.length === 0 || this._disposed) return false;
    const admission = this._snapshotAdmission();
    if (!admission.ok) {
      this._reportSnapshotRejection(admission);
      return false;
    }
    const next = this.redoStack[this.redoStack.length - 1];
    const current = this._captureEntry({
      id: this._newId('session'),
      kind: 'session',
      state: stateBeforeFinalizing,
    });
    if (!current.failed) this.undoStack.push(current);
    this._trimToLimits();
    let moved = false;
    try {
      const source = await this._entrySource(next);
      if (!source || !this.redoStack.includes(next)) {
        const index = this.undoStack.indexOf(current);
        if (index >= 0) this.undoStack.splice(index, 1);
        this._releaseEntry(current);
        return false;
      }
      this.redoStack.pop();
      moved = true;
      const restored = await this._restoreEntry(next);
      if (!restored) {
        const index = this.undoStack.indexOf(current);
        if (index >= 0) this.undoStack.splice(index, 1);
        this._releaseEntry(current);
        this.redoStack.push(next);
        return false;
      }
      this._releaseEntry(next);
      this._maybePersistSessionBackup();
      this._notify();
      return true;
    } catch {
      const index = this.undoStack.indexOf(current);
      if (index >= 0) this.undoStack.splice(index, 1);
      this._releaseEntry(current);
      if (moved && !next._released && !this.redoStack.includes(next)) this.redoStack.push(next);
      this._notify();
      return false;
    }
  }

  async restore(entry) {
    if (this._disposed) return false;
    this.onBeforeRestore?.();
    if (this._transaction) this.commitTransaction();
    return this._restoreEntry(entry);
  }

  // Compatibility alias for older callers; new UI code uses the public method.
  async _restore(entry) {
    return this.restore(entry);
  }

  clear() {
    this._sessionBackupGeneration += 1;
    this._releaseEntries(this.undoStack);
    this._releaseEntries(this.redoStack);
    this._releaseEntry(this._currentEntry);
    this.undoStack = [];
    this.redoStack = [];
    this._currentEntry = null;
    this._currentSignature = null;
    this._lastSnapshotSig = null;
    this._sessionBackup = null;
    this._showCurrent = true;
    try { this._sessionStorage?.removeItem?.(SESSION_BACKUP_KEY); } catch {}
    this._notify();
  }

  clearSession() { this.clear(); }

  persistSession() { this._persistSessionBackup(); }

  async waitForPendingSnapshots() {
    await Promise.all([...this._pendingEntries].map((entry) => entry.ready));
  }

  // Release browser-owned object URLs when a document/tab owner goes away.
  // Any previously persisted short-sessionStorage backup is intentionally kept.
  dispose() {
    if (this._disposed) return;
    this.eventTarget?.removeEventListener?.('pagehide', this._sessionLifecycleHandler);
    this._sessionBackupGeneration += 1;
    this._releaseEntries(this.undoStack);
    this._releaseEntries(this.redoStack);
    this._releaseEntry(this._currentEntry);
    this._releaseEntry(this._transaction?.entry);
    this._transaction = null;
    this.undoStack = [];
    this.redoStack = [];
    this._currentEntry = null;
    this._disposed = true;
    this._notify();
  }

  destroy() { this.dispose(); }

  getMemoryReport() {
    const stackReport = summarizeHistoryMemory([...this.undoStack, ...this.redoStack]);
    const currentReport = this._currentEntry ? summarizeHistoryMemory([this._currentEntry]) : null;
    return {
      ...stackReport,
      currentPreviewBytes: currentReport?.undoBytes || 0,
      currentPreviewObjectUrlCount: currentReport?.objectUrlCount || 0,
      objectUrlCount: stackReport.objectUrlCount + (currentReport?.objectUrlCount || 0),
    };
  }

  _getSnapshotEntries() {
    if (this.undoStack.length > 0) {
      return this.undoStack.slice().reverse().map((entry, index) => {
        if (!entry.id) entry.id = this._newId('session');
        return {
          ...entry,
          _sourceEntry: entry,
          kind: 'session',
          label: `Step ${index + 1}${entry.pending ? ' (saving…)' : ''}`,
        };
      });
    }
    return (this._sessionBackup || []).map((entry, index) => ({
      ...entry,
      id: entry.id || `session-backup-${index}`,
      kind: 'session',
      label: entry.label || `Step ${index + 1} (last visit)`,
    }));
  }

  _currentPreviewEntry() {
    const signature = this.canvasManager._pixelsSignature?.()
      || `${this.canvasManager?.width || 0}x${this.canvasManager?.height || 0}`;
    if (!this._currentEntry || this._currentSignature !== signature) {
      this._releaseEntry(this._currentEntry);
      this._currentEntry = this._captureEntry({ id: 'current', kind: 'current', label: 'Current' });
      this._currentSignature = signature;
      if (this._currentEntry.failed) {
        this._currentEntry = null;
        return null;
      }
    }
    return this._currentEntry;
  }

  _takeCurrentPreviewForSnapshot(signature, id) {
    const entry = this._currentEntry;
    if (!entry || entry._released || !signature || this._currentSignature !== signature) return null;
    // The Session panel may already have started a capture of these exact
    // pixels. Transfer that ownership into undo rather than encoding A twice
    // just because the user happened to open the panel before drawing B.
    this._currentEntry = null;
    this._currentSignature = null;
    entry.id = id;
    entry.kind = 'session';
    entry.label = null;
    return entry;
  }

  // Session tab data: current first, then newest snapshots, with stable IDs.
  // The current preview is captured at most once per pixel signature, rather
  // than re-encoding the full canvas each time the panel is rendered.
  getSessionEntries() {
    const entries = this._getSnapshotEntries();
    if (this._showCurrent && !this._disposed) {
      const live = this._currentPreviewEntry();
      if (live) entries.unshift({ ...live, _sourceEntry: live, kind: 'current', label: 'Current' });
    }
    return entries;
  }

  removeSessionEntry(id) {
    if (!id) return false;
    if (id === 'current') {
      if (!this._showCurrent) return false;
      this._showCurrent = false;
      this._releaseEntry(this._currentEntry);
      this._currentEntry = null;
      this._currentSignature = null;
      this._notify();
      return true;
    }
    const undoIndex = this.undoStack.findIndex((entry) => entry.id === id);
    if (undoIndex >= 0) {
      const [entry] = this.undoStack.splice(undoIndex, 1);
      this._releaseEntry(entry);
      this._maybePersistSessionBackup();
      this._notify();
      return true;
    }
    if (!this._sessionBackup) return false;
    const before = this._sessionBackup.length;
    this._sessionBackup = this._sessionBackup.filter((entry) => entry.id !== id);
    const changed = before !== this._sessionBackup.length;
    if (changed) {
      this._maybePersistSessionBackup();
      this._notify();
    }
    return changed;
  }

  _notify() {
    const canUndo = this.undoStack.length > 0 || Boolean(this._transaction?.entry);
    const canRedo = this.redoStack.length > 0;
    this.onChange?.(canUndo, canRedo);
    // Phase 2 step-04: publish undo/redo state so every surface (ribbon,
    // sidebar History tab, mirror actions) subscribes instead of polling.
    this.eventTarget?.dispatchEvent?.(new CustomEvent(EVENTS.historyChanged, { detail: { canUndo, canRedo } }));
  }

  /** Release all held resources: pending entries, object URLs, and queued operations. */
  dispose() {
    if (this._disposed) return;
    this._disposed = true;

    // Stop listening to lifecycle events.
    this.eventTarget?.removeEventListener?.('pagehide', this._sessionLifecycleHandler);

    // Release every managed entry (revokes object URLs, drops blobs).
    this._releaseEntries([...this.undoStack, ...this.redoStack]);
    this.undoStack.length = 0;
    this.redoStack.length = 0;
    if (this._currentEntry) {
      this._releaseEntry(this._currentEntry);
      this._currentEntry = null;
      this._currentSignature = null;
    }
    if (this._transaction?.entry) {
      this._releaseEntry(this._transaction.entry);
      this._transaction.entry = null;
    }
    this._pendingEntries.clear();

    // Reset the operation chain so no stale promise keeps resolving.
    this._operationTail = Promise.resolve();
    this._operationInFlight = false;
  }
}

// Async thumbnails (~96px jpeg) for the sessionStorage backup so a refresh
// restores previews without persisting short-lived blob: URLs.
const makeSessionThumbs = async (entries, maxSize = 96) => Promise.all(entries.map(async (entry) => {
  try {
    const source = entry.objectUrl || entry.dataUrl;
    const thumb = await downscaleImageUrlAsync(source, maxSize);
    // A blob URL is never safe to serialize. If thumbnail generation fails,
    // retain only already-inline legacy data, otherwise omit this backup entry.
    const dataUrl = isInlineDataUrl(thumb)
      ? thumb
      : (isInlineDataUrl(source) ? source : null);
    return {
      id: entry.id,
      kind: 'session',
      label: entry.label,
      width: entry.width,
      height: entry.height,
      dataUrl,
    };
  } catch {
    return null;
  }
}));

const downscaleImageUrlAsync = (source, maxSize = 96) => new Promise((resolve) => {
  try {
    if (!source || typeof Image === 'undefined' || typeof document === 'undefined') return resolve(null);
    // Short inline data URLs are already appropriate for sessionStorage. Blob
    // URLs must still be rasterized because they die as soon as this page does.
    if (isInlineDataUrl(source) && source.length < 60 * 1024) return resolve(source);
    const img = new Image();
    img.onload = () => {
      try {
        const scale = Math.min(1, maxSize / Math.max(1, Math.max(img.width, img.height)));
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(img.width * scale));
        canvas.height = Math.max(1, Math.round(img.height * scale));
        canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL('image/jpeg', 0.7));
      } catch { resolve(null); }
    };
    img.onerror = () => resolve(null);
    img.src = source;
  } catch { resolve(null); }
});
