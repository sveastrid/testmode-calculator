// The graph engine: draws functions, inequalities, data plots and shaded
// distribution curves on a canvas. Used by the Graph tab and by the small
// graphs inside the Statistics tab, so zoom, pan and trace work everywhere.
import { h } from "../ui/dom.js";
import { DISTRIBUTIONS } from "../math/distributions.js";
import { formatNumber } from "../core/format.js";

const INEQ_RE = /^\s*y\s*(<=|>=|<|>|≤|≥)\s*(.+)$/;
const POINTS_RE = /^\s*\(\s*([A-Za-z]\w*)\s*,\s*([A-Za-z]\w*)\s*\)\s*$/;
const EQ_RE = /^\s*y\s*=\s*(.+)$/;

/** Work out what a Y= entry means: a curve, a shaded inequality, or points from two lists. */
export function classifyEntry(expr, core) {
  let m;
  if ((m = expr.match(POINTS_RE)) && core.lists.has(m[1]) && core.lists.has(m[2])) return { kind: "points", xs: m[1], ys: m[2] };
  if ((m = expr.match(INEQ_RE))) return { kind: "inequality", op: m[1].replace("≤", "<=").replace("≥", ">="), body: m[2] };
  if ((m = expr.match(EQ_RE))) return { kind: "curve", body: m[1] };
  return { kind: "curve", body: expr };
}

export class GraphView {
  /**
   * @param core shared core
   * @param opts.scene  object with { functions, layers, window, sliders }
   * @param opts.onChange called after the user pans/zooms (to save state)
   * @param opts.height css height for the canvas wrapper
   */
  constructor(core, opts = {}) {
    this.core = core;
    this.scene = opts.scene;
    this.onChange = opts.onChange || (() => {});
    this.onTrace = opts.onTrace || null;
    this.markers = [];
    this.trace = null; // { fnIndex, x }
    this.canvas = h("canvas", { class: "graph-canvas", role: "img", "aria-label": opts.label || "Graph" });
    this.readout = h("div", { class: "graph-readout", hidden: true });
    this.el = h("div", { class: "graph-wrap", style: { height: opts.height || "100%" } }, this.canvas, this.readout);
    this.compiled = [];
    this.setupInput();
    this.ro = new ResizeObserver(() => this.draw());
    this.ro.observe(this.el);
  }

  get win() { return this.scene.window; }

  // ---------- coordinate transforms ----------
  get size() { const r = this.el.getBoundingClientRect(); return { w: Math.max(r.width, 10), h: Math.max(r.height, 10) }; }
  px(x) { const { w } = this.size; return ((x - this.win.xmin) / (this.win.xmax - this.win.xmin)) * w; }
  py(y) { const { h: H } = this.size; return H - ((y - this.win.ymin) / (this.win.ymax - this.win.ymin)) * H; }
  wx(px) { const { w } = this.size; return this.win.xmin + (px / w) * (this.win.xmax - this.win.xmin); }
  wy(py) { const { h: H } = this.size; return this.win.ymin + ((H - py) / H) * (this.win.ymax - this.win.ymin); }

  /** Recompile function entries (call when the scene's functions change). */
  compile() {
    const fns = this.scene.functions || [];
    this.compiled = fns.map((f, i) => {
      if (!f.expr || !f.expr.trim()) return null;
      try {
        const c = classifyEntry(f.expr, this.core);
        if (c.kind === "points") return { ...c, index: i, f };
        const fn = this.core.engine.compileFunction(c.body, "x");
        return { ...c, fn, index: i, f };
      } catch (e) {
        return { kind: "error", error: e.message, index: i, f };
      }
    });
    return this.compiled;
  }

  // ---------- drawing ----------
  draw() {
    const { w, h: H } = this.size;
    const dpr = window.devicePixelRatio || 1;
    if (this.canvas.width !== Math.round(w * dpr) || this.canvas.height !== Math.round(H * dpr)) {
      this.canvas.width = Math.round(w * dpr); this.canvas.height = Math.round(H * dpr);
    }
    const ctx = this.canvas.getContext("2d");
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const css = getComputedStyle(document.documentElement);
    this.colors = {
      bg: css.getPropertyValue("--graph-bg").trim() || "#fff",
      grid: css.getPropertyValue("--graph-grid").trim() || "#eee",
      axis: css.getPropertyValue("--graph-axis").trim() || "#444",
      text: css.getPropertyValue("--graph-text").trim() || "#444",
    };
    ctx.fillStyle = this.colors.bg;
    ctx.fillRect(0, 0, w, H);
    this.drawGrid(ctx, w, H);
    for (const layer of this.scene.layers || []) {
      if (layer.enabled === false) continue;
      try { this.drawLayer(ctx, layer, w, H); } catch (e) { console.warn("layer", layer.type, e); }
    }
    for (const c of this.compiled) {
      if (!c || c.kind === "error" || !c.f.enabled) continue;
      try { this.drawEntry(ctx, c, w, H); } catch (e) { console.warn(e); }
    }
    this.drawMarkers(ctx);
    this.drawTrace(ctx);
  }

  niceStep(range, pixels, target = 70) {
    const raw = (range / pixels) * target;
    const p = Math.pow(10, Math.floor(Math.log10(raw)));
    const m = raw / p;
    return (m < 1.5 ? 1 : m < 3.5 ? 2 : m < 7.5 ? 5 : 10) * p;
  }

  drawGrid(ctx, w, H) {
    const { xmin, xmax, ymin, ymax } = this.win;
    const sx = this.niceStep(xmax - xmin, w), sy = this.niceStep(ymax - ymin, H, 50);
    ctx.lineWidth = 1;
    ctx.strokeStyle = this.colors.grid;
    ctx.beginPath();
    for (let x = Math.ceil(xmin / sx) * sx; x <= xmax; x += sx) { const p = Math.round(this.px(x)) + 0.5; ctx.moveTo(p, 0); ctx.lineTo(p, H); }
    for (let y = Math.ceil(ymin / sy) * sy; y <= ymax; y += sy) { const p = Math.round(this.py(y)) + 0.5; ctx.moveTo(0, p); ctx.lineTo(w, p); }
    ctx.stroke();
    // Axes
    ctx.strokeStyle = this.colors.axis;
    ctx.beginPath();
    const ax = Math.round(this.py(0)) + 0.5, ay = Math.round(this.px(0)) + 0.5;
    if (ymin <= 0 && ymax >= 0) { ctx.moveTo(0, ax); ctx.lineTo(w, ax); }
    if (xmin <= 0 && xmax >= 0) { ctx.moveTo(ay, 0); ctx.lineTo(ay, H); }
    ctx.stroke();
    // Labels
    ctx.fillStyle = this.colors.text;
    ctx.font = "11px system-ui, sans-serif";
    const lab = (v) => formatNumber(+v.toPrecision(6));
    const yLab = Math.min(Math.max(ax + 3, 2), H - 14);
    ctx.textAlign = "center"; ctx.textBaseline = "top";
    for (let x = Math.ceil(xmin / sx) * sx; x <= xmax; x += sx) {
      if (Math.abs(x) < sx / 2) continue;
      ctx.fillText(lab(x), this.px(x), yLab);
    }
    const xLab = Math.min(Math.max(ay + 4, 2), w - 40);
    ctx.textAlign = "left"; ctx.textBaseline = "middle";
    for (let y = Math.ceil(ymin / sy) * sy; y <= ymax; y += sy) {
      if (Math.abs(y) < sy / 2) continue;
      ctx.fillText(lab(y), xLab, this.py(y));
    }
  }

  /** Sample a function across the screen and stroke it, breaking at gaps and jumps. */
  strokeFunction(ctx, fn, color, style = "solid", fill = null) {
    const { w, h: H } = this.size;
    const steps = Math.ceil(w * 1.5);
    ctx.strokeStyle = color;
    ctx.lineWidth = style === "thick" ? 4 : 2.25;
    ctx.setLineDash(style === "dashed" ? [7, 5] : style === "dotted" ? [2, 4] : []);
    ctx.beginPath();
    let drawing = false, prevY = null;
    const pts = [];
    for (let i = 0; i <= steps; i++) {
      const x = this.wx((i / steps) * w);
      let y;
      try { y = fn(x); } catch { y = NaN; }
      pts.push([i / steps * w, y]);
      if (!Number.isFinite(y)) { drawing = false; prevY = null; continue; }
      const py = this.py(y);
      if (drawing && prevY !== null && Math.abs(py - prevY) > H * 2) drawing = false; // asymptote
      const cy = Math.max(-H, Math.min(2 * H, py));
      if (!drawing) { ctx.moveTo((i / steps) * w, cy); drawing = true; } else ctx.lineTo((i / steps) * w, cy);
      prevY = py;
    }
    ctx.stroke();
    ctx.setLineDash([]);
    if (fill) this.fillRelation(ctx, pts, fill, color);
  }

  fillRelation(ctx, pts, op, color) {
    const { h: H } = this.size;
    ctx.save();
    ctx.globalAlpha = 0.18;
    ctx.fillStyle = color;
    const above = op === ">" || op === ">=";
    const dx = pts.length > 1 ? pts[1][0] - pts[0][0] : 1;
    for (const [x, y] of pts) {
      if (!Number.isFinite(y)) continue;
      const py = Math.max(0, Math.min(H, this.py(y)));
      if (above) ctx.fillRect(x, 0, dx + 0.5, py); else ctx.fillRect(x, py, dx + 0.5, H - py);
    }
    ctx.restore();
  }

  drawEntry(ctx, c, w, H) {
    const color = c.f.color;
    if (c.kind === "points") {
      const xs = this.core.lists.get(c.xs), ys = this.core.lists.get(c.ys);
      this.drawPoints(ctx, xs, ys, color, "dot");
      return;
    }
    if (c.kind === "inequality") {
      const style = c.op === "<" || c.op === ">" ? "dashed" : (c.f.style || "solid");
      this.strokeFunction(ctx, c.fn, color, style, c.op);
      return;
    }
    this.strokeFunction(ctx, c.fn, color, c.f.style);
  }

  drawPoints(ctx, xs, ys, color, mark = "dot", connect = false) {
    const n = Math.min(xs.length, ys.length);
    ctx.fillStyle = color; ctx.strokeStyle = color; ctx.lineWidth = 1.5;
    if (connect) {
      ctx.beginPath();
      for (let i = 0; i < n; i++) { const X = this.px(xs[i]), Y = this.py(ys[i]); i ? ctx.lineTo(X, Y) : ctx.moveTo(X, Y); }
      ctx.stroke();
    }
    for (let i = 0; i < n; i++) {
      if (!Number.isFinite(xs[i]) || !Number.isFinite(ys[i])) continue;
      const X = this.px(xs[i]), Y = this.py(ys[i]);
      ctx.beginPath();
      if (mark === "square") ctx.rect(X - 3.5, Y - 3.5, 7, 7);
      else if (mark === "cross") { ctx.moveTo(X - 4, Y - 4); ctx.lineTo(X + 4, Y + 4); ctx.moveTo(X + 4, Y - 4); ctx.lineTo(X - 4, Y + 4); ctx.stroke(); continue; }
      else ctx.arc(X, Y, 3.8, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  drawLayer(ctx, L, w, H) {
    const color = L.color || "#2563eb";
    switch (L.type) {
      case "points": this.drawPoints(ctx, L.xs, L.ys, color, L.mark, L.connect); break;
      case "line": {
        const fn = L.expression ? this.core.engine.compileFunction(L.expression, "x") : null;
        if (fn) this.strokeFunction(ctx, fn, color, L.style || "solid");
        break;
      }
      case "hline": {
        ctx.strokeStyle = color; ctx.lineWidth = 1.5; ctx.setLineDash([5, 4]);
        ctx.beginPath(); ctx.moveTo(0, this.py(L.y)); ctx.lineTo(w, this.py(L.y)); ctx.stroke(); ctx.setLineDash([]);
        break;
      }
      case "histogram": {
        for (const b of L.bins) {
          const x0 = this.px(b.low), x1 = this.px(b.high), y0 = this.py(0), y1 = this.py(b.count);
          ctx.fillStyle = color + "55"; ctx.strokeStyle = color; ctx.lineWidth = 1.5;
          ctx.fillRect(x0, y1, x1 - x0, y0 - y1); ctx.strokeRect(x0 + 0.5, y1 + 0.5, x1 - x0, y0 - y1);
        }
        break;
      }
      case "bars": {
        // Categorical bar chart: categories at x = 1, 2, 3 …
        ctx.font = "12px system-ui, sans-serif"; ctx.textAlign = "center"; ctx.textBaseline = "top";
        L.values.forEach((v, i) => {
          const x0 = this.px(i + 0.6), x1 = this.px(i + 1.4), y0 = this.py(0), y1 = this.py(v);
          ctx.fillStyle = (L.palette?.[i % L.palette.length] || color) + "cc";
          ctx.fillRect(x0, y1, x1 - x0, y0 - y1);
          ctx.fillStyle = this.colors.text;
          ctx.fillText(L.labels[i] ?? String(i + 1), (x0 + x1) / 2, Math.min(y0 + 4, H - 14));
        });
        break;
      }
      case "box": this.drawBox(ctx, L, color); break;
      case "dot": {
        const counts = new Map();
        ctx.fillStyle = color;
        const unit = (this.win.ymax - this.win.ymin) / Math.max(H, 1) * 12;
        for (const v of L.values) {
          const k = +v.toPrecision(10);
          const c = counts.get(k) || 0; counts.set(k, c + 1);
          ctx.beginPath(); ctx.arc(this.px(v), this.py((L.base ?? 0) + unit * (c + 0.6)), 5, 0, Math.PI * 2); ctx.fill();
        }
        break;
      }
      case "normalCurve": {
        const { mu, sigma, scale = 1 } = L;
        const fn = (x) => (scale * Math.exp(-0.5 * ((x - mu) / sigma) ** 2)) / (sigma * Math.sqrt(2 * Math.PI));
        this.strokeFunction(ctx, fn, color, "solid");
        break;
      }
      case "shade": this.drawShade(ctx, L, w, H); break;
      default: break;
    }
  }

  drawBox(ctx, L, color) {
    const s = L.stats;
    const yc = L.y ?? 1, hh = (L.height ?? 0.6) / 2;
    const Y0 = this.py(yc - hh), Y1 = this.py(yc + hh), Ym = this.py(yc);
    ctx.strokeStyle = color; ctx.fillStyle = color + "33"; ctx.lineWidth = 2;
    const lo = L.modified ? s.whiskerLow : s.min, hi = L.modified ? s.whiskerHigh : s.max;
    ctx.fillRect(this.px(s.q1), Y1, this.px(s.q3) - this.px(s.q1), Y0 - Y1);
    ctx.strokeRect(this.px(s.q1), Y1, this.px(s.q3) - this.px(s.q1), Y0 - Y1);
    ctx.beginPath();
    ctx.moveTo(this.px(s.median), Y0); ctx.lineTo(this.px(s.median), Y1);
    ctx.moveTo(this.px(lo), Ym); ctx.lineTo(this.px(s.q1), Ym);
    ctx.moveTo(this.px(s.q3), Ym); ctx.lineTo(this.px(hi), Ym);
    ctx.moveTo(this.px(lo), Ym - 6); ctx.lineTo(this.px(lo), Ym + 6);
    ctx.moveTo(this.px(hi), Ym - 6); ctx.lineTo(this.px(hi), Ym + 6);
    ctx.stroke();
    if (L.modified) { ctx.fillStyle = color; for (const o of s.outliers) { ctx.beginPath(); ctx.arc(this.px(o), Ym, 4, 0, Math.PI * 2); ctx.fill(); } }
    if (L.label) { ctx.fillStyle = this.colors.text; ctx.font = "12px system-ui, sans-serif"; ctx.textAlign = "left"; ctx.textBaseline = "bottom"; ctx.fillText(L.label, this.px(s.q1), Y1 - 3); }
  }

  drawShade(ctx, L, w, H) {
    const d = DISTRIBUTIONS[L.dist];
    if (!d) return;
    const color = L.color || "#2563eb";
    if (d.discrete) {
      const [a, b] = d.support(L.params);
      const inRegion = (k) => (L.regions || []).some(([lo, hi]) => k >= lo && k <= hi);
      for (let k = a; k <= b; k++) {
        const v = d.density(k, L.params);
        const x0 = this.px(k - 0.4), x1 = this.px(k + 0.4), y0 = this.py(0), y1 = this.py(v);
        ctx.fillStyle = inRegion(k) ? color : this.colors.grid;
        ctx.fillRect(x0, y1, x1 - x0, y0 - y1);
        ctx.strokeStyle = color; ctx.lineWidth = 1; ctx.strokeRect(x0, y1, x1 - x0, y0 - y1);
      }
      return;
    }
    const f = (x) => d.density(x, L.params);
    // Shaded regions
    ctx.save(); ctx.fillStyle = color; ctx.globalAlpha = 0.35;
    for (const [lo, hi] of L.regions || []) {
      const a = Math.max(lo, this.win.xmin), b = Math.min(hi, this.win.xmax);
      if (a >= b) continue;
      ctx.beginPath(); ctx.moveTo(this.px(a), this.py(0));
      const n = 200;
      for (let i = 0; i <= n; i++) { const x = a + ((b - a) * i) / n; const y = f(x); ctx.lineTo(this.px(x), this.py(Number.isFinite(y) ? Math.min(y, this.win.ymax * 2) : 0)); }
      ctx.lineTo(this.px(b), this.py(0)); ctx.closePath(); ctx.fill();
    }
    ctx.restore();
    this.strokeFunction(ctx, f, color, "solid");
    // Boundary labels
    ctx.fillStyle = this.colors.text; ctx.font = "12px system-ui, sans-serif"; ctx.textAlign = "center"; ctx.textBaseline = "top";
    for (const [lo, hi] of L.regions || []) {
      for (const v of [lo, hi]) if (Number.isFinite(v) && v >= this.win.xmin && v <= this.win.xmax) ctx.fillText(formatNumber(+v.toPrecision(4)), this.px(v), Math.min(this.py(0) + 3, H - 14));
    }
  }

  drawMarkers(ctx) {
    ctx.font = "12px system-ui, sans-serif"; ctx.textAlign = "left"; ctx.textBaseline = "bottom";
    for (const m of this.markers) {
      const X = this.px(m.x), Y = this.py(m.y);
      ctx.fillStyle = "#111827"; ctx.beginPath(); ctx.arc(X, Y, 5, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = "#facc15"; ctx.beginPath(); ctx.arc(X, Y, 3, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = this.colors.text;
      ctx.fillText(m.label || `(${formatNumber(m.x)}, ${formatNumber(m.y)})`, X + 7, Y - 4);
    }
  }

  drawTrace(ctx) {
    if (!this.trace) { this.readout.hidden = true; return; }
    const c = this.compiled[this.trace.fnIndex];
    if (!c || !c.fn) { this.readout.hidden = true; return; }
    const x = this.trace.x, y = c.fn(x);
    this.readout.hidden = false;
    this.readout.textContent = `Y${c.index + 1}:  x = ${formatNumber(x)},  y = ${Number.isFinite(y) ? formatNumber(y) : "undefined"}`;
    this.readout.style.borderColor = c.f.color;
    if (!Number.isFinite(y)) return;
    const X = this.px(x), Y = this.py(y);
    ctx.strokeStyle = c.f.color; ctx.setLineDash([3, 3]); ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(X, 0); ctx.lineTo(X, this.size.h); ctx.stroke(); ctx.setLineDash([]);
    ctx.fillStyle = c.f.color; ctx.beginPath(); ctx.arc(X, Y, 6, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "#fff"; ctx.beginPath(); ctx.arc(X, Y, 2.5, 0, Math.PI * 2); ctx.fill();
  }

  // ---------- interaction: drag to pan, wheel/pinch to zoom, trace ----------
  setupInput() {
    const pts = new Map();
    let last = null, pinch = null;
    const cv = this.canvas;
    cv.style.touchAction = "none";
    cv.addEventListener("pointerdown", (e) => {
      cv.setPointerCapture(e.pointerId);
      pts.set(e.pointerId, { x: e.offsetX, y: e.offsetY });
      last = { x: e.offsetX, y: e.offsetY };
      if (pts.size === 2) pinch = this.pinchState(pts);
      if (this.traceMode && pts.size === 1) this.traceAt(e.offsetX, e.offsetY);
    });
    cv.addEventListener("pointermove", (e) => {
      if (!pts.has(e.pointerId)) return;
      pts.set(e.pointerId, { x: e.offsetX, y: e.offsetY });
      if (pts.size === 2 && pinch) {
        const now = this.pinchState(pts);
        const k = pinch.d / Math.max(now.d, 1);
        this.zoomAt(now.cx, now.cy, k, k);
        pinch = now;
        return;
      }
      if (this.traceMode) { this.traceAt(e.offsetX, e.offsetY); return; }
      const dx = e.offsetX - last.x, dy = e.offsetY - last.y;
      last = { x: e.offsetX, y: e.offsetY };
      const { w, h: H } = this.size;
      const ux = ((this.win.xmax - this.win.xmin) / w) * dx, uy = ((this.win.ymax - this.win.ymin) / H) * dy;
      this.win.xmin -= ux; this.win.xmax -= ux; this.win.ymin += uy; this.win.ymax += uy;
      this.draw();
    });
    const end = (e) => {
      pts.delete(e.pointerId);
      if (pts.size < 2) pinch = null;
      if (pts.size === 0) this.onChange();
    };
    cv.addEventListener("pointerup", end);
    cv.addEventListener("pointercancel", end);
    cv.addEventListener("wheel", (e) => {
      e.preventDefault();
      const k = Math.exp(e.deltaY * 0.0015);
      this.zoomAt(e.offsetX, e.offsetY, k, k);
      clearTimeout(this._wheelT); this._wheelT = setTimeout(() => this.onChange(), 250);
    }, { passive: false });
  }

  pinchState(pts) {
    const [a, b] = [...pts.values()];
    return { d: Math.hypot(a.x - b.x, a.y - b.y), cx: (a.x + b.x) / 2, cy: (a.y + b.y) / 2 };
  }

  zoomAt(px, py, kx, ky) {
    const x = this.wx(px), y = this.wy(py);
    const W = this.win;
    W.xmin = x - (x - W.xmin) * kx; W.xmax = x + (W.xmax - x) * kx;
    W.ymin = y - (y - W.ymin) * ky; W.ymax = y + (W.ymax - y) * ky;
    this.draw();
  }

  zoom(k) { const { w, h: H } = this.size; this.zoomAt(w / 2, H / 2, k, k); this.onChange(); }

  traceAt(px) {
    const curves = this.compiled.filter((c) => c && c.fn && c.f.enabled);
    if (!curves.length) return;
    if (!this.trace || !this.compiled[this.trace.fnIndex]?.fn) this.trace = { fnIndex: curves[0].index, x: 0 };
    this.trace.x = this.wx(px);
    this.draw();
    this.onTrace?.(this.trace);
  }

  setTraceMode(on) {
    this.traceMode = on;
    if (!on) this.trace = null;
    else {
      const curves = this.compiled.filter((c) => c && c.fn && c.f.enabled);
      if (curves.length) this.trace = { fnIndex: curves[0].index, x: (this.win.xmin + this.win.xmax) / 2 };
    }
    this.draw();
  }

  nextTraceCurve() {
    const curves = this.compiled.filter((c) => c && c.fn && c.f.enabled);
    if (!curves.length || !this.trace) return;
    const i = curves.findIndex((c) => c.index === this.trace.fnIndex);
    this.trace.fnIndex = curves[(i + 1) % curves.length].index;
    this.draw();
  }

  destroy() { this.ro.disconnect(); }
}

/** Window that fits some x/y data with a margin. */
export function fitWindow(xs, ys, pad = 0.1) {
  const fin = (a) => a.filter(Number.isFinite);
  xs = fin(xs); ys = fin(ys);
  let xmin = Math.min(...xs), xmax = Math.max(...xs), ymin = Math.min(...ys), ymax = Math.max(...ys);
  if (!Number.isFinite(xmin)) { xmin = -10; xmax = 10; }
  if (!Number.isFinite(ymin)) { ymin = -10; ymax = 10; }
  if (xmax - xmin < 1e-9) { xmin -= 1; xmax += 1; }
  if (ymax - ymin < 1e-9) { ymin -= 1; ymax += 1; }
  const dx = (xmax - xmin) * pad, dy = (ymax - ymin) * pad;
  return { xmin: xmin - dx, xmax: xmax + dx, ymin: ymin - dy, ymax: ymax + dy };
}
