/**
 * WriteMyFont Studio — Reliable AutoSave Manager (autosave.js)
 * Triggers save after stroke end (debounced to merge rapid strokes),
 * before switching glyph/project, on visibilitychange (hidden), and on pagehide.
 * Does NOT rely solely on beforeunload.
 */

export class AutoSaveManager {
  constructor({ delayMs = 900, enabled = true, onSave, onStatusChange }) {
    this.delayMs = delayMs;
    this.enabled = enabled;
    this.onSave = onSave;
    this.onStatusChange = onStatusChange || (() => {});
    this.timer = null;
    this.isDirty = false;
    this.isSaving = false;
    this.pendingReason = null;
    this.status = 'saved'; // 'editing' | 'saving' | 'saved' | 'error'
    this._boundVisibility = this._handleVisibilityChange.bind(this);
    this._boundPageHide = this._handlePageHide.bind(this);
  }

  attachLifecycleListeners() {
    document.addEventListener('visibilitychange', this._boundVisibility);
    window.addEventListener('pagehide', this._boundPageHide);
  }

  detachLifecycleListeners() {
    document.removeEventListener('visibilitychange', this._boundVisibility);
    window.removeEventListener('pagehide', this._boundPageHide);
    if (this.timer) {
      clearTimeout(this.timer);
      this.timer = null;
    }
  }

  setConfig({ delayMs, enabled }) {
    if (typeof delayMs === 'number' && delayMs >= 200) this.delayMs = delayMs;
    if (typeof enabled === 'boolean') this.enabled = enabled;
  }

  setStatus(status, message = '') {
    this.status = status;
    this.onStatusChange(status, message);
  }

  markDirty(reason = 'stroke') {
    this.isDirty = true;
    this.pendingReason = reason;
    this.setStatus('editing', '正在編輯');

    if (!this.enabled) return;

    if (this.timer) clearTimeout(this.timer);
    this.timer = setTimeout(() => {
      this.flush('debounced');
    }, this.delayMs);
  }

  async flush(reason = 'manual') {
    if (this.timer) {
      clearTimeout(this.timer);
      this.timer = null;
    }
    if (!this.isDirty || this.isSaving) return { skipped: true };

    this.isSaving = true;
    this.setStatus('saving', '保存中...');
    try {
      await this.onSave(reason);
      this.isDirty = false;
      this.pendingReason = null;
      this.setStatus('saved', '已保存');
      return { ok: true };
    } catch (err) {
      console.error('[autosave] Save failed:', err);
      this.setStatus('error', '保存失敗');
      return { ok: false, error: err };
    } finally {
      this.isSaving = false;
    }
  }

  _handleVisibilityChange() {
    if (document.visibilityState === 'hidden' && this.isDirty) {
      this.flush('visibilitychange');
    }
  }

  _handlePageHide() {
    if (this.isDirty) {
      this.flush('pagehide');
    }
  }
}
