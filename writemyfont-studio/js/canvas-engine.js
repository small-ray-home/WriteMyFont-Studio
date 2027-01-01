/**
 * WriteMyFont Studio — HTML5 Canvas Handwriting Engine (canvas-engine.js)
 * Features:
 * - Logical 500x500 backing buffer (matches WriteMyFont font coordinate system)
 * - DPR-aware display canvas; resizing never loses existing strokes
 * - Pointer Events with Apple Pencil pressure & tilt + velocity simulation fallback
 * - Original WriteMyFont bitmap brushes with color tinting
 * - Undo / Redo stacks (snapshot-based for exact brush/eraser fidelity)
 * - Trace reference character, centerline, baseline, safe writing box, grids
 * - Stroke metadata recording for IndexedDB & JSON backup
 * - iPad Safari safe: prevents scrolling, double-tap zoom, pull-to-refresh
 */

import { ORIGINAL_BRUSHES } from './brushes-data.js';

export const LOGICAL_SIZE = 500;

export class CanvasEngine {
  constructor({ gridCanvas, drawingCanvas, onStrokeEnd, onHistoryChange }) {
    this.gridCanvas = gridCanvas;
    this.drawingCanvas = drawingCanvas;
    this.gridCtx = gridCanvas.getContext('2d');
    this.displayCtx = drawingCanvas.getContext('2d');
    this.onStrokeEnd = onStrokeEnd || (() => {});
    this.onHistoryChange = onHistoryChange || (() => {});

    // Offscreen 500x500 logical buffer so resizing/DPR changes never lose artwork
    this.bufferCanvas = document.createElement('canvas');
    this.bufferCanvas.width = LOGICAL_SIZE;
    this.bufferCanvas.height = LOGICAL_SIZE;
    this.bufferCtx = this.bufferCanvas.getContext('2d');

    // Temporary tint canvas for coloring bitmap brushes cleanly
    this.tintCanvas = document.createElement('canvas');
    this.tintCtx = this.tintCanvas.getContext('2d');

    this.brushes = [];
    this.tintedBrushCache = new Map();
    this._loadBrushes();

    this.options = {
      brushType: 0,
      brushColor: '#18181b',
      lineWidth: 14,
      scaleRate: 100,
      gridType: '3x3grid',
      canvasBackground: '#ffffff',
      showTraceGuide: true,
      traceOpacity: 0.14,
      showCenterLine: true,
      showBaseline: true,
      showSafeBox: true,
      pressureMode: true,
      pressureEffect: 'none',
      penAngleMode: false,
      eraseMode: false,
      traceChar: '',
      traceVert: false,
      zoom: 1,
    };

    // Undo / Redo stacks of data URLs
    this.undoStack = [];
    this.redoStack = [];
    this.maxHistory = 40;

    // Recorded stroke vectors for backup / inspection
    this.strokes = [];
    this._activeStroke = null;

    // Drawing state
    this.isDrawing = false;
    this.activePointerId = null;
    this.lastX = 0;
    this.lastY = 0;
    this.lastLW = 0;
    this.lastPressure = 0.5;
    this.lastAngle = 0;
    this.lastTime = 0;
    this.isMoved = false;
    this.hasRealPressure = false;

    // Bind listeners cleanly so we can detach on teardown (no leaks)
    this._onPointerDown = this._handlePointerDown.bind(this);
    this._onPointerMove = this._handlePointerMove.bind(this);
    this._onPointerUp = this._handlePointerUp.bind(this);
    this._onTouchBlock = (e) => {
      if (e.touches && e.touches.length <= 1) e.preventDefault();
    };
    this._onResize = () => this.resize();
    this._attached = false;
    this._resizeObserver = null;
  }

  _loadBrushes() {
    this.brushes = ORIGINAL_BRUSHES.map((b) => {
      const img = new Image();
      img.src = b.dataUrl;
      img.onload = () => {
        this.tintedBrushCache.clear();
      };
      return { ...b, img };
    });
  }

  getBrushList() {
    return this.brushes;
  }

  attach() {
    if (this._attached) return;
    const c = this.drawingCanvas;
    c.style.touchAction = 'none';
    c.addEventListener('pointerdown', this._onPointerDown);
    c.addEventListener('pointermove', this._onPointerMove);
    c.addEventListener('pointerup', this._onPointerUp);
    c.addEventListener('pointercancel', this._onPointerUp);
    c.addEventListener('touchstart', this._onTouchBlock, { passive: false });
    c.addEventListener('touchmove', this._onTouchBlock, { passive: false });
    window.addEventListener('resize', this._onResize);

    if (typeof ResizeObserver !== 'undefined' && c.parentElement) {
      this._resizeObserver = new ResizeObserver(() => this.resize());
      this._resizeObserver.observe(c.parentElement);
    }

    this._attached = true;
    this.resize();
  }

  detach() {
    if (!this._attached) return;
    const c = this.drawingCanvas;
    c.removeEventListener('pointerdown', this._onPointerDown);
    c.removeEventListener('pointermove', this._onPointerMove);
    c.removeEventListener('pointerup', this._onPointerUp);
    c.removeEventListener('pointercancel', this._onPointerUp);
    c.removeEventListener('touchstart', this._onTouchBlock);
    c.removeEventListener('touchmove', this._onTouchBlock);
    window.removeEventListener('resize', this._onResize);
    if (this._resizeObserver) {
      this._resizeObserver.disconnect();
      this._resizeObserver = null;
    }
    this._attached = false;
  }

  setOptions(partial) {
    Object.assign(this.options, partial);
    if (partial.brushColor !== undefined) {
      this.tintedBrushCache.clear();
    }
    this.renderGrid();
    this.renderDisplay();
  }

  resize() {
    const parent = this.drawingCanvas.parentElement;
    if (!parent) return;
    const rect = parent.getBoundingClientRect();
    const cssSize = Math.max(120, Math.round(Math.min(rect.width, rect.height || rect.width)));
    const dpr = Math.min(window.devicePixelRatio || 1, 3);
    const px = Math.round(cssSize * dpr);

    if (this.gridCanvas.width !== px || this.gridCanvas.height !== px) {
      this.gridCanvas.width = px;
      this.gridCanvas.height = px;
      this.drawingCanvas.width = px;
      this.drawingCanvas.height = px;
    }
    this.renderGrid();
    this.renderDisplay();
  }

  renderGrid() {
    const ctx = this.gridCtx;
    const w = this.gridCanvas.width;
    const h = this.gridCanvas.height;
    if (!w || !h) return;

    ctx.save();
    ctx.clearRect(0, 0, w, h);

    // Background fill
    ctx.fillStyle = this.options.canvasBackground || '#ffffff';
    ctx.fillRect(0, 0, w, h);

    const scale = Math.max(0.8, Math.min(2, (Number(this.options.scaleRate) || 100) / 100));
    const emW = w / scale;
    const emH = h / scale;
    const xOff = (w - emW) / 2;
    const yOff = (h - emH) / 2;
    const unit = Math.max(1, w / LOGICAL_SIZE);

    const isDarkBg = this._isDarkColor(this.options.canvasBackground || '#ffffff');
    const gridColor = isDarkBg ? 'rgba(255,255,255,0.16)' : 'rgba(113,113,122,0.24)';
    const centerColor = isDarkBg ? 'rgba(255,255,255,0.22)' : 'rgba(113,113,122,0.34)';
    const boxColor = isDarkBg ? 'rgba(255,255,255,0.28)' : 'rgba(113,113,122,0.42)';
    const baselineColor = 'rgba(244,63,94,0.58)';

    // Trace reference guide character (描紅參考字)
    if (this.options.showTraceGuide && this.options.traceChar) {
      ctx.save();
      const fontSize = emH * 0.78;
      ctx.font = `${fontSize}px "GenYoExt", "LessonOne", "PingFang TC", "Noto Sans TC", sans-serif`;
      ctx.fillStyle = isDarkBg
        ? `rgba(255,255,255,${this.options.traceOpacity})`
        : `rgba(24,24,27,${this.options.traceOpacity})`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(this.options.traceChar, w / 2, h * 0.51);
      ctx.restore();
    }

    // Safe writing box (em-box)
    if (this.options.showSafeBox) {
      ctx.strokeStyle = boxColor;
      ctx.lineWidth = Math.max(1, 1.2 * unit);
      ctx.strokeRect(xOff, yOff, emW, emH);
    }

    // Grid lines
    const gt = this.options.gridType;
    ctx.strokeStyle = gridColor;
    ctx.lineWidth = Math.max(1, 0.9 * unit);
    ctx.setLineDash([4 * unit, 4 * unit]);

    if (gt === '3x3grid') {
      for (let i = 1; i < 3; i++) {
        this._line(ctx, xOff + (emW * i) / 3, yOff, xOff + (emW * i) / 3, yOff + emH);
        this._line(ctx, xOff, yOff + (emH * i) / 3, xOff + emW, yOff + (emH * i) / 3);
      }
    } else if (gt === '3x3grid-new') {
      [1, 3].forEach((i) => {
        this._line(ctx, xOff + (emW * i) / 4, yOff, xOff + (emW * i) / 4, yOff + emH);
        this._line(ctx, xOff, yOff + (emH * i) / 4, xOff + emW, yOff + (emH * i) / 4);
      });
    } else if (gt === '2x2grid' || gt === 'stargrid') {
      this._line(ctx, xOff + emW / 2, yOff, xOff + emW / 2, yOff + emH);
      this._line(ctx, xOff, yOff + emH / 2, xOff + emW, yOff + emH / 2);
      if (gt === 'stargrid') {
        this._line(ctx, xOff, yOff, xOff + emW, yOff + emH);
        this._line(ctx, xOff + emW, yOff, xOff, yOff + emH);
      }
    } else if (gt === 'boxgrid') {
      ctx.strokeRect(xOff + emW * 0.15, yOff + emH * 0.15, emW * 0.7, emH * 0.7);
    }

    // Centerlines
    if (this.options.showCenterLine) {
      ctx.strokeStyle = centerColor;
      ctx.setLineDash([3 * unit, 5 * unit]);
      this._line(ctx, w / 2, yOff, w / 2, yOff + emH);
      this._line(ctx, xOff, h / 2, xOff + emW, h / 2);
    }

    // Baseline
    if (this.options.showBaseline) {
      ctx.setLineDash([]);
      ctx.strokeStyle = baselineColor;
      ctx.lineWidth = Math.max(1.2, 1.5 * unit);
      this._line(ctx, 0, yOff + emH * 0.75, w, yOff + emH * 0.75);
    }

    ctx.restore();
  }

  _line(ctx, x1, y1, x2, y2) {
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();
  }

  _isDarkColor(hex) {
    const c = (hex || '#ffffff').replace('#', '');
    if (c.length !== 6) return false;
    const r = parseInt(c.slice(0, 2), 16);
    const g = parseInt(c.slice(2, 4), 16);
    const b = parseInt(c.slice(4, 6), 16);
    return (r * 299 + g * 587 + b * 114) / 1000 < 128;
  }

  renderDisplay() {
    const ctx = this.displayCtx;
    const w = this.drawingCanvas.width;
    const h = this.drawingCanvas.height;
    if (!w || !h) return;
    ctx.save();
    ctx.clearRect(0, 0, w, h);
    ctx.drawImage(this.bufferCanvas, 0, 0, LOGICAL_SIZE, LOGICAL_SIZE, 0, 0, w, h);
    ctx.restore();
  }

  _getLogicalCoords(event) {
    const rect = this.drawingCanvas.getBoundingClientRect();
    const x = ((event.clientX - rect.left) / Math.max(1, rect.width)) * LOGICAL_SIZE;
    const y = ((event.clientY - rect.top) / Math.max(1, rect.height)) * LOGICAL_SIZE;
    return { x, y };
  }

  _getPressure(mode, event, x, y) {
    if (!this.options.pressureMode) return 0.55;

    const pType = event.pointerType || 'mouse';
    const rawP = typeof event.pressure === 'number' ? event.pressure : 0;
    const now = performance.now();

    // Real stylus pressure (Apple Pencil / Wacom / Surface Pen)
    if (pType === 'pen' && rawP > 0 && rawP <= 1) {
      this.hasRealPressure = true;
      let p = rawP;
      const eff = this.options.pressureEffect;
      if (eff === 'contrast') {
        p = 0.5 + Math.sin((p * 0.9 - 0.45) * Math.PI) / 2;
      } else if (eff === 'enhance') {
        p = Math.sin((p * Math.PI) / 2);
      } else if (eff === 'enhancex') {
        p = Math.sin((Math.sin((p * Math.PI) / 2) * Math.PI) / 2);
      }
      p = Math.max(0.12, Math.min(1.0, p));
      this.lastPressure = mode === 'start' ? p : (this.lastPressure * 0.4 + p * 0.6);
      this.lastTime = now;
      return this.lastPressure;
    }

    // Simulated velocity-based pressure for mouse / finger touch
    if (mode === 'start') {
      this.lastPressure = 0.48;
      this.lastTime = now;
      return this.lastPressure;
    }

    const dt = Math.max(8, now - (this.lastTime || now));
    const dist = Math.hypot(x - this.lastX, y - this.lastY);
    const speed = dist / dt; // logical px per ms
    const target = Math.max(0.28, Math.min(0.82, 0.78 - speed * 0.45));
    this.lastPressure = this.lastPressure * 0.72 + target * 0.28;
    this.lastTime = now;
    return this.lastPressure;
  }

  _getAngle(event) {
    if (!this.options.penAngleMode) return 0;
    if (event.pointerType !== 'pen') return this.lastAngle;
    if (!event.tiltX && !event.tiltY) return this.lastAngle;
    const angle = Math.atan2(event.tiltY, event.tiltX);
    if (Number.isNaN(angle)) return this.lastAngle;
    this.lastAngle = angle - 0.7;
    return this.lastAngle;
  }

  _getTintedBrush(brushIdx, color) {
    const key = `${brushIdx}_${color}`;
    if (this.tintedBrushCache.has(key)) return this.tintedBrushCache.get(key);

    const brush = this.brushes[brushIdx] || this.brushes[0];
    if (!brush || !brush.img || !brush.img.complete || !brush.img.naturalWidth) {
      return null;
    }

    const c = document.createElement('canvas');
    c.width = brush.img.naturalWidth;
    c.height = brush.img.naturalHeight;
    const cx = c.getContext('2d');
    cx.drawImage(brush.img, 0, 0);
    if (!this.options.eraseMode && color && color !== '#000000' && color !== '#000') {
      cx.globalCompositeOperation = 'source-in';
      cx.fillStyle = color;
      cx.fillRect(0, 0, c.width, c.height);
    }
    this.tintedBrushCache.set(key, c);
    return c;
  }

  _stampBrush(x, y, lw, angle) {
    const ctx = this.bufferCtx;
    const isErase = this.options.eraseMode;
    const color = isErase ? '#000000' : (this.options.brushColor || '#18181b');
    const brushCanvas = isErase ? null : this._getTintedBrush(this.options.brushType, color);

    ctx.save();
    ctx.globalCompositeOperation = isErase ? 'destination-out' : 'source-over';

    if (brushCanvas) {
      ctx.translate(x, y);
      if (angle) ctx.rotate(angle);
      ctx.drawImage(brushCanvas, -lw / 2, -lw / 2, lw + 0.5, lw + 0.5);
    } else {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(x, y, Math.max(0.8, lw / 2), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  _pushUndoSnapshot() {
    const snap = this.bufferCanvas.toDataURL('image/png');
    if (this.undoStack[this.undoStack.length - 1] !== snap) {
      this.undoStack.push(snap);
      if (this.undoStack.length > this.maxHistory) this.undoStack.shift();
    }
    this.redoStack.length = 0;
    this._emitHistory();
  }

  _emitHistory() {
    this.onHistoryChange({
      canUndo: this.undoStack.length > 0,
      canRedo: this.redoStack.length > 0,
    });
  }

  _handlePointerDown(event) {
    // Only primary button for mouse
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    if (this.isDrawing && this.activePointerId !== event.pointerId) return;

    event.preventDefault();
    try {
      this.drawingCanvas.setPointerCapture(event.pointerId);
    } catch (_) {}

    this._pushUndoSnapshot();

    const { x, y } = this._getLogicalCoords(event);
    const p = this._getPressure('start', event, x, y);
    const angle = this._getAngle(event);
    const lw = this.options.lineWidth * p * 2.1;

    this.isDrawing = true;
    this.activePointerId = event.pointerId;
    this.lastX = x;
    this.lastY = y;
    this.lastLW = lw;
    this.isMoved = false;

    this._activeStroke = {
      tool: this.options.eraseMode ? 'eraser' : 'pen',
      brushType: this.options.brushType,
      color: this.options.brushColor,
      lineWidth: this.options.lineWidth,
      pointerType: event.pointerType || 'mouse',
      points: [[Math.round(x * 10) / 10, Math.round(y * 10) / 10, Math.round(p * 1000) / 1000]],
    };

    this._stampBrush(x, y, lw, angle);
    this.renderDisplay();
  }

  _handlePointerMove(event) {
    if (!this.isDrawing || event.pointerId !== this.activePointerId) return;
    event.preventDefault();

    const events = typeof event.getCoalescedEvents === 'function'
      ? event.getCoalescedEvents()
      : [event];
    const list = events.length ? events : [event];

    for (const ev of list) {
      const { x, y } = this._getLogicalCoords(ev);
      const p = this._getPressure('move', ev, x, y);
      const angle = this._getAngle(ev);
      const lw = this.options.lineWidth * p * 2.1;

      const dist = Math.hypot(x - this.lastX, y - this.lastY);
      const steps = Math.max(1, Math.ceil(dist * 1.4));
      for (let i = 1; i <= steps; i++) {
        const t = i / steps;
        const tx = this.lastX + (x - this.lastX) * t;
        const ty = this.lastY + (y - this.lastY) * t;
        const tlw = this.lastLW + (lw - this.lastLW) * t;
        this._stampBrush(tx, ty, tlw, angle);
      }

      if (this._activeStroke && dist >= 1.2) {
        this._activeStroke.points.push([
          Math.round(x * 10) / 10,
          Math.round(y * 10) / 10,
          Math.round(p * 1000) / 1000,
        ]);
      }

      this.lastX = x;
      this.lastY = y;
      this.lastLW = lw;
      this.isMoved = true;
    }

    this.renderDisplay();
  }

  _handlePointerUp(event) {
    if (!this.isDrawing || event.pointerId !== this.activePointerId) return;
    try {
      this.drawingCanvas.releasePointerCapture(event.pointerId);
    } catch (_) {}

    if (!this.isMoved) {
      this._stampBrush(this.lastX, this.lastY, this.lastLW, this.lastAngle);
      this.renderDisplay();
    }

    if (this._activeStroke) {
      this.strokes.push(this._activeStroke);
      this._activeStroke = null;
    }

    this.isDrawing = false;
    this.activePointerId = null;
    this.isMoved = false;

    this.onStrokeEnd({
      isEmpty: this.isEmpty(),
      strokeCount: this.strokes.length,
    });
  }

  undo() {
    if (!this.undoStack.length) return false;
    this.redoStack.push(this.bufferCanvas.toDataURL('image/png'));
    const prev = this.undoStack.pop();
    this._loadSnapshot(prev, true);
    this._emitHistory();
    return true;
  }

  redo() {
    if (!this.redoStack.length) return false;
    this.undoStack.push(this.bufferCanvas.toDataURL('image/png'));
    const next = this.redoStack.pop();
    this._loadSnapshot(next, true);
    this._emitHistory();
    return true;
  }

  clear(recordUndo = true) {
    if (recordUndo && !this.isEmpty()) {
      this._pushUndoSnapshot();
    }
    this.bufferCtx.clearRect(0, 0, LOGICAL_SIZE, LOGICAL_SIZE);
    this.strokes = [];
    this.renderDisplay();
    if (recordUndo) {
      this.onStrokeEnd({ isEmpty: true, cleared: true });
    }
  }

  nudge(dx, dy) {
    if (this.isEmpty()) return;
    this._pushUndoSnapshot();
    const tmp = document.createElement('canvas');
    tmp.width = LOGICAL_SIZE;
    tmp.height = LOGICAL_SIZE;
    tmp.getContext('2d').drawImage(this.bufferCanvas, 0, 0);
    this.bufferCtx.clearRect(0, 0, LOGICAL_SIZE, LOGICAL_SIZE);
    this.bufferCtx.drawImage(tmp, dx, dy);
    this.renderDisplay();
    this.onStrokeEnd({ isEmpty: this.isEmpty(), nudged: true });
  }

  _loadSnapshot(dataUrl, notify = false) {
    const img = new Image();
    img.onload = () => {
      this.bufferCtx.clearRect(0, 0, LOGICAL_SIZE, LOGICAL_SIZE);
      this.bufferCtx.drawImage(img, 0, 0, LOGICAL_SIZE, LOGICAL_SIZE);
      this.renderDisplay();
      if (notify) {
        this.onStrokeEnd({ isEmpty: this.isEmpty(), history: true });
      }
    };
    img.src = dataUrl;
  }

  loadDataUrl(dataUrl, strokes = []) {
    this.undoStack.length = 0;
    this.redoStack.length = 0;
    this.strokes = Array.isArray(strokes) ? [...strokes] : [];
    this._emitHistory();

    this.bufferCtx.clearRect(0, 0, LOGICAL_SIZE, LOGICAL_SIZE);
    this.renderDisplay();
    if (!dataUrl) return Promise.resolve();

    return new Promise((resolve) => {
      const img = new Image();
      img.onload = () => {
        this.bufferCtx.clearRect(0, 0, LOGICAL_SIZE, LOGICAL_SIZE);
        this.bufferCtx.drawImage(img, 0, 0, LOGICAL_SIZE, LOGICAL_SIZE);
        this.renderDisplay();
        resolve();
      };
      img.onerror = () => resolve();
      img.src = dataUrl;
    });
  }

  /**
   * Export pure ink PNG (transparent background, black strokes normalized for Potrace)
   */
  exportPNG() {
    return this.bufferCanvas.toDataURL('image/png');
  }

  /**
   * Export monochrome black-on-white 500x500 PNG specifically for Potrace vectorization
   */
  exportForPotrace() {
    const tmp = document.createElement('canvas');
    tmp.width = LOGICAL_SIZE;
    tmp.height = LOGICAL_SIZE;
    const tx = tmp.getContext('2d');
    tx.fillStyle = '#ffffff';
    tx.fillRect(0, 0, LOGICAL_SIZE, LOGICAL_SIZE);

    // Normalize any user brush color to crisp black ink so Potrace traces accurately
    const ink = document.createElement('canvas');
    ink.width = LOGICAL_SIZE;
    ink.height = LOGICAL_SIZE;
    const ix = ink.getContext('2d');
    ix.drawImage(this.bufferCanvas, 0, 0);
    ix.globalCompositeOperation = 'source-in';
    ix.fillStyle = '#000000';
    ix.fillRect(0, 0, LOGICAL_SIZE, LOGICAL_SIZE);

    tx.drawImage(ink, 0, 0);
    return tmp.toDataURL('image/png');
  }

  /**
   * Export compact 120x120 thumbnail PNG for glyph management cards
   */
  exportThumbnail(size = 120) {
    if (this.isEmpty()) return '';
    const tmp = document.createElement('canvas');
    tmp.width = size;
    tmp.height = size;
    const tx = tmp.getContext('2d');
    tx.drawImage(this.bufferCanvas, 0, 0, LOGICAL_SIZE, LOGICAL_SIZE, 0, 0, size, size);
    return tmp.toDataURL('image/png');
  }

  getStrokes() {
    return this.strokes;
  }

  isEmpty() {
    const data = this.bufferCtx.getImageData(0, 0, LOGICAL_SIZE, LOGICAL_SIZE).data;
    for (let i = 3; i < data.length; i += 16) {
      if (data[i] > 10) return false;
    }
    return true;
  }
}
