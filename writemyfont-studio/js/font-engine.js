/**
 * WriteMyFont Studio — Genuine Font Engine (font-engine.js)
 * Preserves the exact WriteMyFont vectorization & OTF build pipeline:
 *   Canvas → PNG (black on white) → Potrace SVG path → opentype.Path → opentype.Glyph → opentype.Font → OTF ArrayBuffer / Blob
 *
 * Uses locally bundled vendor/potrace.js (GPL-2.0) and vendor/opentype.module.js (MIT v1.3.4).
 * Includes a self-contained svgPathToOpentypePath parser (no CDN / no opentype v2 dependency).
 */

import opentype from '../vendor/opentype.module.js';
import { getGlyphMeta, getGlyphUnicode } from './charsets.js';

export const UPM = 1000;
export const ASCENDER = 880;
export const DESCENDER = -120;

// Expose globally for debugging / compatibility
if (typeof window !== 'undefined') {
  window.opentype = opentype;
}

/**
 * Vectorize a 500x500 PNG data URL into an SVG path `d` string using original Potrace.js
 */
export function vectorizeWithPotrace(pngDataUrl, options = {}) {
  return new Promise((resolve) => {
    if (!pngDataUrl) return resolve('');
    if (typeof window === 'undefined' || !window.Potrace) {
      console.error('[font-engine] Potrace is not loaded.');
      return resolve('');
    }

    const tempCanvas = document.createElement('canvas');
    tempCanvas.width = 500;
    tempCanvas.height = 500;
    const tempCtx = tempCanvas.getContext('2d');
    tempCtx.fillStyle = '#ffffff';
    tempCtx.fillRect(0, 0, 500, 500);

    const img = new Image();
    img.onload = () => {
      // Ensure black ink on white background regardless of selected brush color
      const inkCanvas = document.createElement('canvas');
      inkCanvas.width = 500;
      inkCanvas.height = 500;
      const inkCtx = inkCanvas.getContext('2d');
      inkCtx.drawImage(img, 0, 0, 500, 500);
      inkCtx.globalCompositeOperation = 'source-in';
      inkCtx.fillStyle = '#000000';
      inkCtx.fillRect(0, 0, 500, 500);

      tempCtx.drawImage(inkCanvas, 0, 0);

      try {
        window.Potrace.loadImageFromUrl(tempCanvas.toDataURL('image/png'));
        window.Potrace.setParameter({
          turdsize: options.turdsize ?? 60, // note lowercase 'turdsize' required by potrace.js
          opttolerance: options.opttolerance ?? 0.45,
          alphamax: options.alphamax ?? 1.0,
        });
        window.Potrace.process(() => {
          const svg = window.Potrace.getSVG(2);
          const m = svg.match(/path d="([^"]*)"/);
          resolve(m ? m[1].trim() : '');
        });
      } catch (err) {
        console.error('[font-engine] Potrace error:', err);
        resolve('');
      }
    };
    img.onerror = () => resolve('');
    img.src = pngDataUrl;
  });
}

/**
 * Parse an SVG path `d` string into an opentype.Path with coordinate transformation.
 * Supports M, m, L, l, H, h, V, v, C, c, Q, q, Z, z.
 */
export function svgPathToOpentypePath(d, { scale = 1, x = 0, y = ASCENDER } = {}) {
  const path = new opentype.Path();
  if (!d || typeof d !== 'string') return path;

  const tokens = d.match(/[a-df-zA-DF-Z]|[-+]?(?:\d+\.?\d*|\.\d+)(?:[eE][-+]?\d+)?/g);
  if (!tokens) return path;

  const tx = (vx) => Math.round((vx * scale + x) * 10) / 10;
  const ty = (vy) => Math.round((y - vy * scale) * 10) / 10;

  let i = 0;
  let cmd = '';
  let cx = 0;
  let cy = 0;
  let startX = 0;
  let startY = 0;

  const nextNum = () => parseFloat(tokens[i++]);
  const isCmd = (tok) => /^[a-df-zA-DF-Z]$/.test(tok);

  while (i < tokens.length) {
    if (isCmd(tokens[i])) {
      cmd = tokens[i++];
    }

    if (cmd === 'M' || cmd === 'm') {
      const rel = cmd === 'm';
      const nx = (rel ? cx : 0) + nextNum();
      const ny = (rel ? cy : 0) + nextNum();
      cx = nx;
      cy = ny;
      startX = nx;
      startY = ny;
      path.moveTo(tx(cx), ty(cy));
      // Subsequent pairs after M/m are treated as implicit L/l
      cmd = rel ? 'l' : 'L';
    } else if (cmd === 'L' || cmd === 'l') {
      const rel = cmd === 'l';
      cx = (rel ? cx : 0) + nextNum();
      cy = (rel ? cy : 0) + nextNum();
      path.lineTo(tx(cx), ty(cy));
    } else if (cmd === 'H' || cmd === 'h') {
      const rel = cmd === 'h';
      cx = (rel ? cx : 0) + nextNum();
      path.lineTo(tx(cx), ty(cy));
    } else if (cmd === 'V' || cmd === 'v') {
      const rel = cmd === 'v';
      cy = (rel ? cy : 0) + nextNum();
      path.lineTo(tx(cx), ty(cy));
    } else if (cmd === 'C' || cmd === 'c') {
      const rel = cmd === 'c';
      const x1 = (rel ? cx : 0) + nextNum();
      const y1 = (rel ? cy : 0) + nextNum();
      const x2 = (rel ? cx : 0) + nextNum();
      const y2 = (rel ? cy : 0) + nextNum();
      const nx = (rel ? cx : 0) + nextNum();
      const ny = (rel ? cy : 0) + nextNum();
      path.curveTo(tx(x1), ty(y1), tx(x2), ty(y2), tx(nx), ty(ny));
      cx = nx;
      cy = ny;
    } else if (cmd === 'Q' || cmd === 'q') {
      const rel = cmd === 'q';
      const x1 = (rel ? cx : 0) + nextNum();
      const y1 = (rel ? cy : 0) + nextNum();
      const nx = (rel ? cx : 0) + nextNum();
      const ny = (rel ? cy : 0) + nextNum();
      path.quadTo(tx(x1), ty(y1), tx(nx), ty(ny));
      cx = nx;
      cy = ny;
    } else if (cmd === 'Z' || cmd === 'z') {
      path.closePath();
      cx = startX;
      cy = startY;
      cmd = '';
    } else {
      // Skip unknown token safely
      i++;
    }
  }

  return path;
}

/**
 * Adjust glyph path horizontal padding for proportional width characters (original padPath logic)
 */
export function padPath(path, pad = 50) {
  const bbox = path.getBoundingBox();
  if (!Number.isFinite(bbox.x1) || !Number.isFinite(bbox.x2)) return UPM / 2;
  const width = Math.round(bbox.x2 - bbox.x1);
  if (width <= 0) return pad * 2;
  const xoff = pad - Math.round(bbox.x1);

  path.commands.forEach((c) => {
    if (typeof c.x === 'number') c.x += xoff;
    if (typeof c.x1 === 'number') c.x1 += xoff;
    if (typeof c.x2 === 'number') c.x2 += xoff;
  });
  return Math.max(200, width + pad * 2);
}

function createGlyph(unicode, name, advanceWidth, path) {
  const opts = {
    name,
    advanceWidth: Math.max(100, Math.round(advanceWidth)),
    path: path || new opentype.Path(),
  };
  if (typeof unicode === 'number' && unicode > 0) {
    opts.unicode = unicode;
  }
  return new opentype.Glyph(opts);
}

function sanitizePostScriptName(name) {
  const cleaned = String(name || 'MyHandwritingFont').replace(/[^a-zA-Z0-9-]/g, '');
  return cleaned || 'MyHandwritingFont';
}

/**
 * Build a complete, valid OpenType (.otf) font from a project and its glyph records.
 * Yields to the main thread periodically so large CJK projects remain responsive on iPad/Android.
 */
export async function buildOTFFont({
  project,
  glyphRecords,
  scaleRate = 100,
  noFixedWidth = false,
  saveAsTester = false,
  testSerialNo = 1,
  vendorId = 'WMFS',
  onProgress,
}) {
  const notify = onProgress || (() => {});
  const serial = saveAsTester ? String(testSerialNo) : '';
  const engBase = (project.fontNameEng || project.name || 'MyHandwritingFont').trim();
  const cjkBase = (project.fontNameCJK || project.name || '我的手寫字型').trim();
  const engName = (engBase + serial).trim();
  const cjkName = (cjkBase + serial).trim();
  const psName = sanitizePostScriptName(engName);
  const author = (project.author || 'WriteMyFont Studio User').trim();
  const versionStr = `Version ${String(project.version || '1.0').replace(/^v/i, '')}`;

  const glyphs = [
    createGlyph(null, '.notdef', 600),
    createGlyph(0x20, 'space', 300),
    createGlyph(0xA0, 'uni00A0', 300),
    createGlyph(0x2C9, 'macron', 600),
    createGlyph(0x3000, 'uni3000', UPM),
    createGlyph(0x2002, 'uni2002', UPM / 2),
    createGlyph(0x2003, 'uni2003', UPM),
  ];

  const gidMap = {};
  const fulls = [];
  const verts = [];
  const ccmps = [];
  const seenUnicodes = new Set([0x20, 0xA0, 0x2C9, 0x3000, 0x2002, 0x2003]);

  const scale = Math.max(0.5, Math.min(2.0, (Number(scaleRate) || 100) / 100));
  const scaleOff = (UPM - scale * UPM) / 2;

  const validRecords = (glyphRecords || []).filter((r) => r && (r.svgPath || r.pngData));
  const total = validRecords.length;

  for (let idx = 0; idx < total; idx++) {
    const rec = validRecords[idx];
    const gname = rec.glyphName;
    notify({ current: idx + 1, total, glyphName: gname, phase: 'vectorizing' });

    // Yield periodically to keep UI responsive on mobile/iPad
    if (idx % 6 === 0) {
      await new Promise((r) => setTimeout(r, 0));
    }

    try {
      let svgPath = rec.svgPath;
      if (!svgPath && rec.pngData) {
        svgPath = await vectorizeWithPotrace(rec.pngData);
      }
      if (!svgPath) continue;

      const meta = getGlyphMeta(gname);
      const path = svgPathToOpentypePath(svgPath, {
        scale,
        x: scaleOff,
        y: ASCENDER - scaleOff,
      });

      if (!path.commands.length) continue;

      let adw = UPM;
      if (meta.w === 'P' || meta.w === 'H') {
        adw = padPath(path, 50);
      } else if (noFixedWidth) {
        adw = padPath(path, 100);
      }

      let unicode = getGlyphUnicode(gname);
      if (unicode && seenUnicodes.has(unicode)) {
        unicode = null;
      }
      if (unicode) seenUnicodes.add(unicode);

      const glyph = createGlyph(unicode, gname, adw, path);
      glyphs.push(glyph);
      gidMap[gname] = glyphs.length - 1;

      // Auto generate full-width twin if defined in original glyphMap
      if (meta.f) {
        const gnameF = meta.f;
        const pathF = svgPathToOpentypePath(svgPath, {
          scale,
          x: scaleOff,
          y: ASCENDER - scaleOff,
        });
        const adwF = noFixedWidth ? padPath(pathF, 100) : UPM;
        const unicodeF = getGlyphUnicode(gnameF);
        if (unicodeF && !seenUnicodes.has(unicodeF)) {
          fulls.push({ glyph: createGlyph(unicodeF, gnameF, adwF, pathF), gname: gnameF, unicode: unicodeF });
        }
      }

      if (meta.v) verts.push(gname);
      if (meta.s) ccmps.push(gname);
    } catch (err) {
      console.error(`[font-engine] Skipping glyph ${gname}:`, err);
    }
  }

  // Append auto full-width glyphs that weren't explicitly drawn
  for (const item of fulls) {
    if (gidMap[item.gname]) continue;
    if (seenUnicodes.has(item.unicode)) continue;
    seenUnicodes.add(item.unicode);
    glyphs.push(item.glyph);
    gidMap[item.gname] = glyphs.length - 1;
  }

  notify({ current: total, total, glyphName: '', phase: 'building' });

  const font = new opentype.Font({
    familyName: engName,
    styleName: 'Regular',
    unitsPerEm: UPM,
    ascender: ASCENDER,
    descender: DESCENDER,
    designer: author,
    manufacturer: author,
    version: versionStr,
    glyphs,
  });

  // Set localized CJK family/full names safely
  const langKey = project.lang || 'zh-TW';
  if (font.names) {
    if (font.names.fontFamily) font.names.fontFamily[langKey] = cjkName;
    if (font.names.fullName) {
      font.names.fullName.en = engName;
      font.names.fullName[langKey] = cjkName;
    }
    if (font.names.postScriptName) font.names.postScriptName.en = psName;
    if (font.names.designer) font.names.designer.en = author;
    if (font.names.manufacturer) font.names.manufacturer.en = author;
    if (font.names.version) font.names.version.en = versionStr;
  }

  // OS/2 table metrics (matches original WriteMyFont metrics)
  if (font.tables && font.tables.os2) {
    const safeVend = String(vendorId || 'WMFS').padEnd(4, ' ').slice(0, 4);
    font.tables.os2.achVendID = safeVend;
    font.tables.os2.usWinAscent = 920;
    font.tables.os2.usWinDescent = 200;
    font.tables.os2.xAvgCharWidth = UPM;
  }

  // GSUB ccmp ligatures (when all source glyphs exist)
  try {
    for (const gnameTo of ccmps) {
      const meta = getGlyphMeta(gnameTo);
      if (!meta.s || !gidMap[gnameTo]) continue;
      const subFrom = meta.s.map((g) => gidMap[g]).filter(Boolean);
      if (subFrom.length === meta.s.length) {
        font.substitution.addLigature('ccmp', { sub: subFrom, by: gidMap[gnameTo] });
      }
    }
  } catch (err) {
    console.warn('[font-engine] ccmp table skipped:', err);
  }

  // GSUB vert vertical substitutions
  try {
    for (const gnameV of verts) {
      const meta = getGlyphMeta(gnameV);
      const gnameH = meta.v;
      if (!gidMap[gnameV] || !gidMap[gnameH]) continue;
      font.substitution.addSingle('vert', { sub: gidMap[gnameH], by: gidMap[gnameV] });
    }
  } catch (err) {
    console.warn('[font-engine] vert table skipped:', err);
  }

  const arrayBuffer = font.toArrayBuffer();
  const blob = new Blob([arrayBuffer], { type: 'font/opentype' });

  return {
    font,
    arrayBuffer,
    blob,
    fileName: `${psName}.otf`,
    glyphCount: glyphs.length,
    drawnGlyphCount: Object.keys(gidMap).length,
    includedGlyphNames: new Set(Object.keys(gidMap)),
    engName,
    cjkName,
    versionStr,
    author,
  };
}

/**
 * Load a generated OTF ArrayBuffer into the browser via FontFace API for true live preview
 */
let lastPreviewFontFace = null;
export async function loadPreviewFontFace(arrayBuffer, familyAlias = 'WMFSPreviewFont') {
  if (typeof FontFace === 'undefined') {
    throw new Error('此瀏覽器不支援 FontFace 即時字型預覽。');
  }
  if (lastPreviewFontFace) {
    try {
      document.fonts.delete(lastPreviewFontFace);
    } catch (_) {}
    lastPreviewFontFace = null;
  }
  const face = new FontFace(familyAlias, arrayBuffer);
  const loaded = await face.load();
  document.fonts.add(loaded);
  lastPreviewFontFace = loaded;
  return familyAlias;
}

/**
 * Trigger browser download of an OTF Blob
 */
export function downloadOTFBlob(blob, fileName) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName || 'MyHandwritingFont.otf';
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}
