/**
 * WriteMyFont Studio — Main Application Controller (app.js)
 * Complete SPA with 10 routes:
 *   home | project-new | project-edit | projects | workspace |
 *   glyphs | preview | export | settings | backup | install
 */

import {
  loadSettings,
  saveSettings,
  clearSettings,
  saveProjectIndex,
  deleteProjectIndex,
  loadLastState,
  saveLastState,
  savePwaPrefs,
  clearAllLocalStorage,
  getStorageEstimateInfo,
} from './storage.js';

import {
  openDB,
  putProject,
  getProject,
  getAllProjects,
  deleteProjectCascade,
  duplicateProjectData,
  getGlyph,
  putGlyph,
  deleteGlyph,
  getProjectGlyphs,
  getProjectGlyphKeys,
  batchDeleteGlyphs,
  batchPutGlyphs,
  getStrokes,
  putStrokes,
  putThumbnail,
  getProjectThumbnails,
  clearAllDatabase,
  getStorageUsage,
  readLegacyFontDrawerDB,
} from './database.js';

import {
  CHARSET_PRESETS,
  buildProjectGlyphList,
  charToGlyphName,
  getGlyphMeta,
  formatUnicode,
} from './charsets.js';

import { CanvasEngine } from './canvas-engine.js';
import {
  vectorizeWithPotrace,
  buildOTFFont,
  loadPreviewFontFace,
  downloadOTFBlob,
} from './font-engine.js';
import { AutoSaveManager } from './autosave.js';
import {
  exportProjectJSON,
  exportAllProjectsJSON,
  parseAndValidateBackupJSON,
  restoreBackupData,
  importLegacyTxtBackup,
} from './backup.js';
import {
  detectPlatform,
  canPromptNativeInstall,
  triggerNativeInstall,
  initPWA,
  applyServiceWorkerUpdate,
  clearAllCaches,
} from './pwa.js';

/* ==================== ICONS (Minimal Stroke SVGs) ==================== */
const ICONS = {
  home: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3 10.5 12 3l9 7.5"/><path d="M5 9.5V20h14V9.5"/></svg>`,
  folder: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/></svg>`,
  pen: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/></svg>`,
  grid: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/></svg>`,
  eye: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg>`,
  download: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v12"/><path d="m7 10 5 5 5-5"/><path d="M5 20h14"/></svg>`,
  backup: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2"/><path d="M7 9l5-5 5 5"/><path d="M12 4v12"/></svg>`,
  settings: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9c.26.6.77 1.02 1.4 1.09H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>`,
  install: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="6" y="2" width="12" height="20" rx="2"/><path d="M12 18h.01"/></svg>`,
  plus: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg>`,
  undo: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3 7v6h6"/><path d="M3 13a9 9 0 1 0 3-6.7L3 7"/></svg>`,
  redo: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M21 7v6h-6"/><path d="M21 13a9 9 0 1 1-3-6.7L21 7"/></svg>`,
  trash: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h18"/><path d="M8 6V4h8v2"/><path d="M6 6l1 14h10l1-14"/></svg>`,
  check: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m5 12 5 5L20 7"/></svg>`,
  prev: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m15 18-6-6 6-6"/></svg>`,
  next: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m9 18 6-6-6-6"/></svg>`,
  expand: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7"/></svg>`,
};

const NAV_ITEMS = [
  { id: 'home', label: '首頁', icon: ICONS.home },
  { id: 'projects', label: '專案管理', icon: ICONS.folder },
  { id: 'workspace', label: '手寫工作區', icon: ICONS.pen },
  { id: 'glyphs', label: '字元管理', icon: ICONS.grid },
  { id: 'preview', label: '字型預覽', icon: ICONS.eye },
  { id: 'export', label: '字型輸出', icon: ICONS.download },
  { divider: true },
  { id: 'backup', label: '備份還原', icon: ICONS.backup },
  { id: 'settings', label: '設定', icon: ICONS.settings },
  { id: 'install', label: 'PWA 安裝', icon: ICONS.install },
];

const BOTTOM_NAV_ITEMS = [
  { id: 'home', label: '首頁', icon: ICONS.home },
  { id: 'workspace', label: '手寫', icon: ICONS.pen },
  { id: 'glyphs', label: '字元', icon: ICONS.grid },
  { id: 'preview', label: '預覽', icon: ICONS.eye },
  { id: 'settings', label: '更多', icon: ICONS.settings },
];

/* ==================== APP STATE ==================== */
const state = {
  route: 'home',
  settings: loadSettings(),
  projects: [],
  activeProject: null,
  activeGlyphName: null,
  editingProjectId: null,
  homeSearch: '',
  homeSort: 'updatedAt',
  glyphFilter: 'all', // 'all' | 'todo' | 'editing' | 'done'
  glyphSearch: '',
  glyphPage: 0,
  glyphPageSize: 48,
  selectedGlyphs: new Set(),
  previewText: 'WriteMyFont Studio\n手寫字型測試 0123456789\n繁體中文・英文・數字・標點！',
  previewSize: 42,
  previewTracking: 2,
  previewLineHeight: 1.5,
  previewMissingChars: [],
  previewReady: false,
  previewIncludedSet: new Set(),
  saveStatus: 'saved', // 'editing' | 'saving' | 'saved' | 'error'
  saveStatusText: '已保存',
  canvasZoom: 1,
  isFullscreen: false,
  lastBuiltOTF: null,
};

let canvasEngine = null;
let autoSave = null;
let systemThemeMql = null;

/* ==================== UTILITIES ==================== */
function esc(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function fmtDate(ts) {
  if (!ts) return '—';
  const d = new Date(ts);
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}/${pad(d.getMonth() + 1)}/${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function toast(msg, type = 'info') {
  const wrap = document.getElementById('toastContainer');
  if (!wrap) return;
  const el = document.createElement('div');
  el.className = `toast ${type}`;
  el.textContent = msg;
  wrap.appendChild(el);
  setTimeout(() => {
    el.style.opacity = '0';
    el.style.transition = 'opacity 0.25s';
    setTimeout(() => el.remove(), 260);
  }, 2900);
}

function applyTheme(theme) {
  const resolved = theme === 'system'
    ? (window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light')
    : theme;
  document.documentElement.setAttribute('data-theme', resolved === 'dark' ? 'dark' : 'light');
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', resolved === 'dark' ? '#181b21' : '#ffffff');
}

function openModal({ title, bodyHtml, footerHtml = '', onOpen }) {
  const bd = document.getElementById('modalBackdrop');
  document.getElementById('modalTitle').textContent = title;
  document.getElementById('modalBody').innerHTML = bodyHtml;
  document.getElementById('modalFooter').innerHTML = footerHtml;
  bd.classList.add('open');
  if (onOpen) onOpen(bd);
}

function closeModal() {
  document.getElementById('modalBackdrop').classList.remove('open');
}

function syncProjectIndex() {
  saveProjectIndex(state.projects.map((p) => ({
    id: p.id,
    name: p.name,
    fontNameEng: p.fontNameEng,
    fontNameCJK: p.fontNameCJK,
    author: p.author,
    version: p.version,
    completedCount: p.completedCount || 0,
    totalCount: p.totalCount || (p.glyphList ? p.glyphList.length : 0),
    updatedAt: p.updatedAt,
  })));
}

async function refreshProjects() {
  state.projects = await getAllProjects();
  syncProjectIndex();
  if (state.activeProject) {
    const found = state.projects.find((p) => p.id === state.activeProject.id);
    state.activeProject = found || state.projects[0] || null;
  } else {
    const last = loadLastState();
    state.activeProject = state.projects.find((p) => p.id === last.projectId) || state.projects[0] || null;
  }
  updateSidebarMeta();
}

async function recalcProjectProgress(projectId) {
  const proj = await getProject(projectId);
  if (!proj) return null;
  const glyphs = await getProjectGlyphs(projectId);
  const doneCount = glyphs.filter((g) => g.status === 'done' || g.svgPath).length;
  const totalCount = (proj.glyphList || []).length;
  const updated = {
    ...proj,
    completedCount: doneCount,
    totalCount,
    updatedAt: Date.now(),
  };
  await putProject(updated);
  const idx = state.projects.findIndex((p) => p.id === projectId);
  if (idx >= 0) state.projects[idx] = updated;
  if (state.activeProject && state.activeProject.id === projectId) {
    state.activeProject = updated;
  }
  syncProjectIndex();
  updateSidebarMeta();
  return updated;
}

function updateSidebarMeta() {
  const nameEl = document.getElementById('sidebarProjectName');
  const fillEl = document.getElementById('sidebarProgressFill');
  const textEl = document.getElementById('sidebarProgressText');
  if (!nameEl) return;

  const p = state.activeProject;
  if (!p) {
    nameEl.textContent = '尚未選擇專案';
    fillEl.style.width = '0%';
    textEl.textContent = '0%';
    return;
  }
  const done = p.completedCount || 0;
  const total = Math.max(1, p.totalCount || (p.glyphList ? p.glyphList.length : 1));
  const pct = Math.min(100, Math.round((done / total) * 100));
  nameEl.textContent = p.name;
  fillEl.style.width = `${pct}%`;
  textEl.textContent = `${pct}%`;
}

function renderNav() {
  const sidebarNav = document.getElementById('sidebarNav');
  sidebarNav.innerHTML = NAV_ITEMS.map((item) => {
    if (item.divider) return `<div class="nav-divider"></div>`;
    const active = state.route === item.id || (item.id === 'projects' && (state.route === 'project-new' || state.route === 'project-edit'));
    return `<button type="button" class="nav-item ${active ? 'active' : ''}" data-route="${item.id}">${item.icon}<span>${item.label}</span></button>`;
  }).join('');

  sidebarNav.querySelectorAll('[data-route]').forEach((btn) => {
    btn.addEventListener('click', () => navigate(btn.dataset.route));
  });

  const bottomNav = document.getElementById('bottomNav');
  bottomNav.innerHTML = BOTTOM_NAV_ITEMS.map((item) => {
    const active = state.route === item.id;
    return `<button type="button" class="${active ? 'active' : ''}" data-route="${item.id}">${item.icon}<span>${item.label}</span></button>`;
  }).join('');

  bottomNav.querySelectorAll('[data-route]').forEach((btn) => {
    btn.addEventListener('click', () => navigate(btn.dataset.route));
  });
}

/* ==================== ROUTER ==================== */
async function navigate(route, opts = {}) {
  // Always flush pending autosave before leaving workspace
  if (state.route === 'workspace' && autoSave && autoSave.isDirty) {
    await autoSave.flush('route_change');
  }
  if (state.route === 'workspace' && canvasEngine && route !== 'workspace') {
    canvasEngine.detach();
    canvasEngine = null;
    if (state.isFullscreen) {
      state.isFullscreen = false;
      document.getElementById('appShell').classList.remove('ws-fullscreen');
    }
  }

  state.route = route;
  if (opts.projectId) {
    const p = state.projects.find((x) => x.id === opts.projectId);
    if (p) state.activeProject = p;
  }
  if (opts.glyphName) state.activeGlyphName = opts.glyphName;
  if (opts.editingProjectId !== undefined) state.editingProjectId = opts.editingProjectId;

  saveLastState({
    route,
    projectId: state.activeProject ? state.activeProject.id : null,
    glyphName: state.activeGlyphName,
  });

  if (location.hash !== `#${route}`) {
    history.replaceState(null, '', `#${route}`);
  }

  const titleMap = {
    home: 'WriteMyFont Studio',
    projects: '專案管理',
    'project-new': '新增專案',
    'project-edit': '編輯專案',
    workspace: '手寫工作區',
    glyphs: '字元管理',
    preview: '字型預覽',
    export: '字型輸出',
    backup: '備份還原',
    settings: '設定',
    install: 'PWA 安裝',
  };
  document.getElementById('topbarTitle').textContent = titleMap[route] || 'WriteMyFont Studio';

  renderNav();
  updateSidebarMeta();

  const root = document.getElementById('viewRoot');
  root.classList.toggle('workspace-mode', route === 'workspace');

  switch (route) {
    case 'home': await renderHome(root); break;
    case 'projects': await renderProjectsPage(root); break;
    case 'project-new': await renderProjectForm(root, null); break;
    case 'project-edit': {
      const target = state.projects.find((p) => p.id === state.editingProjectId) || state.activeProject;
      await renderProjectForm(root, target || null);
      break;
    }
    case 'workspace': await renderWorkspace(root); break;
    case 'glyphs': await renderGlyphsPage(root); break;
    case 'preview': await renderPreviewPage(root); break;
    case 'export': await renderExportPage(root); break;
    case 'backup': await renderBackupPage(root); break;
    case 'settings': await renderSettingsPage(root); break;
    case 'install': await renderInstallPage(root); break;
    default: await renderHome(root); break;
  }
}

/* ==================== 1. HOME PAGE ==================== */
async function renderHome(root) {
  let list = [...state.projects];
  const q = state.homeSearch.trim().toLowerCase();
  if (q) {
    list = list.filter((p) =>
      `${p.name} ${p.fontNameEng || ''} ${p.fontNameCJK || ''} ${p.author || ''}`.toLowerCase().includes(q)
    );
  }
  if (state.homeSort === 'name') {
    list.sort((a, b) => (a.name || '').localeCompare(b.name || '', 'zh-TW'));
  } else if (state.homeSort === 'progress') {
    list.sort((a, b) => {
      const pa = (a.completedCount || 0) / Math.max(1, a.totalCount || 1);
      const pb = (b.completedCount || 0) / Math.max(1, b.totalCount || 1);
      return pb - pa;
    });
  } else {
    list.sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
  }

  // Load up to 4 thumbnails per project for crisp preview covers
  const coverMap = new Map();
  for (const p of list) {
    const thumbs = await getProjectThumbnails(p.id);
    coverMap.set(p.id, thumbs.slice(0, 4));
  }

  const cardsHtml = list.map((p) => {
    const done = p.completedCount || 0;
    const total = Math.max(1, p.totalCount || (p.glyphList ? p.glyphList.length : 1));
    const pct = Math.min(100, Math.round((done / total) * 100));
    const thumbs = coverMap.get(p.id) || [];
    const coverHtml = thumbs.length
      ? thumbs.map((t) => `<img src="${t.dataUrl}" alt="" style="width:52px;height:52px;object-fit:contain;background:#fff;border-radius:6px;padding:2px">`).join('')
      : `<span class="cover-placeholder">${esc((p.fontNameCJK || p.name || '字').slice(0, 2))} Aa</span>`;

    return `
      <div class="project-card">
        <div class="project-cover" data-open-proj="${esc(p.id)}" title="開啟手寫工作區">
          ${coverHtml}
        </div>
        <div class="project-meta">
          <h3>${esc(p.name)}</h3>
          <div class="sub">${esc(p.fontNameEng || '')}${p.author ? ` · ${esc(p.author)}` : ''} · v${esc(p.version || '1.0')}</div>
        </div>
        <div>
          <div class="project-stats">
            <span>完成 ${done} / ${total} 字</span>
            <strong>${pct}%</strong>
          </div>
          <div class="progress-track"><div class="progress-fill" style="width:${pct}%"></div></div>
          <div class="small muted" style="margin-top:6px">最近編輯：${fmtDate(p.updatedAt)}</div>
        </div>
        <div class="project-actions">
          <button class="btn btn-primary btn-sm" data-open-proj="${esc(p.id)}">繼續書寫</button>
          <button class="btn btn-sm" data-glyphs-proj="${esc(p.id)}">字元</button>
          <button class="btn btn-sm" data-edit-proj="${esc(p.id)}">編輯</button>
          <button class="btn btn-sm" data-dup-proj="${esc(p.id)}">複製</button>
          <button class="btn btn-danger btn-sm" data-del-proj="${esc(p.id)}">刪除</button>
        </div>
      </div>
    `;
  }).join('');

  root.innerHTML = `
    <div class="page-header">
      <div>
        <h1>WriteMyFont Studio</h1>
        <p>Create Your Own Handwriting Font — 離線儲存、Apple Pencil 友善、即時輸出 OTF</p>
      </div>
      <div class="header-actions">
        <button class="btn" id="homeImportBtn" type="button">${ICONS.backup}<span>匯入備份</span></button>
        <button class="btn btn-primary" id="homeNewProjBtn" type="button">${ICONS.plus}<span>建立新專案</span></button>
      </div>
    </div>

    <div class="toolbar">
      <input class="input search-box" id="homeSearchInput" type="search" placeholder="搜尋專案名稱、字型名稱或作者…" value="${esc(state.homeSearch)}">
      <select class="select" id="homeSortSelect" style="width:auto;min-width:150px">
        <option value="updatedAt" ${state.homeSort === 'updatedAt' ? 'selected' : ''}>最近編輯</option>
        <option value="name" ${state.homeSort === 'name' ? 'selected' : ''}>專案名稱</option>
        <option value="progress" ${state.homeSort === 'progress' ? 'selected' : ''}>完成進度</option>
      </select>
    </div>

    ${list.length ? `<div class="project-grid">${cardsHtml}</div>` : `
      <div class="empty-state">
        <div style="font-family:var(--font-glyph);font-size:48px;color:var(--text-muted)">字</div>
        <h3>${q ? '找不到符合條件的專案' : '還沒有任何字型專案'}</h3>
        <p>${q ? '試試其他關鍵字，或清除搜尋條件。' : '建立你的第一個手寫字型專案，開始用滑鼠、觸控或 Apple Pencil 書寫。'}</p>
        <button class="btn btn-primary" id="emptyNewBtn" type="button">${ICONS.plus}<span>建立第一個專案</span></button>
      </div>
    `}
  `;

  document.getElementById('homeNewProjBtn')?.addEventListener('click', () => navigate('project-new'));
  document.getElementById('emptyNewBtn')?.addEventListener('click', () => navigate('project-new'));
  document.getElementById('homeImportBtn')?.addEventListener('click', () => navigate('backup'));

  document.getElementById('homeSearchInput')?.addEventListener('input', (e) => {
    state.homeSearch = e.target.value;
    renderHome(root);
  });
  document.getElementById('homeSortSelect')?.addEventListener('change', (e) => {
    state.homeSort = e.target.value;
    renderHome(root);
  });

  bindProjectCardActions(root, () => renderHome(root));
}

function bindProjectCardActions(container, onReload) {
  container.querySelectorAll('[data-open-proj]').forEach((el) => {
    el.addEventListener('click', () => {
      const id = el.dataset.openProj;
      const proj = state.projects.find((p) => p.id === id);
      if (proj) {
        state.activeProject = proj;
        state.activeGlyphName = (proj.glyphList && proj.glyphList[0]) || null;
        navigate('workspace', { projectId: id });
      }
    });
  });

  container.querySelectorAll('[data-glyphs-proj]').forEach((el) => {
    el.addEventListener('click', () => {
      state.glyphPage = 0;
      navigate('glyphs', { projectId: el.dataset.glyphsProj });
    });
  });

  container.querySelectorAll('[data-edit-proj]').forEach((el) => {
    el.addEventListener('click', () => navigate('project-edit', { editingProjectId: el.dataset.editProj }));
  });

  container.querySelectorAll('[data-dup-proj]').forEach((el) => {
    el.addEventListener('click', async () => {
      const src = state.projects.find((p) => p.id === el.dataset.dupProj);
      if (!src) return;
      const newMeta = {
        ...src,
        id: `proj_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        name: `${src.name} (副本)`,
        createdAt: Date.now(),
        updatedAt: Date.now(),
      };
      try {
        await duplicateProjectData(src.id, newMeta);
        await refreshProjects();
        toast('已複製專案', 'success');
        onReload();
      } catch (err) {
        toast('複製失敗：' + err.message, 'error');
      }
    });
  });

  container.querySelectorAll('[data-del-proj]').forEach((el) => {
    el.addEventListener('click', async () => {
      const src = state.projects.find((p) => p.id === el.dataset.delProj);
      if (!src) return;
      if (!confirm(`確定要刪除專案「${src.name}」嗎？此專案底下的所有筆跡與字元資料都會移除且無法復原。`)) return;
      try {
        await deleteProjectCascade(src.id);
        deleteProjectIndex(src.id);
        if (state.activeProject && state.activeProject.id === src.id) {
          state.activeProject = null;
          state.activeGlyphName = null;
        }
        await refreshProjects();
        toast('已刪除專案', 'success');
        onReload();
      } catch (err) {
        toast('刪除失敗：' + err.message, 'error');
      }
    });
  });
}

/* ==================== 2. PROJECTS MANAGEMENT PAGE ==================== */
async function renderProjectsPage(root) {
  const rows = state.projects.map((p) => {
    const done = p.completedCount || 0;
    const total = Math.max(1, p.totalCount || (p.glyphList ? p.glyphList.length : 1));
    const pct = Math.min(100, Math.round((done / total) * 100));
    return `
      <tr>
        <td><strong>${esc(p.name)}</strong><div class="small muted">${esc(p.fontNameEng || '')}</div></td>
        <td>${esc(p.author || '—')}</td>
        <td>v${esc(p.version || '1.0')}</td>
        <td>${done} / ${total} (${pct}%)</td>
        <td>${fmtDate(p.updatedAt)}</td>
        <td>
          <div class="row" style="gap:6px">
            <button class="btn btn-primary btn-sm" data-open-proj="${esc(p.id)}">書寫</button>
            <button class="btn btn-sm" data-edit-proj="${esc(p.id)}">編輯</button>
            <button class="btn btn-sm" data-dup-proj="${esc(p.id)}">複製</button>
            <button class="btn btn-sm" data-exp-proj="${esc(p.id)}">匯出</button>
            <button class="btn btn-danger btn-sm" data-del-proj="${esc(p.id)}">刪除</button>
          </div>
        </td>
      </tr>
    `;
  }).join('');

  root.innerHTML = `
    <div class="page-header">
      <div>
        <h1>專案管理</h1>
        <p>共 ${state.projects.length} 個專案，所有專案資料皆於 IndexedDB 彼此隔離儲存。</p>
      </div>
      <div class="header-actions">
        <button class="btn btn-primary" id="projNewBtn" type="button">${ICONS.plus}<span>新增專案</span></button>
      </div>
    </div>

    <div class="card table-wrap">
      ${state.projects.length ? `
        <table class="data-table">
          <thead>
            <tr>
              <th>專案 / 字型名稱</th>
              <th>作者</th>
              <th>版本</th>
              <th>完成進度</th>
              <th>最後修改</th>
              <th>操作</th>
            </tr>
          </thead>
          <tbody>${rows}</tbody>
        </table>
      ` : `<p class="muted" style="text-align:center;padding:24px 0">尚無專案，請點擊右上角「新增專案」。</p>`}
    </div>
  `;

  document.getElementById('projNewBtn')?.addEventListener('click', () => navigate('project-new'));
  bindProjectCardActions(root, () => renderProjectsPage(root));
  root.querySelectorAll('[data-exp-proj]').forEach((el) => {
    el.addEventListener('click', async () => {
      try {
        const res = await exportProjectJSON(el.dataset.expProj);
        toast(`已匯出 ${res.fileName}（含 ${res.glyphCount} 個字元）`, 'success');
      } catch (err) {
        toast('匯出失敗：' + err.message, 'error');
      }
    });
  });
}

/* ==================== 3. CREATE / EDIT PROJECT FORM ==================== */
async function renderProjectForm(root, existing) {
  const isEdit = Boolean(existing);
  const selectedCharsets = new Set(isEdit ? (existing.charsets || []) : (state.settings.defaultCharset || ['english', 'digits', 'punctuation']));

  const charsetHtml = CHARSET_PRESETS.map((cs) => `
    <label class="charset-option ${selectedCharsets.has(cs.id) ? 'selected' : ''}">
      <input type="checkbox" name="charset" value="${cs.id}" ${selectedCharsets.has(cs.id) ? 'checked' : ''}>
      <div>
        <strong>${esc(cs.label)} <span class="badge" style="margin-left:4px">${cs.badge}</span></strong>
        <span>${esc(cs.desc)}</span>
      </div>
    </label>
  `).join('');

  root.innerHTML = `
    <div class="page-header">
      <div>
        <h1>${isEdit ? '編輯專案' : '建立新專案'}</h1>
        <p>設定字型資訊與目標字元集，系統會自動依批次分頁管理，避免一次載入造成效能負擔。</p>
      </div>
      <div class="header-actions">
        <button class="btn" id="cancelProjForm" type="button">返回</button>
      </div>
    </div>

    <form class="card" id="projForm">
      <div class="form-grid">
        <div class="field">
          <label for="pfName">專案名稱 *</label>
          <input class="input" id="pfName" required maxlength="40" value="${esc(isEdit ? existing.name : '')}" placeholder="例：我的日常手寫體">
        </div>
        <div class="field">
          <label for="pfEng">字型英文名稱 *</label>
          <input class="input" id="pfEng" required maxlength="30" value="${esc(isEdit ? existing.fontNameEng : 'MyHandwritingFont')}" placeholder="例：MyHandwritingFont">
          <span class="hint">建議僅使用英數字，會用於 OTF 檔名與 PostScript 名稱。</span>
        </div>
        <div class="field">
          <label for="pfCJK">字型中文名稱</label>
          <input class="input" id="pfCJK" maxlength="20" value="${esc(isEdit ? existing.fontNameCJK : '我的手寫字型')}" placeholder="例：我的手寫字型">
        </div>
        <div class="field">
          <label for="pfAuthor">作者</label>
          <input class="input" id="pfAuthor" maxlength="40" value="${esc(isEdit ? (existing.author || '') : '')}" placeholder="例：你的名字">
        </div>
        <div class="field">
          <label for="pfVersion">版本</label>
          <input class="input" id="pfVersion" maxlength="16" value="${esc(isEdit ? (existing.version || '1.0') : '1.0')}" placeholder="1.0">
        </div>
        <div class="field">
          <label for="pfLang">語系</label>
          <select class="select" id="pfLang">
            <option value="zh-TW" ${(!isEdit || existing.lang === 'zh-TW') ? 'selected' : ''}>繁體中文 (zh-TW)</option>
            <option value="zh-CN" ${(isEdit && existing.lang === 'zh-CN') ? 'selected' : ''}>簡體中文 (zh-CN)</option>
            <option value="ja" ${(isEdit && existing.lang === 'ja') ? 'selected' : ''}>日文 (ja)</option>
            <option value="en" ${(isEdit && existing.lang === 'en') ? 'selected' : ''}>English (en)</option>
          </select>
        </div>
      </div>

      <div class="field mt-16">
        <label>選擇字元集</label>
        <div class="charset-grid" id="charsetGrid">${charsetHtml}</div>
      </div>

      <div class="field mt-16">
        <label for="pfCustom">自訂字元（選填）</label>
        <textarea class="textarea" id="pfCustom" placeholder="直接貼上想額外加入的字元，例如：你好世界★♪♡">${esc(isEdit ? (existing.customText || '') : '')}</textarea>
        <span class="hint">系統會自動去重複並建立對應的 Unicode 映射。</span>
      </div>

      <div class="row mt-20" style="justify-content:space-between">
        <span class="small muted" id="pfGlyphCountPreview">預計字元數：計算中…</span>
        <div class="row">
          <button class="btn" id="cancelProjForm2" type="button">取消</button>
          <button class="btn btn-primary" type="submit">${isEdit ? '儲存變更' : '建立並開始書寫'}</button>
        </div>
      </div>
    </form>
  `;

  const updatePreviewCount = () => {
    const checked = Array.from(root.querySelectorAll('input[name="charset"]:checked')).map((i) => i.value);
    const custom = document.getElementById('pfCustom').value;
    const list = buildProjectGlyphList(checked, custom);
    document.getElementById('pfGlyphCountPreview').textContent = `預計字元數：${list.length} 字`;
  };

  root.querySelectorAll('.charset-option input').forEach((inp) => {
    inp.addEventListener('change', () => {
      inp.closest('.charset-option').classList.toggle('selected', inp.checked);
      updatePreviewCount();
    });
  });
  document.getElementById('pfCustom').addEventListener('input', updatePreviewCount);
  updatePreviewCount();

  const cancel = () => navigate(isEdit ? 'projects' : 'home');
  document.getElementById('cancelProjForm').addEventListener('click', cancel);
  document.getElementById('cancelProjForm2').addEventListener('click', cancel);

  document.getElementById('projForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const checked = Array.from(root.querySelectorAll('input[name="charset"]:checked')).map((i) => i.value);
    const customText = document.getElementById('pfCustom').value;
    const glyphList = buildProjectGlyphList(checked, customText);

    if (!glyphList.length) {
      toast('請至少選擇一個字元集或輸入自訂字元', 'error');
      return;
    }

    const meta = {
      id: isEdit ? existing.id : `proj_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      name: document.getElementById('pfName').value.trim(),
      fontNameEng: document.getElementById('pfEng').value.trim() || 'MyHandwritingFont',
      fontNameCJK: document.getElementById('pfCJK').value.trim() || '我的手寫字型',
      author: document.getElementById('pfAuthor').value.trim(),
      version: document.getElementById('pfVersion').value.trim() || '1.0',
      lang: document.getElementById('pfLang').value,
      charsets: checked,
      customText,
      glyphList,
      completedCount: isEdit ? (existing.completedCount || 0) : 0,
      totalCount: glyphList.length,
      scaleRate: isEdit ? (existing.scaleRate || 100) : state.settings.scaleRate,
      noFixedWidth: isEdit ? Boolean(existing.noFixedWidth) : false,
      createdAt: isEdit ? existing.createdAt : Date.now(),
      updatedAt: Date.now(),
    };

    try {
      await putProject(meta);
      await refreshProjects();
      state.activeProject = meta;
      if (!isEdit || !glyphList.includes(state.activeGlyphName)) {
        state.activeGlyphName = glyphList[0];
      }
      toast(isEdit ? '專案已更新' : '專案建立完成', 'success');
      navigate('workspace', { projectId: meta.id, glyphName: state.activeGlyphName });
    } catch (err) {
      toast('儲存專案失敗：' + err.message, 'error');
    }
  });
}

/* ==================== 4. HANDWRITING WORKSPACE ==================== */
async function ensureActiveProjectForFeature(root, featureName) {
  if (state.activeProject) return true;
  root.innerHTML = `
    <div class="empty-state">
      <h3>請先建立或選擇專案</h3>
      <p>使用「${esc(featureName)}」之前，需要一個字型專案。</p>
      <button class="btn btn-primary" id="noProjCreateBtn" type="button">${ICONS.plus}<span>建立新專案</span></button>
    </div>
  `;
  document.getElementById('noProjCreateBtn').addEventListener('click', () => navigate('project-new'));
  return false;
}

async function renderWorkspace(root) {
  if (!(await ensureActiveProjectForFeature(root, '手寫工作區'))) return;

  const proj = state.activeProject;
  const list = proj.glyphList || [];
  if (!list.length) {
    root.innerHTML = `<div class="empty-state"><h3>此專案尚無字元</h3><p>請先編輯專案並加入字元集。</p><button class="btn btn-primary" id="goEditEmpty">編輯專案</button></div>`;
    document.getElementById('goEditEmpty').addEventListener('click', () => navigate('project-edit', { editingProjectId: proj.id }));
    return;
  }

  let currentIdx = list.indexOf(state.activeGlyphName);
  if (currentIdx < 0) {
    currentIdx = 0;
    state.activeGlyphName = list[0];
  }
  const gname = list[currentIdx];
  const meta = getGlyphMeta(gname);
  const doneCount = proj.completedCount || 0;
  const pct = Math.min(100, Math.round((doneCount / Math.max(1, list.length)) * 100));

  const s = state.settings;

  root.innerHTML = `
    <div class="workspace-header">
      <div class="ws-title-group">
        <button class="btn btn-sm" id="wsBackHomeBtn" type="button">${ICONS.prev}<span>首頁</span></button>
        <div class="ws-char-hero">
          <span class="big-char" id="wsCharBig">${esc(meta.c)}</span>
          <span class="meta" id="wsCharMeta">${formatUnicode(gname)} · ${currentIdx + 1} / ${list.length}</span>
        </div>
        <span class="badge" id="wsGlyphStatusBadge">未開始</span>
      </div>
      <div class="row" style="gap:8px">
        <span class="badge badge-success" id="wsSaveBadge">已保存</span>
        <button class="btn btn-sm" id="wsPickerBtn" type="button">${ICONS.grid}<span>字元選擇</span></button>
        <button class="btn btn-icon btn-sm" id="wsFullscreenBtn" type="button" title="全螢幕工作區">${ICONS.expand}</button>
      </div>
    </div>

    <div class="progress-track mb-12" style="height:6px">
      <div class="progress-fill" id="wsProgressFill" style="width:${pct}%"></div>
    </div>

    <div class="workspace-grid">
      <div class="canvas-stage">
        <div class="canvas-viewport">
          <div class="canvas-box" id="wsCanvasBox" style="transform:scale(${state.canvasZoom})">
            <canvas id="wsGridCanvas"></canvas>
            <canvas id="wsDrawCanvas"></canvas>
          </div>
        </div>

        <div class="canvas-action-bar">
          <button class="btn btn-sm" id="wsPrevBtn" type="button">${ICONS.prev}<span>上一個</span></button>
          <button class="btn btn-sm" id="wsUndoBtn" type="button" disabled>${ICONS.undo}<span>撤銷</span></button>
          <button class="btn btn-sm" id="wsRedoBtn" type="button" disabled>${ICONS.redo}<span>重做</span></button>
          <button class="btn btn-danger btn-sm" id="wsClearBtn" type="button">${ICONS.trash}<span>清除</span></button>
          <button class="btn btn-sm" id="wsSaveBtn" type="button">儲存</button>
          <button class="btn btn-brand btn-sm" id="wsDoneBtn" type="button">${ICONS.check}<span>完成此字</span></button>
          <button class="btn btn-sm" id="wsNextBtn" type="button"><span>下一個</span>${ICONS.next}</button>
        </div>
      </div>

      <aside class="ws-inspector">
        <div>
          <span class="ws-section-label">工具與筆刷</span>
          <div class="row mb-12" style="gap:6px">
            <button class="btn btn-sm btn-primary" id="wsPenModeBtn" type="button" style="flex:1">畫筆</button>
            <button class="btn btn-sm" id="wsEraseModeBtn" type="button" style="flex:1">橡皮擦</button>
          </div>
          <div class="brush-grid" id="wsBrushGrid"></div>
        </div>

        <div>
          <span class="ws-section-label">筆畫粗細：<span id="wsWidthLabel">${s.lineWidth}</span> px</span>
          <input type="range" id="wsWidthSlider" min="2" max="36" value="${s.lineWidth}" style="width:100%">
          <div class="color-swatches mt-12" id="wsColorSwatches">
            ${['#18181b', '#1d4ed8', '#dc2626', '#15803d', '#6d28d9'].map((c) => `
              <button type="button" class="swatch ${s.brushColor === c ? 'active' : ''}" data-color="${c}" style="background:${c}" aria-label="筆色 ${c}"></button>
            `).join('')}
            <input type="color" id="wsCustomColor" value="${s.brushColor}" title="自訂顏色" style="width:28px;height:28px;border:none;background:none;cursor:pointer;padding:0">
          </div>
        </div>

        <div>
          <span class="ws-section-label">微調位置 / 畫布縮放 (<span id="wsZoomLabel">${Math.round(state.canvasZoom * 100)}%</span>)</span>
          <div class="nudge-pad mb-12">
            <button class="btn btn-sm" id="wsNudgeLeft" type="button">←</button>
            <button class="btn btn-sm" id="wsNudgeUp" type="button">↑</button>
            <button class="btn btn-sm" id="wsNudgeDown" type="button">↓</button>
            <button class="btn btn-sm" id="wsNudgeRight" type="button">→</button>
          </div>
          <input type="range" id="wsZoomSlider" min="70" max="150" value="${Math.round(state.canvasZoom * 100)}" style="width:100%">
        </div>

        <div>
          <span class="ws-section-label">輔助顯示</span>
          <div class="field" style="margin-bottom:8px">
            <select class="select" id="wsGridSelect" style="padding:7px 10px;font-size:13px">
              <option value="3x3grid" ${s.gridType === '3x3grid' ? 'selected' : ''}>九宮格</option>
              <option value="3x3grid-new" ${s.gridType === '3x3grid-new' ? 'selected' : ''}>新九宮格</option>
              <option value="2x2grid" ${s.gridType === '2x2grid' ? 'selected' : ''}>田字格</option>
              <option value="stargrid" ${s.gridType === 'stargrid' ? 'selected' : ''}>米字格</option>
              <option value="boxgrid" ${s.gridType === 'boxgrid' ? 'selected' : ''}>回字格</option>
              <option value="nogrid" ${s.gridType === 'nogrid' ? 'selected' : ''}>無格線</option>
            </select>
          </div>
          <label class="toggle-row"><span>描紅參考字</span><input type="checkbox" id="wsTraceToggle" ${s.showTraceGuide ? 'checked' : ''}></label>
          <label class="toggle-row"><span>字元中心線</span><input type="checkbox" id="wsCenterToggle" ${s.showCenterLine ? 'checked' : ''}></label>
          <label class="toggle-row"><span>紅色基準線</span><input type="checkbox" id="wsBaseToggle" ${s.showBaseline ? 'checked' : ''}></label>
          <label class="toggle-row"><span>書寫範圍框</span><input type="checkbox" id="wsBoxToggle" ${s.showSafeBox ? 'checked' : ''}></label>
          <label class="toggle-row"><span>筆壓模擬 / Apple Pencil</span><input type="checkbox" id="wsPressureToggle" ${s.pressureMode ? 'checked' : ''}></label>
        </div>
      </aside>
    </div>
  `;

  // Initialize CanvasEngine
  canvasEngine = new CanvasEngine({
    gridCanvas: document.getElementById('wsGridCanvas'),
    drawingCanvas: document.getElementById('wsDrawCanvas'),
    onStrokeEnd: () => {
      autoSave.markDirty('stroke');
    },
    onHistoryChange: ({ canUndo, canRedo }) => {
      const ub = document.getElementById('wsUndoBtn');
      const rb = document.getElementById('wsRedoBtn');
      if (ub) ub.disabled = !canUndo;
      if (rb) rb.disabled = !canRedo;
    },
  });

  canvasEngine.setOptions({
    brushType: s.brushType,
    brushColor: s.brushColor,
    lineWidth: s.lineWidth,
    scaleRate: proj.scaleRate || s.scaleRate,
    gridType: s.gridType,
    canvasBackground: s.canvasBackground,
    showTraceGuide: s.showTraceGuide,
    traceOpacity: s.traceOpacity,
    showCenterLine: s.showCenterLine,
    showBaseline: s.showBaseline,
    showSafeBox: s.showSafeBox,
    pressureMode: s.pressureMode,
    pressureEffect: s.pressureEffect,
    penAngleMode: s.penAngleMode,
    traceChar: meta.c,
  });

  canvasEngine.attach();

  // Render brush buttons from original WriteMyFont brushes
  const brushGrid = document.getElementById('wsBrushGrid');
  brushGrid.innerHTML = canvasEngine.getBrushList().map((b) => `
    <button type="button" class="brush-chip ${s.brushType === b.id ? 'active' : ''}" data-brush="${b.id}">
      <img src="${b.dataUrl}" alt="${esc(b.name)}">
      <span>${esc(b.name)}</span>
    </button>
  `).join('');
  brushGrid.querySelectorAll('[data-brush]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const id = Number(btn.dataset.brush);
      state.settings = saveSettings({ brushType: id }).settings;
      canvasEngine.setOptions({ brushType: id, eraseMode: false });
      brushGrid.querySelectorAll('.brush-chip').forEach((c) => c.classList.toggle('active', c === btn));
      setPenEraseUI(false);
    });
  });

  const setPenEraseUI = (isErase) => {
    document.getElementById('wsPenModeBtn').classList.toggle('btn-primary', !isErase);
    document.getElementById('wsEraseModeBtn').classList.toggle('btn-primary', isErase);
  };

  // Load current glyph from IndexedDB
  await loadGlyphIntoWorkspace(proj.id, gname);

  // Switch glyph helper (flushes autosave first so zero data loss!)
  async function switchGlyph(newIdx) {
    const curList = state.activeProject.glyphList || [];
    if (!curList.length) return;
    if (newIdx < 0) newIdx = curList.length - 1;
    if (newIdx >= curList.length) newIdx = 0;

    if (autoSave.isDirty) {
      await autoSave.flush('switch_glyph');
    }

    state.activeGlyphName = curList[newIdx];
    saveLastState({ projectId: proj.id, glyphName: state.activeGlyphName });

    const nm = getGlyphMeta(state.activeGlyphName);
    document.getElementById('wsCharBig').textContent = nm.c;
    document.getElementById('wsCharMeta').textContent = `${formatUnicode(state.activeGlyphName)} · ${newIdx + 1} / ${curList.length}`;
    canvasEngine.setOptions({ traceChar: nm.c });
    await loadGlyphIntoWorkspace(proj.id, state.activeGlyphName);
  }

  // Controls binding
  document.getElementById('wsBackHomeBtn').addEventListener('click', () => navigate('home'));
  document.getElementById('wsPrevBtn').addEventListener('click', () => switchGlyph(list.indexOf(state.activeGlyphName) - 1));
  document.getElementById('wsNextBtn').addEventListener('click', () => switchGlyph(list.indexOf(state.activeGlyphName) + 1));
  document.getElementById('wsUndoBtn').addEventListener('click', () => canvasEngine.undo());
  document.getElementById('wsRedoBtn').addEventListener('click', () => canvasEngine.redo());

  document.getElementById('wsClearBtn').addEventListener('click', () => {
    canvasEngine.clear(true);
    autoSave.flush('clear');
  });

  document.getElementById('wsSaveBtn').addEventListener('click', async () => {
    autoSave.isDirty = true;
    await autoSave.flush('manual');
    toast('已儲存目前字元', 'success');
  });

  document.getElementById('wsDoneBtn').addEventListener('click', async () => {
    await persistCurrentGlyph(proj.id, state.activeGlyphName, 'done');
    await recalcProjectProgress(proj.id);
    const p = state.activeProject;
    const pct = Math.min(100, Math.round(((p.completedCount || 0) / Math.max(1, list.length)) * 100));
    document.getElementById('wsProgressFill').style.width = `${pct}%`;
    updateGlyphStatusBadge('done');
    toast('已標記為完成', 'success');
    await switchGlyph(list.indexOf(state.activeGlyphName) + 1);
  });

  document.getElementById('wsFullscreenBtn').addEventListener('click', () => {
    state.isFullscreen = !state.isFullscreen;
    document.getElementById('appShell').classList.toggle('ws-fullscreen', state.isFullscreen);
    setTimeout(() => canvasEngine?.resize(), 60);
  });

  document.getElementById('wsPickerBtn').addEventListener('click', async () => {
    await autoSave.flush('open_picker');
    const existingMap = await getProjectGlyphKeys(proj.id);
    const bodyHtml = `
      <div class="mb-12"><input class="input" id="pickerSearch" placeholder="搜尋字元或 Unicode…"></div>
      <div class="glyph-grid" id="pickerGrid"></div>
    `;
    openModal({
      title: `字元選擇器（${list.length} 字）`,
      bodyHtml,
      onOpen: (bd) => {
        const renderPicker = (kw = '') => {
          const k = kw.trim().toLowerCase();
          const filtered = list.filter((gn) => {
            if (!k) return true;
            const m = getGlyphMeta(gn);
            return m.c.includes(k) || gn.toLowerCase().includes(k) || formatUnicode(gn).toLowerCase().includes(k);
          }).slice(0, 120);
          bd.querySelector('#pickerGrid').innerHTML = filtered.map((gn) => {
            const m = getGlyphMeta(gn);
            const g = existingMap.get(gn);
            const cls = g?.status === 'done' ? 'status-done' : (g?.pngData ? 'status-editing' : '');
            return `<div class="glyph-tile ${cls}" data-pick-gn="${esc(gn)}" style="aspect-ratio:1/1"><div class="thumb">${g?.pngData ? `<img src="${g.pngData}" alt="">` : `<span class="char-fallback">${esc(m.c)}</span>`}</div><div class="g-meta"><span>${esc(m.c)}</span><span class="status-dot"></span></div></div>`;
          }).join('');
          bd.querySelectorAll('[data-pick-gn]').forEach((t) => {
            t.addEventListener('click', async () => {
              closeModal();
              await switchGlyph(list.indexOf(t.dataset.pickGn));
            });
          });
        };
        renderPicker('');
        bd.querySelector('#pickerSearch').addEventListener('input', (e) => renderPicker(e.target.value));
      },
    });
  });

  document.getElementById('wsPenModeBtn').addEventListener('click', () => {
    canvasEngine.setOptions({ eraseMode: false });
    setPenEraseUI(false);
  });
  document.getElementById('wsEraseModeBtn').addEventListener('click', () => {
    canvasEngine.setOptions({ eraseMode: true });
    setPenEraseUI(true);
  });

  document.getElementById('wsWidthSlider').addEventListener('input', (e) => {
    const val = Number(e.target.value);
    document.getElementById('wsWidthLabel').textContent = val;
    canvasEngine.setOptions({ lineWidth: val });
    state.settings = saveSettings({ lineWidth: val }).settings;
  });

  root.querySelectorAll('[data-color]').forEach((sw) => {
    sw.addEventListener('click', () => {
      const col = sw.dataset.color;
      state.settings = saveSettings({ brushColor: col }).settings;
      canvasEngine.setOptions({ brushColor: col, eraseMode: false });
      root.querySelectorAll('.swatch').forEach((x) => x.classList.toggle('active', x === sw));
      document.getElementById('wsCustomColor').value = col;
      setPenEraseUI(false);
    });
  });
  document.getElementById('wsCustomColor').addEventListener('input', (e) => {
    const col = e.target.value;
    state.settings = saveSettings({ brushColor: col }).settings;
    canvasEngine.setOptions({ brushColor: col, eraseMode: false });
    setPenEraseUI(false);
  });

  document.getElementById('wsNudgeLeft').addEventListener('click', () => canvasEngine.nudge(-10, 0));
  document.getElementById('wsNudgeRight').addEventListener('click', () => canvasEngine.nudge(10, 0));
  document.getElementById('wsNudgeUp').addEventListener('click', () => canvasEngine.nudge(0, -10));
  document.getElementById('wsNudgeDown').addEventListener('click', () => canvasEngine.nudge(0, 10));

  document.getElementById('wsZoomSlider').addEventListener('input', (e) => {
    state.canvasZoom = Number(e.target.value) / 100;
    document.getElementById('wsZoomLabel').textContent = `${e.target.value}%`;
    document.getElementById('wsCanvasBox').style.transform = `scale(${state.canvasZoom})`;
  });

  document.getElementById('wsGridSelect').addEventListener('change', (e) => {
    state.settings = saveSettings({ gridType: e.target.value }).settings;
    canvasEngine.setOptions({ gridType: e.target.value });
  });
  document.getElementById('wsTraceToggle').addEventListener('change', (e) => {
    state.settings = saveSettings({ showTraceGuide: e.target.checked }).settings;
    canvasEngine.setOptions({ showTraceGuide: e.target.checked });
  });
  document.getElementById('wsCenterToggle').addEventListener('change', (e) => {
    state.settings = saveSettings({ showCenterLine: e.target.checked }).settings;
    canvasEngine.setOptions({ showCenterLine: e.target.checked });
  });
  document.getElementById('wsBaseToggle').addEventListener('change', (e) => {
    state.settings = saveSettings({ showBaseline: e.target.checked }).settings;
    canvasEngine.setOptions({ showBaseline: e.target.checked });
  });
  document.getElementById('wsBoxToggle').addEventListener('change', (e) => {
    state.settings = saveSettings({ showSafeBox: e.target.checked }).settings;
    canvasEngine.setOptions({ showSafeBox: e.target.checked });
  });
  document.getElementById('wsPressureToggle').addEventListener('change', (e) => {
    state.settings = saveSettings({ pressureMode: e.target.checked }).settings;
    canvasEngine.setOptions({ pressureMode: e.target.checked });
  });
}

function updateGlyphStatusBadge(status) {
  const el = document.getElementById('wsGlyphStatusBadge');
  if (!el) return;
  if (status === 'done') {
    el.className = 'badge badge-success';
    el.textContent = '已完成';
  } else if (status === 'editing') {
    el.className = 'badge badge-warning';
    el.textContent = '編輯中';
  } else {
    el.className = 'badge';
    el.textContent = '未開始';
  }
}

async function loadGlyphIntoWorkspace(projectId, glyphName) {
  const [glyph, strokeRec] = await Promise.all([
    getGlyph(projectId, glyphName),
    getStrokes(projectId, glyphName),
  ]);
  await canvasEngine.loadDataUrl(glyph?.pngData || null, strokeRec?.strokes || []);
  updateGlyphStatusBadge(glyph?.status || (glyph?.pngData ? 'editing' : 'todo'));
  autoSave.isDirty = false;
  autoSave.setStatus('saved', '已保存');
}

async function persistCurrentGlyph(projectId, glyphName, forceStatus = null) {
  if (!canvasEngine || !projectId || !glyphName) return;
  const isEmpty = canvasEngine.isEmpty();

  if (isEmpty) {
    await deleteGlyph(projectId, glyphName);
    await recalcProjectProgress(projectId);
    updateGlyphStatusBadge('todo');
    return;
  }

  const pngData = canvasEngine.exportPNG();
  const potracePng = canvasEngine.exportForPotrace();
  const svgPath = await vectorizeWithPotrace(potracePng);
  const thumbData = canvasEngine.exportThumbnail(120);
  const existing = await getGlyph(projectId, glyphName);
  const status = forceStatus || (existing?.status === 'done' ? 'done' : 'editing');

  await Promise.all([
    putGlyph(projectId, glyphName, {
      pngData,
      svgPath,
      status,
    }),
    putStrokes(projectId, glyphName, canvasEngine.getStrokes()),
    putThumbnail(projectId, glyphName, thumbData),
  ]);

  updateGlyphStatusBadge(status);
  await recalcProjectProgress(projectId);
  const fill = document.getElementById('wsProgressFill');
  if (fill && state.activeProject) {
    const pct = Math.min(100, Math.round(((state.activeProject.completedCount || 0) / Math.max(1, (state.activeProject.glyphList || []).length)) * 100));
    fill.style.width = `${pct}%`;
  }
}

/* ==================== 5. GLYPH MANAGEMENT PAGE ==================== */
async function renderGlyphsPage(root) {
  if (!(await ensureActiveProjectForFeature(root, '字元管理'))) return;
  const proj = state.activeProject;
  const list = proj.glyphList || [];
  const glyphMapDB = await getProjectGlyphKeys(proj.id);

  let doneCount = 0;
  let editingCount = 0;
  let todoCount = 0;

  const enriched = list.map((gn) => {
    const rec = glyphMapDB.get(gn);
    const status = rec?.status === 'done' ? 'done' : (rec?.pngData || rec?.svgPath ? 'editing' : 'todo');
    if (status === 'done') doneCount++;
    else if (status === 'editing') editingCount++;
    else todoCount++;
    return { gn, rec, status, meta: getGlyphMeta(gn) };
  });

  const kw = state.glyphSearch.trim().toLowerCase();
  const filtered = enriched.filter((item) => {
    if (state.glyphFilter !== 'all' && item.status !== state.glyphFilter) return false;
    if (!kw) return true;
    return item.meta.c.includes(kw) || item.gn.toLowerCase().includes(kw) || formatUnicode(item.gn).toLowerCase().includes(kw);
  });

  const totalPages = Math.max(1, Math.ceil(filtered.length / state.glyphPageSize));
  if (state.glyphPage >= totalPages) state.glyphPage = totalPages - 1;
  const pageItems = filtered.slice(state.glyphPage * state.glyphPageSize, (state.glyphPage + 1) * state.glyphPageSize);

  const pct = Math.min(100, Math.round((doneCount / Math.max(1, list.length)) * 100));

  root.innerHTML = `
    <div class="page-header">
      <div>
        <h1>字元管理 — ${esc(proj.name)}</h1>
        <p>完成 ${doneCount} / ${list.length} 字（${pct}%）· 編輯中 ${editingCount} · 尚未開始 ${todoCount}</p>
      </div>
      <div class="header-actions">
        <button class="btn btn-sm" id="addCustomGlyphBtn" type="button">${ICONS.plus}<span>新增字元</span></button>
        <button class="btn btn-primary btn-sm" id="goWorkspaceBtn" type="button">${ICONS.pen}<span>返回工作區</span></button>
      </div>
    </div>

    <div class="toolbar">
      <input class="input search-box" id="glyphSearchInput" type="search" placeholder="搜尋字元或 Unicode (如 U+4E00)…" value="${esc(state.glyphSearch)}">
      <select class="select" id="glyphFilterSelect" style="width:auto;min-width:130px">
        <option value="all" ${state.glyphFilter === 'all' ? 'selected' : ''}>全部 (${list.length})</option>
        <option value="todo" ${state.glyphFilter === 'todo' ? 'selected' : ''}>未開始 (${todoCount})</option>
        <option value="editing" ${state.glyphFilter === 'editing' ? 'selected' : ''}>編輯中 (${editingCount})</option>
        <option value="done" ${state.glyphFilter === 'done' ? 'selected' : ''}>已完成 (${doneCount})</option>
      </select>
    </div>

    ${state.selectedGlyphs.size ? `
      <div class="card mb-12 row" style="padding:10px 14px;justify-content:space-between">
        <span class="small">已選取 <strong>${state.selectedGlyphs.size}</strong> 個字元</span>
        <div class="row" style="gap:6px">
          <button class="btn btn-sm" id="batchReeditBtn" type="button">批次標記編輯中</button>
          <button class="btn btn-danger btn-sm" id="batchDelBtn" type="button">批次清除筆跡</button>
          <button class="btn btn-sm" id="batchClearSelBtn" type="button">取消選取</button>
        </div>
      </div>
    ` : ''}

    <div class="glyph-grid">
      ${pageItems.map((it) => `
        <div class="glyph-tile status-${it.status} ${state.selectedGlyphs.has(it.gn) ? 'selected' : ''}" data-gn="${esc(it.gn)}">
          <input type="checkbox" class="tile-check" data-chk="${esc(it.gn)}" ${state.selectedGlyphs.has(it.gn) ? 'checked' : ''} aria-label="選取 ${esc(it.meta.c)}">
          <div class="thumb">
            ${it.rec?.pngData ? `<img src="${it.rec.pngData}" alt="${esc(it.meta.c)}">` : `<span class="char-fallback">${esc(it.meta.c)}</span>`}
          </div>
          <div class="g-meta">
            <span>${esc(it.meta.c)}</span>
            <span class="status-dot" title="${it.status === 'done' ? '已完成' : it.status === 'editing' ? '編輯中' : '未開始'}"></span>
          </div>
        </div>
      `).join('')}
    </div>

    ${totalPages > 1 ? `
      <div class="pagination">
        <button class="btn btn-sm" id="gPrevPage" ${state.glyphPage === 0 ? 'disabled' : ''}>上一頁</button>
        <span class="small muted">第 ${state.glyphPage + 1} / ${totalPages} 頁（每頁 ${state.glyphPageSize} 字）</span>
        <button class="btn btn-sm" id="gNextPage" ${state.glyphPage >= totalPages - 1 ? 'disabled' : ''}>下一頁</button>
      </div>
    ` : ''}
  `;

  document.getElementById('goWorkspaceBtn').addEventListener('click', () => navigate('workspace'));
  document.getElementById('glyphSearchInput').addEventListener('input', (e) => {
    state.glyphSearch = e.target.value;
    state.glyphPage = 0;
    renderGlyphsPage(root);
  });
  document.getElementById('glyphFilterSelect').addEventListener('change', (e) => {
    state.glyphFilter = e.target.value;
    state.glyphPage = 0;
    renderGlyphsPage(root);
  });
  document.getElementById('gPrevPage')?.addEventListener('click', () => { state.glyphPage--; renderGlyphsPage(root); });
  document.getElementById('gNextPage')?.addEventListener('click', () => { state.glyphPage++; renderGlyphsPage(root); });

  document.getElementById('addCustomGlyphBtn').addEventListener('click', async () => {
    const input = prompt('請輸入想新增的字元（可一次輸入多個字）：');
    if (!input) return;
    const newList = [...(proj.glyphList || [])];
    let added = 0;
    for (const ch of Array.from(input.trim())) {
      if (/\s/.test(ch)) continue;
      const gn = charToGlyphName(ch);
      if (gn && !newList.includes(gn)) {
        newList.push(gn);
        added++;
      }
    }
    if (!added) {
      toast('這些字元都已經存在專案中了');
      return;
    }
    await putProject({ ...proj, glyphList: newList, totalCount: newList.length });
    await refreshProjects();
    toast(`已新增 ${added} 個字元`, 'success');
    renderGlyphsPage(root);
  });

  root.querySelectorAll('.tile-check').forEach((chk) => {
    chk.addEventListener('click', (e) => e.stopPropagation());
    chk.addEventListener('change', () => {
      const gn = chk.dataset.chk;
      if (chk.checked) state.selectedGlyphs.add(gn);
      else state.selectedGlyphs.delete(gn);
      renderGlyphsPage(root);
    });
  });

  root.querySelectorAll('.glyph-tile').forEach((tile) => {
    tile.addEventListener('click', () => {
      navigate('workspace', { projectId: proj.id, glyphName: tile.dataset.gn });
    });
  });

  document.getElementById('batchClearSelBtn')?.addEventListener('click', () => {
    state.selectedGlyphs.clear();
    renderGlyphsPage(root);
  });

  document.getElementById('batchDelBtn')?.addEventListener('click', async () => {
    const arr = Array.from(state.selectedGlyphs);
    if (!confirm(`確定要清除選取的 ${arr.length} 個字元筆跡嗎？`)) return;
    await batchDeleteGlyphs(proj.id, arr);
    state.selectedGlyphs.clear();
    await recalcProjectProgress(proj.id);
    toast(`已清除 ${arr.length} 個字元筆跡`, 'success');
    renderGlyphsPage(root);
  });

  document.getElementById('batchReeditBtn')?.addEventListener('click', async () => {
    const arr = Array.from(state.selectedGlyphs);
    const updates = [];
    for (const gn of arr) {
      const rec = glyphMapDB.get(gn);
      if (rec) updates.push({ ...rec, status: 'editing' });
    }
    if (updates.length) await batchPutGlyphs(updates);
    state.selectedGlyphs.clear();
    await recalcProjectProgress(proj.id);
    toast(`已將 ${updates.length} 個字元標記為編輯中`, 'success');
    renderGlyphsPage(root);
  });
}

/* ==================== 6. REAL FONT PREVIEW PAGE ==================== */
async function renderPreviewPage(root) {
  if (!(await ensureActiveProjectForFeature(root, '字型預覽'))) return;
  const proj = state.activeProject;

  root.innerHTML = `
    <div class="page-header">
      <div>
        <h1>字型預覽</h1>
        <p>${esc(proj.name)} · ${esc(proj.fontNameEng)} · ${esc(proj.author || '未設定作者')} · v${esc(proj.version || '1.0')}</p>
      </div>
      <div class="header-actions">
        <button class="btn btn-primary" id="pvRebuildBtn" type="button">重新產生並載入字型</button>
      </div>
    </div>

    <div class="card mb-12">
      <div class="form-grid">
        <div class="field" style="grid-column:1 / -1">
          <label for="pvInput">即時測試文字（繁體中文、英文、數字、標點）</label>
          <textarea class="textarea" id="pvInput">${esc(state.previewText)}</textarea>
        </div>
        <div class="field">
          <label>字體大小：<span id="pvSizeVal">${state.previewSize}</span> px</label>
          <input type="range" id="pvSizeSlider" min="18" max="110" value="${state.previewSize}" style="width:100%">
        </div>
        <div class="field">
          <label>字距：<span id="pvTrackVal">${state.previewTracking}</span> px / 行距：<span id="pvLineVal">${state.previewLineHeight}</span></label>
          <div class="row" style="gap:10px">
            <input type="range" id="pvTrackSlider" min="-4" max="24" value="${state.previewTracking}" style="flex:1">
            <input type="range" id="pvLineSlider" min="1" max="2.6" step="0.1" value="${state.previewLineHeight}" style="flex:1">
          </div>
        </div>
      </div>
      <div class="row" id="pvStatusRow" style="margin-top:8px">
        <span class="badge" id="pvEngineBadge">${state.previewReady ? '已載入真實 OTF 字型' : '尚未產生預覽字型'}</span>
        <span class="small muted" id="pvMissingNote"></span>
      </div>
    </div>

    <div class="preview-stage" id="pvStage" style="font-size:${state.previewSize}px;letter-spacing:${state.previewTracking}px;line-height:${state.previewLineHeight};${state.previewReady ? 'font-family:\"WMFSPreviewFont\", sans-serif' : ''}"></div>
  `;

  const renderPreviewText = () => {
    const stage = document.getElementById('pvStage');
    const text = state.previewText || '';
    const missing = new Set();

    const html = Array.from(text).map((ch) => {
      if (ch === '\n') return '<br>';
      if (ch === ' ' || ch === '\u3000') return ch;
      const gn = charToGlyphName(ch);
      const exists = state.previewIncludedSet.has(gn);
      if (state.previewReady && !exists) {
        missing.add(ch);
        return `<span class="preview-missing" title="尚未書寫此字">${esc(ch)}</span>`;
      }
      return esc(ch);
    }).join('');

    stage.innerHTML = html || '<span class="muted" style="font-size:16px">請在上方輸入預覽文字…</span>';
    const note = document.getElementById('pvMissingNote');
    if (state.previewReady) {
      note.textContent = missing.size
        ? `缺少的字元（紅底虛線）：${Array.from(missing).join(' ')}`
        : '所有測試文字皆已包含在您的 OTF 字型中！';
    } else {
      note.textContent = '點擊右上角「重新產生並載入字型」，系統會透過 Potrace + opentype.js 產生真實 OTF 並以 FontFace API 載入預覽。';
    }
  };

  const buildPreview = async () => {
    const badge = document.getElementById('pvEngineBadge');
    badge.className = 'badge badge-warning';
    badge.textContent = '正在編譯 OTF…';
    try {
      const records = await getProjectGlyphs(proj.id);
      const built = await buildOTFFont({
        project: proj,
        glyphRecords: records,
        scaleRate: proj.scaleRate || state.settings.scaleRate,
        noFixedWidth: proj.noFixedWidth,
      });
      await loadPreviewFontFace(built.arrayBuffer, 'WMFSPreviewFont');
      state.previewReady = true;
      state.previewIncludedSet = built.includedGlyphNames;
      state.lastBuiltOTF = built;
      badge.className = 'badge badge-success';
      badge.textContent = `已載入真實 OTF（${built.drawnGlyphCount} 個手寫字元）`;
      document.getElementById('pvStage').style.fontFamily = '"WMFSPreviewFont", sans-serif';
      renderPreviewText();
      toast('字型預覽已更新', 'success');
    } catch (err) {
      badge.className = 'badge badge-danger';
      badge.textContent = '載入失敗';
      toast('預覽編譯失敗：' + err.message, 'error');
    }
  };

  renderPreviewText();
  document.getElementById('pvRebuildBtn').addEventListener('click', buildPreview);
  document.getElementById('pvInput').addEventListener('input', (e) => {
    state.previewText = e.target.value;
    renderPreviewText();
  });
  document.getElementById('pvSizeSlider').addEventListener('input', (e) => {
    state.previewSize = Number(e.target.value);
    document.getElementById('pvSizeVal').textContent = state.previewSize;
    document.getElementById('pvStage').style.fontSize = `${state.previewSize}px`;
  });
  document.getElementById('pvTrackSlider').addEventListener('input', (e) => {
    state.previewTracking = Number(e.target.value);
    document.getElementById('pvTrackVal').textContent = state.previewTracking;
    document.getElementById('pvStage').style.letterSpacing = `${state.previewTracking}px`;
  });
  document.getElementById('pvLineSlider').addEventListener('input', (e) => {
    state.previewLineHeight = Number(e.target.value);
    document.getElementById('pvLineVal').textContent = state.previewLineHeight;
    document.getElementById('pvStage').style.lineHeight = String(state.previewLineHeight);
  });

  if (!state.previewReady && (proj.completedCount || 0) > 0) {
    buildPreview();
  }
}

/* ==================== 7. OTF EXPORT PAGE ==================== */
async function renderExportPage(root) {
  if (!(await ensureActiveProjectForFeature(root, '字型輸出'))) return;
  const proj = state.activeProject;
  const records = await getProjectGlyphs(proj.id);
  const drawableCount = records.filter((r) => r.svgPath || r.pngData).length;
  const missingCount = Math.max(0, (proj.glyphList || []).length - drawableCount);

  root.innerHTML = `
    <div class="page-header">
      <div>
        <h1>字型輸出（OTF）</h1>
        <p>完整流程：Canvas 手寫 → Potrace 向量化 → SVG Path → opentype.js Glyph → OpenType (.otf) 下載</p>
      </div>
    </div>

    <div class="card">
      <div class="form-grid">
        <div class="field">
          <label for="exEng">字型英文名稱</label>
          <input class="input" id="exEng" value="${esc(proj.fontNameEng || 'MyHandwritingFont')}">
        </div>
        <div class="field">
          <label for="exCJK">字型中文名稱</label>
          <input class="input" id="exCJK" value="${esc(proj.fontNameCJK || '我的手寫字型')}">
        </div>
        <div class="field">
          <label for="exAuthor">作者名稱</label>
          <input class="input" id="exAuthor" value="${esc(proj.author || '')}" placeholder="WriteMyFont Studio User">
        </div>
        <div class="field">
          <label for="exVersion">版本</label>
          <input class="input" id="exVersion" value="${esc(proj.version || '1.0')}">
        </div>
        <div class="field">
          <label for="exScale">字身框縮放率：<span id="exScaleVal">${proj.scaleRate || 100}%</span></label>
          <input type="range" id="exScale" min="80" max="160" value="${proj.scaleRate || 100}" style="width:100%">
        </div>
        <div class="field">
          <label>輸出選項</label>
          <label class="toggle-row"><span>中文字不等寬（比例寬）</span><input type="checkbox" id="exProportional" ${proj.noFixedWidth ? 'checked' : ''}></label>
          <label class="toggle-row"><span>測試輸出（檔名加上序號避免快取）</span><input type="checkbox" id="exTester"></label>
        </div>
      </div>

      <div class="row mt-12" style="gap:10px">
        <span class="badge badge-success">可輸出字元：${drawableCount}</span>
        <span class="badge ${missingCount ? 'badge-warning' : 'badge-success'}">未完成字元：${missingCount}</span>
        <span class="badge">UPM: 1000 · Ascender: 880 · Descender: -120</span>
      </div>

      <div class="mt-20 hidden" id="exProgressBox">
        <div class="row" style="justify-content:space-between;margin-bottom:6px">
          <span class="small" id="exProgressLabel">準備中…</span>
          <strong class="small" id="exProgressPct">0%</strong>
        </div>
        <div class="progress-track"><div class="progress-fill" id="exProgressFill" style="width:0%"></div></div>
      </div>

      <div class="row mt-20" style="justify-content:flex-end">
        <button class="btn" id="exGoPreviewBtn" type="button">先去預覽</button>
        <button class="btn btn-brand" id="exGenerateBtn" type="button">${ICONS.download}<span>產生並下載 OTF 字型</span></button>
      </div>

      <div id="exResultBox" class="mt-16"></div>
    </div>
  `;

  document.getElementById('exScale').addEventListener('input', (e) => {
    document.getElementById('exScaleVal').textContent = `${e.target.value}%`;
  });
  document.getElementById('exGoPreviewBtn').addEventListener('click', () => navigate('preview'));

  document.getElementById('exGenerateBtn').addEventListener('click', async () => {
    const btn = document.getElementById('exGenerateBtn');
    const progBox = document.getElementById('exProgressBox');
    const progFill = document.getElementById('exProgressFill');
    const progPct = document.getElementById('exProgressPct');
    const progLabel = document.getElementById('exProgressLabel');
    const resBox = document.getElementById('exResultBox');

    if (!drawableCount) {
      toast('此專案尚未書寫任何字元，請先到工作區寫幾個字再輸出', 'error');
      return;
    }

    btn.disabled = true;
    progBox.classList.remove('hidden');
    resBox.innerHTML = '';

    const updatedProj = {
      ...proj,
      fontNameEng: document.getElementById('exEng').value.trim() || 'MyHandwritingFont',
      fontNameCJK: document.getElementById('exCJK').value.trim() || '我的手寫字型',
      author: document.getElementById('exAuthor').value.trim(),
      version: document.getElementById('exVersion').value.trim() || '1.0',
      scaleRate: Number(document.getElementById('exScale').value) || 100,
      noFixedWidth: document.getElementById('exProportional').checked,
    };

    try {
      await putProject(updatedProj);
      await refreshProjects();

      const built = await buildOTFFont({
        project: updatedProj,
        glyphRecords: records,
        scaleRate: updatedProj.scaleRate,
        noFixedWidth: updatedProj.noFixedWidth,
        saveAsTester: document.getElementById('exTester').checked,
        testSerialNo: Math.floor(Date.now() / 1000) % 10000,
        onProgress: ({ current, total, glyphName, phase }) => {
          const pct = total ? Math.round((current / total) * 100) : 100;
          progFill.style.width = `${pct}%`;
          progPct.textContent = `${pct}%`;
          progLabel.textContent = phase === 'building'
            ? '正在封裝 OpenType (.otf) 資料表…'
            : `正在向量化：${glyphName} (${current}/${total})`;
        },
      });

      downloadOTFBlob(built.blob, built.fileName);
      state.lastBuiltOTF = built;
      const kb = (built.arrayBuffer.byteLength / 1024).toFixed(1);
      resBox.innerHTML = `
        <div class="card" style="background:var(--success-soft);border-color:rgba(22,163,74,0.35)">
          <strong style="color:var(--success)">OTF 字型產生成功！</strong>
          <div class="small mt-12">檔名：<code>${esc(built.fileName)}</code> · 大小：${kb} KB · 總字形數：${built.glyphCount}（含 ${built.drawnGlyphCount} 個手寫字元）</div>
        </div>
      `;
      toast(`已下載 ${built.fileName}`, 'success');
    } catch (err) {
      resBox.innerHTML = `<div class="card" style="background:var(--danger-soft);border-color:rgba(220,38,38,0.35);color:var(--danger)">產生失敗：${esc(err.message)}</div>`;
      toast('字型產生失敗', 'error');
    } finally {
      btn.disabled = false;
    }
  });
}

/* ==================== 8. BACKUP & RESTORE PAGE ==================== */
async function renderBackupPage(root) {
  const proj = state.activeProject;
  root.innerHTML = `
    <div class="page-header">
      <div>
        <h1>備份與還原</h1>
        <p>完整備份包含專案設定、字元 SVG、Canvas 影像、筆跡座標資料與縮圖。</p>
      </div>
    </div>

    <div class="form-grid">
      <div class="card">
        <h3 class="card-title">匯出 JSON 備份</h3>
        <p class="small muted">建議定期將編輯中的專案匯出保存至雲端或電腦。</p>
        <div class="row mt-16">
          <button class="btn btn-primary" id="bkExportSingleBtn" type="button" ${proj ? '' : 'disabled'}>匯出目前專案${proj ? `（${esc(proj.name)}）` : ''}</button>
          <button class="btn" id="bkExportAllBtn" type="button">匯出全部專案</button>
        </div>
      </div>

      <div class="card">
        <h3 class="card-title">匯入 JSON 備份</h3>
        <p class="small muted">匯入前會自動驗證資料結構並顯示專案摘要，不會直接覆蓋。</p>
        <input class="input mt-12" type="file" id="bkImportJsonInput" accept=".json,application/json">
      </div>
    </div>

    <div class="card mt-16">
      <h3 class="card-title">相容原版 WriteMyFont (.txt) 備份匯入</h3>
      <p class="small muted">如果您先前在原版 WriteMyFont 匯出過 <code>.txt</code> 檔案，可以在這裡轉入成為一個新專案。</p>
      <div class="row mt-12">
        <input class="input" type="file" id="bkImportLegacyTxt" accept=".txt,text/plain" style="max-width:340px">
        <button class="btn" id="bkMigrateBrowserBtn" type="button">偵測瀏覽器內的原版資料</button>
      </div>
    </div>
  `;

  document.getElementById('bkExportSingleBtn')?.addEventListener('click', async () => {
    try {
      const res = await exportProjectJSON(proj.id);
      toast(`已匯出 ${res.fileName}（${res.glyphCount} 字 / ${res.strokeCount} 筆跡紀錄）`, 'success');
    } catch (err) {
      toast('匯出失敗：' + err.message, 'error');
    }
  });

  document.getElementById('bkExportAllBtn')?.addEventListener('click', async () => {
    try {
      const res = await exportAllProjectsJSON();
      toast(`已匯出全部 ${res.projectCount} 個專案（共 ${res.glyphCount} 字）`, 'success');
    } catch (err) {
      toast('匯出失敗：' + err.message, 'error');
    }
  });

  document.getElementById('bkImportJsonInput')?.addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = parseAndValidateBackupJSON(text);
      const summary = parsed.projects.map((entry) => `
        <div class="setting-row">
          <div>
            <strong>${esc(entry.meta.name)}</strong>
            <span>${esc(entry.meta.fontNameEng || '')} · v${esc(entry.meta.version || '1.0')} · ${entry.glyphs.length} 個字元 / ${entry.strokes.length} 筆跡紀錄</span>
          </div>
        </div>
      `).join('');

      openModal({
        title: '確認匯入備份',
        bodyHtml: `
          <p class="small muted">驗證通過！共包含 ${parsed.projects.length} 個專案：</p>
          <div>${summary}</div>
          <div class="field mt-16">
            <label for="dupPolicySelect">若遇到相同 ID 的重複專案：</label>
            <select class="select" id="dupPolicySelect">
              <option value="copy">建立副本（保留原有專案）</option>
              <option value="overwrite">覆蓋現有專案</option>
              <option value="skip">略過重複專案</option>
            </select>
          </div>
        `,
        footerHtml: `
          <button class="btn" id="cancelImportBtn" type="button">取消</button>
          <button class="btn btn-primary" id="confirmImportBtn" type="button">開始還原</button>
        `,
        onOpen: (bd) => {
          bd.querySelector('#cancelImportBtn').addEventListener('click', closeModal);
          bd.querySelector('#confirmImportBtn').addEventListener('click', async () => {
            const policy = bd.querySelector('#dupPolicySelect').value;
            try {
              const restored = await restoreBackupData(parsed, policy);
              closeModal();
              await refreshProjects();
              toast(`成功還原 ${restored.length} 個專案`, 'success');
              navigate('home');
            } catch (err) {
              toast('還原失敗：' + err.message, 'error');
            }
          });
        },
      });
    } catch (err) {
      toast(err.message, 'error');
    } finally {
      e.target.value = '';
    }
  });

  document.getElementById('bkImportLegacyTxt')?.addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const meta = await importLegacyTxtBackup(text, file.name.replace(/\.txt$/i, ''));
      await refreshProjects();
      toast(`已匯入原版專案「${meta.name}」（${meta.totalCount} 字）`, 'success');
      navigate('home');
    } catch (err) {
      toast(err.message, 'error');
    } finally {
      e.target.value = '';
    }
  });

  document.getElementById('bkMigrateBrowserBtn')?.addEventListener('click', async () => {
    const rows = await readLegacyFontDrawerDB();
    if (!rows || !rows.length) {
      toast('此瀏覽器中未偵測到舊版 FontDrawerDB 資料');
      return;
    }
    const tsv = rows.map((r) => `${r.key}\t${r.value}`).join('\n');
    try {
      const meta = await importLegacyTxtBackup(tsv, '原版 FontDrawerDB 轉移專案');
      await refreshProjects();
      toast(`成功轉移 ${meta.totalCount} 個字元！`, 'success');
      navigate('home');
    } catch (err) {
      toast('轉移失敗：' + err.message, 'error');
    }
  });
}

/* ==================== 9. SETTINGS PAGE ==================== */
async function renderSettingsPage(root) {
  const s = state.settings;
  const est = await getStorageUsage();
  const lsInfo = getStorageEstimateInfo();
  const usageLabel = est
    ? `已用 ${(est.usage / 1024 / 1024).toFixed(2)} MB / 配額約 ${(est.quota / 1024 / 1024).toFixed(0)} MB`
    : `LocalStorage ${(lsInfo.bytes / 1024).toFixed(1)} KB`;

  root.innerHTML = `
    <div class="page-header">
      <div>
        <h1>設定</h1>
        <p>外觀主題、預設畫布偏好、自動保存與資料管理。</p>
      </div>
    </div>

    <div class="card">
      <div class="setting-row">
        <div><strong>外觀主題</strong><span>選擇淺色、深色或跟隨系統設定</span></div>
        <select class="select setting-control" id="stTheme">
          <option value="light" ${s.theme === 'light' ? 'selected' : ''}>淺色模式</option>
          <option value="dark" ${s.theme === 'dark' ? 'selected' : ''}>深色模式</option>
          <option value="system" ${s.theme === 'system' ? 'selected' : ''}>系統主題</option>
        </select>
      </div>

      <div class="setting-row">
        <div><strong>畫布背景色</strong><span>預設為白色紙張，也可切換柔和護眼米白</span></div>
        <input type="color" class="setting-control" id="stCanvasBg" value="${s.canvasBackground}" style="height:40px;padding:4px;border-radius:8px;border:1px solid var(--border)">
      </div>

      <div class="setting-row">
        <div><strong>預設筆畫粗細</strong><span>目前：${s.lineWidth} px</span></div>
        <input type="range" class="setting-control" id="stWidth" min="2" max="36" value="${s.lineWidth}">
      </div>

      <div class="setting-row">
        <div><strong>預設字元縮放率</strong><span>目前：${s.scaleRate}%</span></div>
        <input type="range" class="setting-control" id="stScale" min="80" max="160" value="${s.scaleRate}">
      </div>

      <div class="setting-row">
        <div><strong>筆壓敏感度（Apple Pencil）</strong><span>調整真實筆壓的粗細變化曲線</span></div>
        <select class="select setting-control" id="stPressureEffect">
          <option value="none" ${s.pressureEffect === 'none' ? 'selected' : ''}>原始值</option>
          <option value="contrast" ${s.pressureEffect === 'contrast' ? 'selected' : ''}>加大對比</option>
          <option value="enhance" ${s.pressureEffect === 'enhance' ? 'selected' : ''}>增強（省力）</option>
          <option value="enhancex" ${s.pressureEffect === 'enhancex' ? 'selected' : ''}>再增強（更省力）</option>
        </select>
      </div>

      <div class="setting-row">
        <div><strong>自動保存</strong><span>停止書寫後自動合併保存至 IndexedDB</span></div>
        <input type="checkbox" id="stAutoSave" ${s.autoSaveEnabled ? 'checked' : ''} style="width:20px;height:20px;accent-color:var(--brand)">
      </div>

      <div class="setting-row">
        <div><strong>自動保存間隔</strong><span>目前：${s.autoSaveIntervalMs} ms</span></div>
        <select class="select setting-control" id="stAutoSaveMs">
          <option value="500" ${s.autoSaveIntervalMs === 500 ? 'selected' : ''}>0.5 秒（即時）</option>
          <option value="900" ${s.autoSaveIntervalMs === 900 ? 'selected' : ''}>0.9 秒（推薦）</option>
          <option value="1800" ${s.autoSaveIntervalMs === 1800 ? 'selected' : ''}>1.8 秒（省電）</option>
        </select>
      </div>
    </div>

    <div class="card mt-16">
      <h3 class="card-title">資料與離線快取</h3>
      <p class="small muted">${usageLabel}</p>
      <div class="row mt-12">
        <button class="btn" id="stBackupBtn" type="button">匯出 / 還原備份</button>
        <button class="btn" id="stInstallBtn" type="button">PWA 安裝說明</button>
        <button class="btn" id="stClearCacheBtn" type="button">清除離線快取</button>
        <button class="btn btn-danger" id="stClearDataBtn" type="button">清除全部本機資料</button>
      </div>
    </div>

    <div class="card mt-16">
      <h3 class="card-title">關於 WriteMyFont Studio</h3>
      <p class="small muted" style="line-height:1.7;margin:0">
        本工具以 But Ko（@ButTaiwan）開源之 <a href="https://github.com/ButTaiwan/writemyfont" target="_blank" rel="noopener">WriteMyFont</a>（MIT License）為基礎改造，完整保留原版 Canvas、Potrace（GPL-2.0）、SVG 與 OpenType.js（MIT）字型生成核心，並加入多專案 IndexedDB 隔離儲存、LocalStorage 設定管理、自動保存與離線 PWA 體驗。<br>
        使用者產生之字型檔案著作權歸使用者本人所有。
      </p>
    </div>
  `;

  document.getElementById('stTheme').addEventListener('change', (e) => {
    state.settings = saveSettings({ theme: e.target.value }).settings;
    applyTheme(e.target.value);
  });
  document.getElementById('stCanvasBg').addEventListener('change', (e) => {
    state.settings = saveSettings({ canvasBackground: e.target.value }).settings;
  });
  document.getElementById('stWidth').addEventListener('change', (e) => {
    state.settings = saveSettings({ lineWidth: Number(e.target.value) }).settings;
    renderSettingsPage(root);
  });
  document.getElementById('stScale').addEventListener('change', (e) => {
    state.settings = saveSettings({ scaleRate: Number(e.target.value) }).settings;
    renderSettingsPage(root);
  });
  document.getElementById('stPressureEffect').addEventListener('change', (e) => {
    state.settings = saveSettings({ pressureEffect: e.target.value }).settings;
  });
  document.getElementById('stAutoSave').addEventListener('change', (e) => {
    state.settings = saveSettings({ autoSaveEnabled: e.target.checked }).settings;
    autoSave.setConfig({ enabled: e.target.checked });
  });
  document.getElementById('stAutoSaveMs').addEventListener('change', (e) => {
    const ms = Number(e.target.value);
    state.settings = saveSettings({ autoSaveIntervalMs: ms }).settings;
    autoSave.setConfig({ delayMs: ms });
    renderSettingsPage(root);
  });

  document.getElementById('stBackupBtn').addEventListener('click', () => navigate('backup'));
  document.getElementById('stInstallBtn').addEventListener('click', () => navigate('install'));

  document.getElementById('stClearCacheBtn').addEventListener('click', async () => {
    if (!confirm('確定要清除 Service Worker 離線快取並重新載入嗎？您的字型資料不會受到影響。')) return;
    await clearAllCaches();
    toast('已清除快取，即將重新整理…', 'success');
    setTimeout(() => location.reload(), 600);
  });

  document.getElementById('stClearDataBtn').addEventListener('click', async () => {
    if (!confirm('警告：這將永久清除所有專案、筆跡與設定！確定要繼續嗎？')) return;
    const second = prompt('請輸入「DELETE」以進行二次確認：');
    if (second !== 'DELETE') {
      toast('已取消清除操作');
      return;
    }
    await clearAllDatabase();
    clearAllLocalStorage();
    clearSettings();
    state.projects = [];
    state.activeProject = null;
    state.activeGlyphName = null;
    toast('已清除所有本機資料', 'success');
    setTimeout(() => location.reload(), 600);
  });
}

/* ==================== 10. PWA INSTALL GUIDE PAGE ==================== */
async function renderInstallPage(root) {
  const plat = detectPlatform();
  const canNative = canPromptNativeInstall();
  root.innerHTML = `
    <div class="page-header">
      <div>
        <h1>PWA 安裝說明</h1>
        <p>將 WriteMyFont Studio 安裝到裝置主畫面，享受獨立視窗與完整離線字型編輯體驗。</p>
      </div>
      ${canNative ? `<button class="btn btn-brand" id="insTriggerBtn" type="button">立即安裝應用程式</button>` : ''}
    </div>

    <div class="card mb-12">
      <div class="row" style="gap:10px">
        <span class="badge ${plat.isStandalone ? 'badge-success' : ''}">顯示模式：${plat.isStandalone ? '獨立視窗 (Standalone)' : '瀏覽器分頁'}</span>
        <span class="badge ${navigator.onLine ? 'badge-success' : 'badge-warning'}">網路：${navigator.onLine ? '線上' : '離線'}</span>
        <span class="badge">Service Worker：${'serviceWorker' in navigator ? '支援' : '不支援'}</span>
      </div>
    </div>

    <div class="form-grid">
      <div class="card">
        <h3 class="card-title">iPad / iPhone (Safari)</h3>
        <p class="small muted">iOS / iPadOS Safari 不支援自動安裝按鈕，請依以下步驟手動加入主畫面：</p>
        <ol class="small" style="line-height:1.9;padding-left:20px">
          <li>確認使用 <strong>Safari</strong> 開啟本網站（勿用 Line/IG 內建瀏覽器）。</li>
          <li>點擊網址列旁的「<strong>分享</strong>」按鈕。</li>
          <li>往下滑選擇「<strong>加入主畫面</strong>」。</li>
          <li>點擊右上角「<strong>加入</strong>」，即可從主畫面離線啟動。</li>
        </ol>
      </div>

      <div class="card">
        <h3 class="card-title">Android / Windows / macOS</h3>
        <p class="small muted">Chrome 與 Edge 支援直接安裝為獨立桌面或手機應用程式：</p>
        <ol class="small" style="line-height:1.9;padding-left:20px">
          <li>點擊右上角或下方出現的「<strong>立即安裝</strong>」提示。</li>
          <li>或點擊瀏覽器網址列右側的「安裝應用程式」圖示。</li>
          <li>確認安裝後，即可在桌面或應用程式抽屜直接開啟並離線編輯。</li>
        </ol>
      </div>
    </div>
  `;

  document.getElementById('insTriggerBtn')?.addEventListener('click', async () => {
    const res = await triggerNativeInstall();
    if (res.outcome === 'accepted') toast('已開始安裝 WriteMyFont Studio', 'success');
  });
}

/* ==================== BOOTSTRAP ==================== */
async function bootstrap() {
  applyTheme(state.settings.theme);

  systemThemeMql = window.matchMedia('(prefers-color-scheme: dark)');
  systemThemeMql.addEventListener('change', () => {
    if (state.settings.theme === 'system') applyTheme('system');
  });

  // Global modal bindings
  document.getElementById('modalCloseBtn').addEventListener('click', closeModal);
  document.getElementById('modalBackdrop').addEventListener('click', (e) => {
    if (e.target.id === 'modalBackdrop') closeModal();
  });

  document.getElementById('sidebarActiveProject').addEventListener('click', () => navigate('projects'));
  document.getElementById('topbarProjectsBtn').addEventListener('click', () => navigate('projects'));

  // Init AutoSave coordinator
  autoSave = new AutoSaveManager({
    enabled: state.settings.autoSaveEnabled,
    delayMs: state.settings.autoSaveIntervalMs,
    onSave: async () => {
      if (state.activeProject && state.activeGlyphName && canvasEngine) {
        await persistCurrentGlyph(state.activeProject.id, state.activeGlyphName);
      }
    },
    onStatusChange: (status, msg) => {
      state.saveStatus = status;
      state.saveStatusText = msg;
      const badge = document.getElementById('wsSaveBadge');
      if (!badge) return;
      badge.textContent = msg || (status === 'saved' ? '已保存' : status);
      badge.className = 'badge ' + (
        status === 'saved' ? 'badge-success'
          : status === 'saving' ? 'badge-warning'
          : status === 'error' ? 'badge-danger'
          : ''
      );
    },
  });
  autoSave.attachLifecycleListeners();

  // Init IndexedDB
  try {
    await openDB();
    await refreshProjects();
  } catch (err) {
    console.error('[app] IndexedDB init failed:', err);
    toast('資料庫啟動失敗：' + err.message, 'error');
  }

  // Init PWA & Install Banner
  const installBanner = document.getElementById('installBanner');
  initPWA({
    onOnlineChange: (online) => {
      const dot = document.getElementById('netDot');
      const lbl = document.getElementById('netLabel');
      const tb = document.getElementById('topbarNetBadge');
      if (dot) dot.classList.toggle('offline', !online);
      if (lbl) lbl.textContent = online ? '線上' : '離線';
      if (tb) {
        tb.textContent = online ? '線上' : '離線';
        tb.className = `badge ${online ? 'badge-success' : 'badge-warning'}`;
      }
    },
    onUpdateAvailable: () => {
      document.getElementById('updateBanner').classList.add('open');
    },
    onShowInstallBanner: ({ mode }) => {
      const hint = document.getElementById('installBannerHint');
      if (mode === 'ios') {
        hint.textContent = '在 Safari 中點擊「分享」按鈕 → 選擇「加入主畫面」→ 點擊「加入」。';
        document.getElementById('installNowBtn').textContent = '查看教學';
        document.getElementById('installNowBtn').dataset.mode = 'ios';
      } else {
        hint.textContent = '支援離線開啟、離線手寫與本機 OTF 輸出。';
        document.getElementById('installNowBtn').textContent = '立即安裝';
        document.getElementById('installNowBtn').dataset.mode = 'native';
      }
      installBanner.classList.add('open');
    },
  });

  document.getElementById('updateReloadBtn').addEventListener('click', applyServiceWorkerUpdate);
  document.getElementById('installLaterBtn').addEventListener('click', () => installBanner.classList.remove('open'));
  document.getElementById('installDismissForeverBtn').addEventListener('click', () => {
    savePwaPrefs({ dismissedInstall: true, dismissedAt: Date.now() });
    installBanner.classList.remove('open');
  });
  document.getElementById('installNowBtn').addEventListener('click', async (e) => {
    if (e.currentTarget.dataset.mode === 'ios') {
      installBanner.classList.remove('open');
      navigate('install');
      return;
    }
    const res = await triggerNativeInstall();
    installBanner.classList.remove('open');
    if (res.outcome === 'accepted') toast('已開始安裝 WriteMyFont Studio', 'success');
  });

  // In-app browser notice (LINE / IG / FB)
  if (detectPlatform().isInApp) {
    toast('建議使用 Safari / Chrome 開啟，避免 App 內瀏覽器遺失資料', 'error');
  }

  // Restore last route or hash
  const hashRoute = location.hash.replace(/^#/, '');
  const validRoutes = new Set(['home', 'projects', 'project-new', 'project-edit', 'workspace', 'glyphs', 'preview', 'export', 'backup', 'settings', 'install']);
  const last = loadLastState();
  const initialRoute = validRoutes.has(hashRoute) ? hashRoute : (validRoutes.has(last.route) ? last.route : 'home');
  await navigate(initialRoute);
}

bootstrap();
