/**
 * WriteMyFont Studio — Backup & Restore Module (backup.js)
 * Supports:
 * - Single project full JSON export (metadata + glyphs + SVG + strokes + thumbnails)
 * - All projects full JSON export
 * - JSON import with schema validation, preview summary, and duplicate handling
 * - Legacy WriteMyFont (.txt tab-separated) import
 */

import {
  getProject,
  getAllProjects,
  putProject,
  getProjectGlyphs,
  getProjectStrokes,
  getProjectThumbnails,
  batchPutGlyphs,
  batchPutStrokes,
  batchPutThumbnails,
} from './database.js';

export const BACKUP_FORMAT = 'WriteMyFontStudioBackup';
export const BACKUP_VERSION = 1;

function triggerDownload(text, fileName, mime = 'application/json') {
  const blob = new Blob([text], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

function safeFileName(name) {
  return String(name || 'project').replace(/[\\/:*?"<>|\s]+/g, '_').slice(0, 40);
}

export async function exportProjectJSON(projectId) {
  const project = await getProject(projectId);
  if (!project) throw new Error('找不到指定的專案');

  const [glyphs, strokes, thumbnails] = await Promise.all([
    getProjectGlyphs(projectId),
    getProjectStrokes(projectId),
    getProjectThumbnails(projectId),
  ]);

  const payload = {
    format: BACKUP_FORMAT,
    version: BACKUP_VERSION,
    scope: 'single',
    exportedAt: new Date().toISOString(),
    projects: [
      {
        meta: project,
        glyphs,
        strokes,
        thumbnails,
      },
    ],
  };

  const stamp = new Date().toISOString().slice(0, 10);
  const fileName = `${safeFileName(project.fontNameEng || project.name)}_${stamp}.wmfs.json`;
  triggerDownload(JSON.stringify(payload, null, 2), fileName);
  return { fileName, glyphCount: glyphs.length, strokeCount: strokes.length };
}

export async function exportAllProjectsJSON() {
  const projects = await getAllProjects();
  if (!projects.length) throw new Error('目前沒有可匯出的專案');

  const items = [];
  let totalGlyphs = 0;
  for (const proj of projects) {
    const [glyphs, strokes, thumbnails] = await Promise.all([
      getProjectGlyphs(proj.id),
      getProjectStrokes(proj.id),
      getProjectThumbnails(proj.id),
    ]);
    totalGlyphs += glyphs.length;
    items.push({ meta: proj, glyphs, strokes, thumbnails });
  }

  const payload = {
    format: BACKUP_FORMAT,
    version: BACKUP_VERSION,
    scope: 'all',
    exportedAt: new Date().toISOString(),
    projects: items,
  };

  const stamp = new Date().toISOString().slice(0, 10);
  const fileName = `WriteMyFontStudio_All_${stamp}.wmfs.json`;
  triggerDownload(JSON.stringify(payload, null, 2), fileName);
  return { fileName, projectCount: projects.length, glyphCount: totalGlyphs };
}

/**
 * Parse and validate an imported JSON backup without modifying IndexedDB yet
 */
export function parseAndValidateBackupJSON(rawText) {
  let data;
  try {
    data = JSON.parse(rawText);
  } catch (err) {
    throw new Error('JSON 格式無效，無法解析檔案內容。');
  }

  if (!data || typeof data !== 'object') {
    throw new Error('備份檔案結構不正確。');
  }

  if (data.format !== BACKUP_FORMAT || !Array.isArray(data.projects)) {
    throw new Error('這不是有效的 WriteMyFont Studio 備份檔（缺少 format 或 projects 欄位）。');
  }

  const validated = [];
  for (const entry of data.projects) {
    if (!entry || !entry.meta || !entry.meta.id || !entry.meta.name) {
      throw new Error('備份檔中的專案資料缺少必要欄位（id / name）。');
    }
    const glyphs = Array.isArray(entry.glyphs) ? entry.glyphs : [];
    const strokes = Array.isArray(entry.strokes) ? entry.strokes : [];
    const thumbnails = Array.isArray(entry.thumbnails) ? entry.thumbnails : [];
    validated.push({
      meta: entry.meta,
      glyphs,
      strokes,
      thumbnails,
    });
  }

  if (!validated.length) {
    throw new Error('備份檔中沒有任何專案資料。');
  }

  return {
    format: data.format,
    version: data.version || 1,
    exportedAt: data.exportedAt || null,
    projects: validated,
  };
}

/**
 * Restore validated backup into IndexedDB with duplicate policy: 'copy' | 'overwrite' | 'skip'
 */
export async function restoreBackupData(parsed, duplicatePolicy = 'copy') {
  const existingProjects = await getAllProjects();
  const existingIds = new Set(existingProjects.map((p) => p.id));

  const restored = [];
  for (const entry of parsed.projects) {
    let targetId = entry.meta.id;
    let targetName = entry.meta.name;

    if (existingIds.has(targetId)) {
      if (duplicatePolicy === 'skip') continue;
      if (duplicatePolicy === 'copy') {
        targetId = `proj_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
        targetName = `${entry.meta.name} (匯入)`;
      }
    }

    const newMeta = {
      ...entry.meta,
      id: targetId,
      name: targetName,
      updatedAt: Date.now(),
    };

    await putProject(newMeta);

    const gRecords = entry.glyphs.map((g) => ({
      ...g,
      projectId: targetId,
      glyphName: g.glyphName || (g.key ? g.key.split('::').pop() : ''),
    })).filter((g) => g.glyphName);

    const sRecords = entry.strokes.map((s) => ({
      ...s,
      projectId: targetId,
      glyphName: s.glyphName || (s.key ? s.key.split('::').pop() : ''),
    })).filter((s) => s.glyphName);

    const tRecords = entry.thumbnails.map((t) => ({
      ...t,
      projectId: targetId,
      glyphName: t.glyphName || (t.key ? t.key.split('::').pop() : ''),
    })).filter((t) => t.glyphName);

    if (gRecords.length) await batchPutGlyphs(gRecords);
    if (sRecords.length) await batchPutStrokes(sRecords);
    if (tRecords.length) await batchPutThumbnails(tRecords);

    restored.push(newMeta);
    existingIds.add(targetId);
  }

  return restored;
}

/**
 * Import legacy WriteMyFont tab-separated .txt backup as a brand new project
 */
export async function importLegacyTxtBackup(rawText, projectName = '原版 WriteMyFont 匯入專案') {
  const lines = rawText.split(/\r?\n/);
  const kv = new Map();
  for (const line of lines) {
    if (!line.trim()) continue;
    const tabIdx = line.indexOf('\t');
    if (tabIdx < 0) continue;
    kv.set(line.slice(0, tabIdx).trim(), line.slice(tabIdx + 1).trim());
  }

  const glyphMap = new Map();
  for (const [k, v] of kv.entries()) {
    if (k.startsWith('g_')) {
      const gn = k.slice(2);
      const cur = glyphMap.get(gn) || { glyphName: gn, status: 'done' };
      cur.pngData = v;
      glyphMap.set(gn, cur);
    } else if (k.startsWith('s_')) {
      const gn = k.slice(2);
      const cur = glyphMap.get(gn) || { glyphName: gn, status: 'done' };
      cur.svgPath = v;
      glyphMap.set(gn, cur);
    }
  }

  if (!glyphMap.size) {
    throw new Error('在這個 .txt 檔案中找不到任何原版 WriteMyFont 字元資料（g_ / s_）。');
  }

  const newId = `proj_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  const glyphNames = Array.from(glyphMap.keys());
  const meta = {
    id: newId,
    name: projectName,
    fontNameEng: kv.get('fontNameEng') || 'MyFreehandFont',
    fontNameCJK: kv.get('fontNameCJK') || '我的手寫字型',
    author: 'WriteMyFont Legacy Import',
    version: '1.0',
    lang: 'zh-TW',
    charsets: ['custom'],
    glyphList: glyphNames,
    customText: '',
    completedCount: glyphNames.length,
    totalCount: glyphNames.length,
    scaleRate: Number(kv.get('scaleRate')) || 100,
    noFixedWidth: kv.get('noFixedWidthFlag') === 'Y',
    createdAt: Date.now(),
    updatedAt: Date.now(),
  };

  await putProject(meta);
  const gRecords = Array.from(glyphMap.values()).map((g) => ({
    ...g,
    projectId: newId,
    updatedAt: Date.now(),
  }));
  await batchPutGlyphs(gRecords);

  return meta;
}
