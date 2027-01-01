/**
 * WriteMyFont Studio — IndexedDB Manager (database.js)
 * Database: WriteMyFontStudio
 * Object Stores: projects, glyphs, strokes, thumbnails, backups
 * Every glyph, stroke, and thumbnail record is strictly isolated by projectId.
 */

export const DB_NAME = 'WriteMyFontStudio';
export const DB_VERSION = 1;

export const STORES = {
  PROJECTS: 'projects',
  GLYPHS: 'glyphs',
  STROKES: 'strokes',
  THUMBNAILS: 'thumbnails',
  BACKUPS: 'backups',
};

let dbInstance = null;

export function makeGlyphKey(projectId, glyphName) {
  return `${projectId}::${glyphName}`;
}

export function openDB() {
  if (dbInstance) return Promise.resolve(dbInstance);

  return new Promise((resolve, reject) => {
    if (!('indexedDB' in window)) {
      reject(new Error('此瀏覽器不支援 IndexedDB，無法離線儲存字型資料。'));
      return;
    }

    const request = indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = (event) => {
      const db = event.target.result;

      if (!db.objectStoreNames.contains(STORES.PROJECTS)) {
        const ps = db.createObjectStore(STORES.PROJECTS, { keyPath: 'id' });
        ps.createIndex('updatedAt', 'updatedAt', { unique: false });
        ps.createIndex('name', 'name', { unique: false });
      }

      if (!db.objectStoreNames.contains(STORES.GLYPHS)) {
        const gs = db.createObjectStore(STORES.GLYPHS, { keyPath: 'key' });
        gs.createIndex('projectId', 'projectId', { unique: false });
        gs.createIndex('projectStatus', ['projectId', 'status'], { unique: false });
      }

      if (!db.objectStoreNames.contains(STORES.STROKES)) {
        const ss = db.createObjectStore(STORES.STROKES, { keyPath: 'key' });
        ss.createIndex('projectId', 'projectId', { unique: false });
      }

      if (!db.objectStoreNames.contains(STORES.THUMBNAILS)) {
        const ts = db.createObjectStore(STORES.THUMBNAILS, { keyPath: 'key' });
        ts.createIndex('projectId', 'projectId', { unique: false });
      }

      if (!db.objectStoreNames.contains(STORES.BACKUPS)) {
        const bs = db.createObjectStore(STORES.BACKUPS, { keyPath: 'id' });
        bs.createIndex('projectId', 'projectId', { unique: false });
        bs.createIndex('createdAt', 'createdAt', { unique: false });
      }
    };

    request.onsuccess = (event) => {
      dbInstance = event.target.result;
      dbInstance.onversionchange = () => {
        dbInstance.close();
        dbInstance = null;
      };
      resolve(dbInstance);
    };

    request.onerror = (event) => {
      reject(event.target.error || new Error('無法開啟 IndexedDB 資料庫'));
    };

    request.onblocked = () => {
      console.warn('[database] IndexedDB upgrade blocked by another tab.');
    };
  });
}

function runTx(storeName, mode, operation) {
  return openDB().then((db) => new Promise((resolve, reject) => {
    const tx = db.transaction([storeName], mode);
    const store = tx.objectStore(storeName);
    let result;
    try {
      const req = operation(store, tx);
      if (req && typeof req.onsuccess !== 'undefined') {
        req.onsuccess = () => { result = req.result; };
        req.onerror = () => reject(req.error);
      }
    } catch (err) {
      reject(err);
      return;
    }
    tx.oncomplete = () => resolve(result);
    tx.onerror = () => reject(tx.error || new Error('IndexedDB 交易失敗'));
    tx.onabort = () => reject(tx.error || new Error('IndexedDB 交易已中止'));
  }));
}

/* ==================== PROJECTS ==================== */

export function putProject(project) {
  const now = Date.now();
  const record = {
    ...project,
    createdAt: project.createdAt || now,
    updatedAt: now,
  };
  return runTx(STORES.PROJECTS, 'readwrite', (store) => store.put(record)).then(() => record);
}

export function getProject(projectId) {
  return runTx(STORES.PROJECTS, 'readonly', (store) => store.get(projectId));
}

export function getAllProjects() {
  return runTx(STORES.PROJECTS, 'readonly', (store) => store.getAll())
    .then((rows) => (rows || []).sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0)));
}

export async function deleteProjectCascade(projectId) {
  const db = await openDB();
  const storeNames = [STORES.PROJECTS, STORES.GLYPHS, STORES.STROKES, STORES.THUMBNAILS, STORES.BACKUPS];

  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeNames, 'readwrite');

    tx.objectStore(STORES.PROJECTS).delete(projectId);

    [STORES.GLYPHS, STORES.STROKES, STORES.THUMBNAILS, STORES.BACKUPS].forEach((name) => {
      const idx = tx.objectStore(name).index('projectId');
      const range = IDBKeyRange.only(projectId);
      const cursorReq = idx.openKeyCursor(range);
      cursorReq.onsuccess = (e) => {
        const cursor = e.target.result;
        if (cursor) {
          tx.objectStore(name).delete(cursor.primaryKey);
          cursor.continue();
        }
      };
    });

    tx.oncomplete = () => resolve(true);
    tx.onerror = () => reject(tx.error);
  });
}

/* ==================== GLYPHS ==================== */

export function putGlyph(projectId, glyphName, data) {
  const key = makeGlyphKey(projectId, glyphName);
  const record = {
    ...data,
    key,
    projectId,
    glyphName,
    updatedAt: Date.now(),
  };
  return runTx(STORES.GLYPHS, 'readwrite', (store) => store.put(record)).then(() => record);
}

export function getGlyph(projectId, glyphName) {
  return runTx(STORES.GLYPHS, 'readonly', (store) => store.get(makeGlyphKey(projectId, glyphName)));
}

export function deleteGlyph(projectId, glyphName) {
  const key = makeGlyphKey(projectId, glyphName);
  return openDB().then((db) => new Promise((resolve, reject) => {
    const tx = db.transaction([STORES.GLYPHS, STORES.STROKES, STORES.THUMBNAILS], 'readwrite');
    tx.objectStore(STORES.GLYPHS).delete(key);
    tx.objectStore(STORES.STROKES).delete(key);
    tx.objectStore(STORES.THUMBNAILS).delete(key);
    tx.oncomplete = () => resolve(true);
    tx.onerror = () => reject(tx.error);
  }));
}

export function getProjectGlyphs(projectId) {
  return runTx(STORES.GLYPHS, 'readonly', (store) =>
    store.index('projectId').getAll(IDBKeyRange.only(projectId))
  ).then((rows) => rows || []);
}

export function batchPutGlyphs(records) {
  if (!records || !records.length) return Promise.resolve([]);
  return openDB().then((db) => new Promise((resolve, reject) => {
    const tx = db.transaction([STORES.GLYPHS], 'readwrite');
    const store = tx.objectStore(STORES.GLYPHS);
    for (const r of records) {
      store.put({
        ...r,
        key: makeGlyphKey(r.projectId, r.glyphName),
        updatedAt: r.updatedAt || Date.now(),
      });
    }
    tx.oncomplete = () => resolve(records);
    tx.onerror = () => reject(tx.error);
  }));
}

export function batchDeleteGlyphs(projectId, glyphNames) {
  if (!glyphNames || !glyphNames.length) return Promise.resolve(true);
  return openDB().then((db) => new Promise((resolve, reject) => {
    const tx = db.transaction([STORES.GLYPHS, STORES.STROKES, STORES.THUMBNAILS], 'readwrite');
    for (const gname of glyphNames) {
      const key = makeGlyphKey(projectId, gname);
      tx.objectStore(STORES.GLYPHS).delete(key);
      tx.objectStore(STORES.STROKES).delete(key);
      tx.objectStore(STORES.THUMBNAILS).delete(key);
    }
    tx.oncomplete = () => resolve(true);
    tx.onerror = () => reject(tx.error);
  }));
}

export function getProjectGlyphKeys(projectId) {
  return openDB().then((db) => new Promise((resolve, reject) => {
    const tx = db.transaction([STORES.GLYPHS], 'readonly');
    const idx = tx.objectStore(STORES.GLYPHS).index('projectId');
    const req = idx.getAll(IDBKeyRange.only(projectId));
    req.onsuccess = () => {
      const map = new Map();
      (req.result || []).forEach((g) => map.set(g.glyphName, g));
      resolve(map);
    };
    req.onerror = () => reject(req.error);
  }));
}

/* ==================== STROKES ==================== */

export function putStrokes(projectId, glyphName, strokes) {
  const key = makeGlyphKey(projectId, glyphName);
  const record = {
    key,
    projectId,
    glyphName,
    strokes: strokes || [],
    updatedAt: Date.now(),
  };
  return runTx(STORES.STROKES, 'readwrite', (store) => store.put(record)).then(() => record);
}

export function getStrokes(projectId, glyphName) {
  return runTx(STORES.STROKES, 'readonly', (store) => store.get(makeGlyphKey(projectId, glyphName)));
}

export function getProjectStrokes(projectId) {
  return runTx(STORES.STROKES, 'readonly', (store) =>
    store.index('projectId').getAll(IDBKeyRange.only(projectId))
  ).then((rows) => rows || []);
}

export function batchPutStrokes(records) {
  if (!records || !records.length) return Promise.resolve([]);
  return openDB().then((db) => new Promise((resolve, reject) => {
    const tx = db.transaction([STORES.STROKES], 'readwrite');
    const store = tx.objectStore(STORES.STROKES);
    for (const r of records) {
      store.put({
        ...r,
        key: makeGlyphKey(r.projectId, r.glyphName),
        updatedAt: r.updatedAt || Date.now(),
      });
    }
    tx.oncomplete = () => resolve(records);
    tx.onerror = () => reject(tx.error);
  }));
}

/* ==================== THUMBNAILS ==================== */

export function putThumbnail(projectId, glyphName, dataUrl) {
  const key = makeGlyphKey(projectId, glyphName);
  const record = { key, projectId, glyphName, dataUrl, updatedAt: Date.now() };
  return runTx(STORES.THUMBNAILS, 'readwrite', (store) => store.put(record)).then(() => record);
}

export function getThumbnail(projectId, glyphName) {
  return runTx(STORES.THUMBNAILS, 'readonly', (store) => store.get(makeGlyphKey(projectId, glyphName)));
}

export function getProjectThumbnails(projectId) {
  return runTx(STORES.THUMBNAILS, 'readonly', (store) =>
    store.index('projectId').getAll(IDBKeyRange.only(projectId))
  ).then((rows) => rows || []);
}

export function batchPutThumbnails(records) {
  if (!records || !records.length) return Promise.resolve([]);
  return openDB().then((db) => new Promise((resolve, reject) => {
    const tx = db.transaction([STORES.THUMBNAILS], 'readwrite');
    const store = tx.objectStore(STORES.THUMBNAILS);
    for (const r of records) {
      store.put({
        ...r,
        key: makeGlyphKey(r.projectId, r.glyphName),
        updatedAt: r.updatedAt || Date.now(),
      });
    }
    tx.oncomplete = () => resolve(records);
    tx.onerror = () => reject(tx.error);
  }));
}

/* ==================== BACKUPS ==================== */

export function putBackupSnapshot(projectId, label, payload) {
  const record = {
    id: `bk_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    projectId,
    label,
    payload,
    createdAt: Date.now(),
  };
  return runTx(STORES.BACKUPS, 'readwrite', (store) => store.put(record)).then(() => record);
}

export function getProjectBackups(projectId) {
  return runTx(STORES.BACKUPS, 'readonly', (store) =>
    store.index('projectId').getAll(IDBKeyRange.only(projectId))
  ).then((rows) => (rows || []).sort((a, b) => b.createdAt - a.createdAt));
}

/* ==================== CLEAR & STATS ==================== */

export async function clearAllDatabase() {
  const db = await openDB();
  const names = [STORES.PROJECTS, STORES.GLYPHS, STORES.STROKES, STORES.THUMBNAILS, STORES.BACKUPS];
  return new Promise((resolve, reject) => {
    const tx = db.transaction(names, 'readwrite');
    names.forEach((n) => tx.objectStore(n).clear());
    tx.oncomplete = () => resolve(true);
    tx.onerror = () => reject(tx.error);
  });
}

export async function getStorageUsage() {
  if (navigator.storage && navigator.storage.estimate) {
    try {
      return await navigator.storage.estimate();
    } catch (_) {}
  }
  return null;
}

/* ==================== DUPLICATE PROJECT ==================== */

export async function duplicateProjectData(sourceProjectId, newProjectMeta) {
  const glyphs = await getProjectGlyphs(sourceProjectId);
  const strokes = await getProjectStrokes(sourceProjectId);
  const thumbs = await getProjectThumbnails(sourceProjectId);

  const newId = newProjectMeta.id;
  await putProject(newProjectMeta);

  if (glyphs.length) {
    await batchPutGlyphs(glyphs.map((g) => ({ ...g, projectId: newId })));
  }
  if (strokes.length) {
    await batchPutStrokes(strokes.map((s) => ({ ...s, projectId: newId })));
  }
  if (thumbs.length) {
    await batchPutThumbnails(thumbs.map((t) => ({ ...t, projectId: newId })));
  }
  return newProjectMeta;
}

/* ==================== LEGACY WriteMyFont (FontDrawerDB) MIGRATION ==================== */

export function readLegacyFontDrawerDB() {
  return new Promise((resolve) => {
    if (!('indexedDB' in window)) return resolve(null);
    let existed = true;
    const req = indexedDB.open('FontDrawerDB', 1);
    req.onupgradeneeded = () => {
      // Did not exist previously — abort so we don't leave an empty DB around
      existed = false;
      req.transaction.abort();
    };
    req.onerror = () => resolve(null);
    req.onsuccess = (e) => {
      if (!existed) return resolve(null);
      const legacyDb = e.target.result;
      if (!legacyDb.objectStoreNames.contains('FontData')) {
        legacyDb.close();
        return resolve(null);
      }
      const tx = legacyDb.transaction(['FontData'], 'readonly');
      const getAll = tx.objectStore('FontData').getAll();
      getAll.onsuccess = () => {
        const rows = getAll.result || [];
        legacyDb.close();
        if (!rows.length) return resolve(null);
        resolve(rows);
      };
      getAll.onerror = () => {
        legacyDb.close();
        resolve(null);
      };
    };
  });
}
