/**
 * WriteMyFont Studio — LocalStorage Manager (storage.js)
 * Handles user settings, theme, project index, workspace preferences,
 * last active project/glyph, and PWA install prompt preferences.
 */

const STORAGE_VERSION = 1;
const KEYS = {
  VERSION: 'wmfs_schema_version',
  SETTINGS: 'wmfs_settings',
  PROJECT_INDEX: 'wmfs_project_index',
  LAST_STATE: 'wmfs_last_state',
  PWA: 'wmfs_pwa_prefs',
};

export const DEFAULT_SETTINGS = {
  theme: 'light', // 'light' | 'dark' | 'system'
  canvasBackground: '#ffffff',
  brushType: 0,
  brushColor: '#18181b',
  lineWidth: 14,
  scaleRate: 100,
  gridType: '3x3grid', // '3x3grid' | '3x3grid-new' | '2x2grid' | 'stargrid' | 'boxgrid' | 'nogrid'
  showTraceGuide: true,
  traceOpacity: 0.14,
  showCenterLine: true,
  showBaseline: true,
  showSafeBox: true,
  pressureMode: true,
  pressureEffect: 'none', // 'none' | 'contrast' | 'enhance' | 'enhancex'
  penAngleMode: false,
  autoSaveEnabled: true,
  autoSaveIntervalMs: 900,
  defaultCharset: ['english', 'digits', 'punctuation'],
};

export const DEFAULT_PWA_PREFS = {
  dismissedInstall: false,
  dismissedAt: null,
  lastSeenVersion: '1.0.0',
};

function safeReadJSON(key, fallback) {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw);
    return parsed === null || parsed === undefined ? fallback : parsed;
  } catch (err) {
    console.warn(`[storage] Failed to parse "${key}":`, err);
    return fallback;
  }
}

function safeWriteJSON(key, value) {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
    return { ok: true };
  } catch (err) {
    console.error(`[storage] Failed to write "${key}":`, err);
    const isQuota =
      err?.name === 'QuotaExceededError' ||
      err?.code === 22 ||
      err?.code === 1014;
    return {
      ok: false,
      reason: isQuota ? 'quota_exceeded' : 'write_failed',
      error: err,
    };
  }
}

function migrateIfNeeded() {
  try {
    const current = Number(window.localStorage.getItem(KEYS.VERSION) || '0');
    if (current < STORAGE_VERSION) {
      // Preserve any legacy keys if present
      const legacyTheme = window.localStorage.getItem('theme');
      const existing = safeReadJSON(KEYS.SETTINGS, {});
      if (legacyTheme && !existing.theme) {
        existing.theme = legacyTheme;
      }
      safeWriteJSON(KEYS.SETTINGS, { ...DEFAULT_SETTINGS, ...existing });
      if (!window.localStorage.getItem(KEYS.PROJECT_INDEX)) {
        safeWriteJSON(KEYS.PROJECT_INDEX, []);
      }
      window.localStorage.setItem(KEYS.VERSION, String(STORAGE_VERSION));
    }
  } catch (err) {
    console.warn('[storage] Migration skipped:', err);
  }
}

migrateIfNeeded();

export function loadSettings() {
  const stored = safeReadJSON(KEYS.SETTINGS, {});
  return { ...DEFAULT_SETTINGS, ...stored };
}

export function saveSettings(partialOrFull) {
  const current = loadSettings();
  const merged = { ...current, ...partialOrFull };
  const result = safeWriteJSON(KEYS.SETTINGS, merged);
  return { ...result, settings: merged };
}

export function clearSettings() {
  try {
    window.localStorage.removeItem(KEYS.SETTINGS);
    window.localStorage.removeItem(KEYS.LAST_STATE);
    return { ok: true };
  } catch (err) {
    console.error('[storage] clearSettings failed:', err);
    return { ok: false, error: err };
  }
}

export function loadProjectIndex() {
  const list = safeReadJSON(KEYS.PROJECT_INDEX, []);
  return Array.isArray(list) ? list : [];
}

export function saveProjectIndex(indexOrItem) {
  if (Array.isArray(indexOrItem)) {
    return safeWriteJSON(KEYS.PROJECT_INDEX, indexOrItem);
  }
  if (indexOrItem && indexOrItem.id) {
    const list = loadProjectIndex();
    const idx = list.findIndex((p) => p.id === indexOrItem.id);
    if (idx >= 0) {
      list[idx] = { ...list[idx], ...indexOrItem };
    } else {
      list.unshift(indexOrItem);
    }
    return safeWriteJSON(KEYS.PROJECT_INDEX, list);
  }
  return { ok: false, reason: 'invalid_argument' };
}

export function deleteProjectIndex(projectId) {
  const list = loadProjectIndex().filter((p) => p.id !== projectId);
  return safeWriteJSON(KEYS.PROJECT_INDEX, list);
}

export function loadLastState() {
  return safeReadJSON(KEYS.LAST_STATE, {
    projectId: null,
    glyphName: null,
    route: 'home',
  });
}

export function saveLastState(state) {
  const current = loadLastState();
  return safeWriteJSON(KEYS.LAST_STATE, { ...current, ...state, updatedAt: Date.now() });
}

export function loadPwaPrefs() {
  const stored = safeReadJSON(KEYS.PWA, {});
  return { ...DEFAULT_PWA_PREFS, ...stored };
}

export function savePwaPrefs(prefs) {
  const current = loadPwaPrefs();
  return safeWriteJSON(KEYS.PWA, { ...current, ...prefs });
}

export function clearAllLocalStorage() {
  try {
    Object.values(KEYS).forEach((k) => window.localStorage.removeItem(k));
    return { ok: true };
  } catch (err) {
    console.error('[storage] clearAllLocalStorage failed:', err);
    return { ok: false, error: err };
  }
}

export function getStorageEstimateInfo() {
  let bytes = 0;
  try {
    for (let i = 0; i < window.localStorage.length; i++) {
      const k = window.localStorage.key(i);
      const v = window.localStorage.getItem(k) || '';
      bytes += (k.length + v.length) * 2;
    }
  } catch (_) {}
  return { bytes };
}
