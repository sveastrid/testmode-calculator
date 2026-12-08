// Graph tab: Y1–Y10, sliders, stat-plot layers, window/zoom, trace, table and analysis tools.
import { h, clear, toast } from "../../ui/dom.js";
import { GraphView, classifyEntry, fitWindow } from "../../graph/view.js";
import { formatNumber } from "../../core/format.js";
import { zeros, extrema, intersections, slopeAt, integrate } from "../../math/numeric.js";

const STYLES = [["solid", "━"], ["thick", "▬"], ["dashed", "╍"], ["dotted", "┅"]];

export default {
  id: "graph",
  label: "Graph",
  icon: "📈",
  functions: [],
  testModeFlags: ["sliders", "analysis", "table"],

  render(container, core) {
    this.core = core;
    const scene = core.state.graph;
    const st = (core.state.tabs.graph ||= { panel: "functions", table: { start: "", step: "" } });
    const fmt = (v) => formatNumber(v, core.state.settings);

    const view = new GraphView(core, { scene, label: "Graph of your functions", onChange: () => { core.scheduleSave(); drawWindowPanel(); }, onTrace: () => {} });
    this.view = view;
    const refresh = () => { view.compile(); view.draw(); };

    // ----- toolbar -----
    const traceBtn = h("button", { class: "btn small", "aria-pressed": "false", onclick: () => { const on = !view.traceMode; view.setTraceMode(on); traceBtn.setAttribute("aria-pressed", String(on)); traceBtn.classList.toggle("primary", on); nextBtn.hidden = !on; } }, "Trace");
    const nextBtn = h("button", { class: "btn small", hidden: true, onclick: () => view.nextTraceCurve() }, "Next curve");
    const setWin = (w) => { core.graph.setWindow(w); view.draw(); drawWindowPanel(); };
    const toolbar = h("div", { class: "graph-toolbar" },
      h("button", { class: "btn small", title: "Zoom in", onclick: () => view.zoom(0.7) }, "＋"),
      h("button", { class: "btn small", title: "Zoom out", onclick: () => view.zoom(1 / 0.7) }, "－"),
      h("button", { class: "btn small", title: "x and y from −10 to 10", onclick: () => setWin({ xmin: -10, xmax: 10, ymin: -10, ymax: 10 }) }, "Standard"),
      h("button", { class: "btn small", title: "Fit y to the functions", onclick: () => zoomFit() }, "Fit"),
      h("button", { class: "btn small", title: "Fit to the data plots", onclick: () => zoomStat() }, "Stat"),
      h("button", { class: "btn small", title: "Good window for sin and cos", onclick: () => { const d = core.state.settings.angle === "DEG"; setWin({ xmin: d ? -360 : -2 * Math.PI, xmax: d ? 360 : 2 * Math.PI, ymin: -4, ymax: 4 }); } }, "Trig"),
      h("button", { class: "btn small", title: "Same scale on both axes", onclick: () => zoomSquare() }, "Square"),
      traceBtn, nextBtn);

    const zoomFit = () => {
      const W = scene.window; const ys = [];
      for (const c of view.compiled) if (c?.fn && c.f.enabled) for (let i = 0; i <= 200; i++) { const y = c.fn(W.xmin + ((W.xmax - W.xmin) * i) / 200); if (Number.isFinite(y)) ys.push(y); }
      if (!ys.length) { toast("Nothing to fit: enter a function first", "warn"); return; }
      ys.sort((a, b) => a - b);
      const lo = ys[Math.floor(ys.length * 0.02)], hi = ys[Math.floor(ys.length * 0.98)];
      const pad = (hi - lo || 2) * 0.1;
      setWin({ ymin: lo - pad, ymax: hi + pad });
    };
    const zoomStat = () => {
      const xs = [], ys = [];
      for (const l of scene.layers) {
        if (l.enabled === false) continue;
        if (l.xs) { xs.push(...l.xs); ys.push(...l.ys); }
        if (l.bins) { xs.push(l.bins[0].low, l.bins.at(-1).high); ys.push(0, ...l.bins.map((b) => b.count)); }
        if (l.stats) { xs.push(l.stats.min, l.stats.max); ys.push(0, (l.y ?? 1) + 1); }
      }
      for (const c of view.compiled) if (c?.kind === "points") { xs.push(...core.lists.get(c.xs)); ys.push(...core.lists.get(c.ys)); }
      if (!xs.length) { toast("No data plots to fit", "warn"); return; }
      setWin(fitWindow(xs, ys));
    };
    const zoomSquare = () => {
      const W = scene.window, { w, h: H } = view.size;
      const ppx = (W.xmax - W.xmin) / w, cy = (W.ymin + W.ymax) / 2;
      setWin({ ymin: cy - (ppx * H) / 2, ymax: cy + (ppx * H) / 2 });
    };

    // ----- side panel -----
    const sideBody = h("div", { class: "graph-side-body" });
    const panels = [["functions", "Functions"], ["window", "Window"], ["table", "Table"], ["analyze", "Analyze"]];
    const sub = h("div", { class: "sub-tabs", role: "group" }, panels.map(([id, label]) => h("button", { type: "button", "data-id": id, onclick: () => showPanel(id) }, label)));
    const showPanel = (id) => {
      st.panel = id;
      [...sub.children].forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.id === id)));
      clear(sideBody);
      ({ functions: drawFunctions, window: drawWindowPanel, table: drawTable, analyze: drawAnalyze })[id]();
      core.scheduleSave();
    };

    // Functions panel: Y1–Y10, sliders, layers
    const drawFunctions = () => {
      if (st.panel !== "functions") return;
      clear(sideBody);
      sideBody.append(h("p", { class: "small muted" }, "Type y = … in terms of x. Also: inequalities like y < 2x + 1, points from lists like (L1, L2), and piecewise functions like x < 0 ? −x : x^2."));
      scene.functions.forEach((f, i) => {
        const err = h("div", { class: "yerr", hidden: true });
        const input = h("input", { class: "yexpr", type: "text", value: f.expr, placeholder: i === 0 ? "e.g. x^2 − 3" : "", "aria-label": `Y${i + 1}`, autocomplete: "off", spellcheck: "false" });
        const check = () => {
          err.hidden = true; input.classList.remove("bad");
          if (!f.expr.trim()) return;
          try { const c = classifyEntry(f.expr, core); if (c.kind !== "points") core.engine.parse(c.body); }
          catch (e) { err.hidden = false; err.textContent = e.message; input.classList.add("bad"); }
        };
        input.addEventListener("input", () => { f.expr = input.value; check(); refresh(); updateSliders(); core.scheduleSave(); });
        check();
        sideBody.append(h("div", { class: "yrow" },
          h("label", { class: "ylabel" }, h("input", { type: "checkbox", checked: f.enabled, "aria-label": `Show Y${i + 1}`, onchange: (e) => { f.enabled = e.target.checked; refresh(); core.scheduleSave(); } }), `Y${i + 1}`),
          input,
          h("div", { class: "yopts" },
            h("input", { type: "color", class: "color-dot", value: f.color, "aria-label": `Colour of Y${i + 1}`, oninput: (e) => { f.color = e.target.value; refresh(); core.scheduleSave(); } }),
            h("select", { class: "style-sel", "aria-label": `Line style of Y${i + 1}`, onchange: (e) => { f.style = e.target.value; refresh(); core.scheduleSave(); } },
              STYLES.map(([v, t]) => h("option", { value: v, selected: (f.style || "solid") === v }, t)))),
          err));
      });
      sideBody.append(sliderBox);
      updateSliders();
      // Layers from the Statistics tab
      sideBody.append(h("h4", {}, "Plots and shading from Statistics"));
      if (!scene.layers.length) sideBody.append(h("p", { class: "small muted" }, "None yet. Use “Open in Graph tab” on a Statistics result to add one."));
      scene.layers.forEach((l) => sideBody.append(h("div", { class: "layer-row" },
        h("input", { type: "checkbox", checked: l.enabled !== false, "aria-label": "Show layer", onchange: (e) => { l.enabled = e.target.checked; refresh(); core.scheduleSave(); } }),
        h("span", { class: "swatch", style: { background: l.color || "#2563eb" } }),
        h("span", {}, l.label || layerName(l)),
        h("button", { class: "icon-btn small", "aria-label": "Remove", onclick: () => { core.graph.removeLayer(l.id); drawFunctions(); refresh(); } }, "✕"))));
      if (scene.layers.length) sideBody.append(h("button", { class: "btn small", onclick: () => { scene.layers = []; core.emit("graph"); drawFunctions(); refresh(); } }, "Remove all plots"));
    };

    // Sliders: any free letter in an equation gets a slider.
    const sliderBox = h("div", {});
    const updateSliders = () => {
      clear(sliderBox);
      if (!core.policy.featureAllowed("sliders")) return;
      const names = new Set();
      for (const f of scene.functions) {
        if (!f.expr.trim() || !f.enabled) continue;
        try {
          const c = classifyEntry(f.expr, core);
          if (c.kind === "points") continue;
          for (const n of core.engine.freeSymbols(c.body, ["x"])) names.add(n);
        } catch { /* skip */ }
      }
      for (const n of names) if (!scene.sliders[n]) scene.sliders[n] = { value: 1, min: -10, max: 10, step: 0.1 };
      if (!names.size) return;
      sliderBox.append(h("h4", {}, "Sliders"));
      for (const n of names) {
        const s = scene.sliders[n];
        const out = h("output", {}, fmt(s.value));
        const range = h("input", { type: "range", min: s.min, max: s.max, step: s.step, value: s.value, "aria-label": `Slider ${n}`,
          oninput: (e) => { s.value = +e.target.value; out.textContent = fmt(s.value); refresh(); core.scheduleSave(); } });
        const lim = (key) => h("input", { type: "text", value: s[key], "aria-label": `${n} ${key}`, onchange: (e) => { const v = +e.target.value; if (Number.isFinite(v)) { s[key] = v; updateSliders(); core.scheduleSave(); } } });
        sliderBox.append(h("div", { class: "slider-row" }, h("strong", {}, n), range, out,
          h("div", { class: "slider-limits" }, "min", lim("min"), "max", lim("max"), "step", lim("step"))));
      }
    };

    // Window panel
    const drawWindowPanel = () => {
      if (st.panel !== "window") return;
      clear(sideBody);
      const W = scene.window;
      const fld = (key, label) => h("label", {}, label, h("input", { type: "text", inputmode: "decimal", value: +(+W[key]).toPrecision(8), onchange: (e) => {
        try { const v = core.engine.evaluate(e.target.value); if (typeof v !== "number") throw new Error("must be a number"); W[key] = v; if (W.xmin >= W.xmax || W.ymin >= W.ymax) throw new Error("min must be less than max"); view.draw(); core.scheduleSave(); }
        catch (err) { toast(err.message, "warn"); }
      } }));
      sideBody.append(h("div", { class: "win-grid" }, fld("xmin", "Xmin"), fld("xmax", "Xmax"), fld("ymin", "Ymin"), fld("ymax", "Ymax"), fld("xscl", "Xscl (not used for grid)"), fld("yscl", "Yscl (not used for grid)")),
        h("p", { class: "small muted" }, "Drag the graph to move it. Scroll or pinch to zoom. Grid lines are spaced automatically."));
    };

    // Table panel
    const drawTable = () => {
      if (!core.policy.featureAllowed("table")) { sideBody.append(h("p", {}, "The table is turned off for this test.")); return; }
      const active = view.compile().filter((c) => c?.fn && c.f.enabled);
      const startIn = h("input", { type: "text", value: st.table.start, placeholder: "auto", "aria-label": "Table start" });
      const stepIn = h("input", { type: "text", value: st.table.step, placeholder: "auto", "aria-label": "Table step" });
      const out = h("div", {});
      const build = () => {
        st.table.start = startIn.value; st.table.step = stepIn.value; core.scheduleSave();
        clear(out);
        if (!active.length) { out.append(h("p", { class: "muted" }, "Enter a function on the Functions panel first.")); return; }
        try {
          const W = scene.window;
          const step = stepIn.value.trim() ? core.engine.evaluate(stepIn.value) : +(((W.xmax - W.xmin) / 20).toPrecision(1));
          const start = startIn.value.trim() ? core.engine.evaluate(startIn.value) : Math.ceil(W.xmin / step) * step;
          if (!(step > 0)) throw new Error("Step must be positive");
          const rows = Array.from({ length: 41 }, (_, i) => +(start + i * step).toPrecision(12));
          out.append(h("div", { class: "table-scroll" }, h("table", { class: "grid-table" },
            h("thead", {}, h("tr", {}, h("th", {}, "x"), active.map((c) => h("th", { style: { color: c.f.color } }, `Y${c.index + 1}`)))),
            h("tbody", {}, rows.map((x) => h("tr", {}, h("td", {}, fmt(x)), active.map((c) => { let y; try { y = c.fn(x); } catch { y = NaN; } return h("td", {}, Number.isFinite(y) ? fmt(y) : "—"); })))))));
        } catch (e) { out.append(h("div", { class: "error-box" }, e.message)); }
      };
      sideBody.append(h("div", { class: "win-grid" }, h("label", {}, "Start x", startIn), h("label", {}, "Step", stepIn)),
        h("div", { class: "form-actions" }, h("button", { class: "btn primary small", onclick: build }, "Make table")), out);
      build();
    };

    // Analyze panel
    const drawAnalyze = () => {
      if (!core.policy.featureAllowed("analysis")) { sideBody.append(h("p", {}, "Analysis tools are turned off for this test.")); return; }
      const curves = view.compile().filter((c) => c?.fn && c.f.enabled);
      if (!curves.length) { sideBody.append(h("p", { class: "muted" }, "Enter a function on the Functions panel first.")); return; }
      const opt = (sel) => curves.map((c) => h("option", { value: c.index, selected: c.index === sel }, `Y${c.index + 1}: ${c.f.expr}`));
      const f1 = h("select", { "aria-label": "Function" }, opt(curves[0].index));
      const f2 = h("select", { "aria-label": "Second function" }, opt(curves[1]?.index ?? curves[0].index));
      const tool = h("select", { "aria-label": "Tool" },
        [["zero", "Zeros (x-intercepts)"], ["min", "Minimum"], ["max", "Maximum"], ["intersect", "Intersection of two curves"], ["value", "Value at x"], ["slope", "Slope at x (dy/dx)"], ["area", "Area under the curve ∫"]]
          .map(([v, t]) => h("option", { value: v }, t)));
      const W = scene.window;
      const a = h("input", { type: "text", value: +W.xmin.toPrecision(6), "aria-label": "Left bound" });
      const b = h("input", { type: "text", value: +W.xmax.toPrecision(6), "aria-label": "Right bound" });
      const xIn = h("input", { type: "text", value: "0", "aria-label": "x value" });
      const second = h("label", { class: "field" }, "Second curve", f2);
      const bounds = h("div", { class: "win-grid" }, h("label", {}, "Left bound", a), h("label", {}, "Right bound", b));
      const xBox = h("label", { class: "field" }, "x", xIn);
      const out = h("div", { class: "analysis-out" });
      const sync = () => { const t = tool.value; second.hidden = t !== "intersect"; xBox.hidden = !["value", "slope"].includes(t); bounds.hidden = ["value", "slope"].includes(t); };
      tool.addEventListener("change", sync); sync();
      const run = () => {
        clear(out); view.markers = [];
        try {
          const c = view.compiled[+f1.value]; const fn = c.fn;
          const num = (el) => { const v = core.engine.evaluate(el.value); if (typeof v !== "number") throw new Error("Bounds must be numbers"); return v; };
          let found = [];
          const t = tool.value;
          if (t === "value" || t === "slope") {
            const x = num(xIn), y = fn(x);
            if (t === "value") { found = [{ x, y }]; out.append(h("p", {}, `Y${c.index + 1}(${fmt(x)}) = `, h("strong", {}, Number.isFinite(y) ? fmt(y) : "undefined"))); }
            else { const m = slopeAt(fn, x); found = [{ x, y }]; out.append(h("p", {}, `Slope at x = ${fmt(x)}: `, h("strong", {}, fmt(m)), h("span", { class: "small muted" }, " (numerical estimate)"))); }
          } else {
            const lo = num(a), hi = num(b);
            if (!(lo < hi)) throw new Error("Left bound must be less than right bound");
            if (t === "zero") found = zeros(fn, lo, hi).map((x) => ({ x, y: 0 }));
            else if (t === "min" || t === "max") {
              found = extrema(fn, lo, hi, t);
              if (!found.length) { // check the end points
                const ends = [{ x: lo, y: fn(lo) }, { x: hi, y: fn(hi) }].filter((p) => Number.isFinite(p.y));
                if (ends.length) found = [ends.reduce((p, q) => ((t === "min" ? q.y < p.y : q.y > p.y) ? q : p))];
                out.append(h("p", { class: "small muted" }, "No turning point inside the bounds; showing the end point."));
              }
            } else if (t === "intersect") {
              const g = view.compiled[+f2.value];
              if (g.index === c.index) throw new Error("Choose two different curves");
              found = intersections(fn, g.fn, lo, hi);
            } else if (t === "area") {
              const A = integrate(fn, lo, hi);
              out.append(h("p", {}, `∫ from ${fmt(lo)} to ${fmt(hi)} of Y${c.index + 1} dx = `, h("strong", {}, fmt(A)), h("span", { class: "small muted" }, " (numerical; area below the x-axis counts as negative)")));
            }
            if (t !== "area") {
              if (!found.length) out.append(h("p", {}, "None found between the bounds. Try zooming out or changing the bounds."));
              else out.append(h("ul", {}, found.map((p) => h("li", {}, `x = ${fmt(p.x)},  y = ${fmt(p.y)}`))));
            }
          }
          view.markers = found.slice(0, 20).map((p) => ({ x: p.x, y: p.y }));
          view.draw();
        } catch (e) { out.append(h("div", { class: "error-box" }, e.message)); }
      };
      sideBody.append(
        h("label", { class: "field" }, "Tool", tool),
        h("label", { class: "field" }, "Curve", f1), second, bounds, xBox,
        h("div", { class: "form-actions" }, h("button", { class: "btn primary small", onclick: run }, "Find"), h("button", { class: "btn small", onclick: () => { view.markers = []; clear(out); view.draw(); } }, "Clear marks")),
        out,
        h("p", { class: "small muted" }, "Results are found numerically inside the bounds (the current window by default)."));
    };

    container.append(h("div", { class: "graph" },
      h("aside", { class: "graph-side" }, sub, sideBody),
      h("div", { class: "graph-main" }, toolbar, view.el)));

    core.on("graph", () => { view.compile(); view.draw(); if (st.panel === "functions" && !sideBody.contains(document.activeElement)) drawFunctions(); });
    core.on("lists", refresh);
    core.on("vars", refresh);
    core.on("settings", refresh);
    showPanel(st.panel || "functions");
    refresh();
  },

  onShow() { this.view?.compile(); requestAnimationFrame(() => this.view?.draw()); },
  saveState() { return this.core?.state.tabs.graph; },
  loadState() {},
};

function layerName(l) {
  return { points: "Points", histogram: "Histogram", box: "Boxplot", dot: "Dotplot", shade: "Shaded distribution", normalCurve: "Normal curve", line: "Line", hline: "Horizontal line", bars: "Bar chart" }[l.type] || l.type;
}
