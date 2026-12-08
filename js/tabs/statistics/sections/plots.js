// Plots: all drawn by the graph engine (zoom and pan work), plus stem-and-leaf (text) and pie chart.
import { h, clear } from "../../../ui/dom.js";
import { Form, fmt, miniGraph, fitWindow } from "../../../ui/form.js";
import { oneVar, frequencyTable, stemAndLeaf, expand } from "../../../math/describe.js";
import { linearRegression } from "../../../math/regression.js";
import { invNorm } from "../../../math/distributions.js";

const PALETTE = ["#2563eb", "#dc2626", "#16a34a", "#9333ea", "#ea580c", "#0891b2", "#be185d", "#65a30d", "#ca8a04", "#4b5563"];
const TYPES = [
  ["histogram", "Histogram"], ["dot", "Dotplot"], ["box", "Boxplot (one or more lists)"], ["stem", "Stem-and-leaf"],
  ["scatter", "Scatterplot"], ["residual", "Residual plot (linear)"], ["qq", "Normal probability (QQ) plot"],
  ["bar", "Bar chart (categories)"], ["pie", "Pie chart (categories)"],
];

export default {
  id: "plots",
  label: "Plots",
  flag: "plots",
  render(box, core, state) {
    const holder = h("div", {});
    state.type ||= "histogram";
    const picker = h("select", { "aria-label": "Plot type", onchange: () => { state.type = picker.value; draw(); core.scheduleSave(); } },
      TYPES.map(([v, t]) => h("option", { value: v, selected: v === state.type }, t)));
    box.append(h("div", { class: "field", style: { maxWidth: "320px", marginBottom: ".6rem" } }, h("label", {}, "Plot type"), picker), holder);

    const draw = () => {
      clear(holder);
      const t = state.type;
      const fs = (state[t] ||= {});
      const f = new Form(core, { title: TYPES.find((x) => x[0] === t)[1], submitLabel: "Draw", state: fs, onSubmit: (v) => plot(core, t, v) });
      const freq = () => f.list("freq", "Frequency list (optional)", { optional: true });
      switch (t) {
        case "histogram":
          f.list("list", "Data list"); freq();
          f.number("start", "First bin starts at", "", { placeholder: "automatic" }).number("width", "Bin width", "", { placeholder: "automatic" });
          f.checkbox("normal", "Overlay a normal curve", false);
          break;
        case "dot": f.list("list", "Data list"); freq(); break;
        case "box":
          f.list("lists", "Lists (choose one or more)", { multiple: true, def: ["L1"] });
          f.checkbox("modified", "Modified boxplot (show outliers as dots)", true);
          break;
        case "stem": f.list("list", "Data list").number("leaf", "Leaf unit", "", { placeholder: "automatic", hint: "for example 1, 0.1 or 10" }); break;
        case "scatter": f.list("x", "x list", { def: "L1" }).list("y", "y list", { def: "L2" }).checkbox("line", "Overlay the regression line", false); break;
        case "residual": f.list("x", "x list", { def: "L1" }).list("y", "y list", { def: "L2" }); break;
        case "qq": f.list("list", "Data list"); break;
        case "bar": case "pie":
          f.text("labels", "Category names (comma separated)", "Red, Blue, Green, Other").numbers("counts", "Counts (comma separated)", "12, 8, 5, 3");
          break;
      }
      // Optional fields may be left blank.
      const origRead = f.read.bind(f);
      f.read = (field) => (["start", "width", "leaf"].includes(field.key) && !String(field.input.value).trim() ? undefined : origRead(field));
      holder.append(f.el);
    };
    draw();
  },
};

function data(core, v) {
  return expand(core.lists.numbers(v.list), v.freq ? core.lists.numbers(v.freq) : null);
}

function plot(core, type, v) {
  switch (type) {
    case "histogram": {
      const x = data(core, v);
      const st = oneVar(x);
      let width = v.width;
      if (!width) {
        const k = Math.ceil(Math.log2(x.length) + 1); // Sturges' rule
        const raw = (st.max - st.min || 1) / k;
        const p = 10 ** Math.floor(Math.log10(raw));
        width = [1, 2, 2.5, 5, 10].map((m) => m * p).find((w) => w >= raw) || raw;
      }
      const start = v.start ?? Math.floor(st.min / width) * width;
      const t = frequencyTable(x, start, width);
      const layers = [{ id: "plot-hist", type: "histogram", bins: t.rows, color: "#2563eb", label: `Histogram of ${v.list}` }];
      let ymax = Math.max(...t.rows.map((r) => r.count));
      if (v.normal) {
        layers.push({ id: "plot-normal", type: "normalCurve", mu: st.mean, sigma: st.sx, scale: x.length * width, color: "#dc2626", label: "Normal curve" });
        ymax = Math.max(ymax, (x.length * width) / (st.sx * Math.sqrt(2 * Math.PI)));
      }
      return h("div", {}, h("p", { class: "small muted" }, `Bins start at ${fmt(core, start)} with width ${fmt(core, width)}. Each bin includes its left edge.`),
        miniGraph(core, layers, fitWindow([start, t.rows.at(-1).high], [0, ymax], 0.08), { height: "300px" }));
    }
    case "dot": {
      const x = data(core, v);
      const counts = new Map(); x.forEach((a) => counts.set(a, (counts.get(a) || 0) + 1));
      const top = Math.max(...counts.values());
      return miniGraph(core, [{ id: "plot-dot", type: "dot", values: x, color: "#2563eb", label: `Dotplot of ${v.list}` }],
        { ...fitWindow(x, [0, 1], 0.08), ymin: -0.15, ymax: Math.max(1, top * 0.05 + 0.3) }, { height: "260px" });
    }
    case "box": {
      const names = v.lists?.length ? v.lists : ["L1"];
      const all = [];
      const layers = names.map((n, i) => {
        const x = core.lists.numbers(n); all.push(...x);
        return { id: `plot-box-${n}`, type: "box", stats: oneVar(x, null, core.state.settings.quartile), modified: v.modified, y: names.length - i, height: 0.6, color: PALETTE[i % PALETTE.length], label: n };
      });
      const st = oneVar(all);
      return h("div", {},
        miniGraph(core, layers, { ...fitWindow([st.min, st.max], [0, 1], 0.1), ymin: 0.2, ymax: names.length + 0.8 }, { height: `${Math.max(200, 90 * names.length)}px` }),
        h("p", { class: "small muted" }, names.map((n) => { const s = layers.find((l) => l.label === n).stats; return `${n}: min ${fmt(core, s.min)}, Q1 ${fmt(core, s.q1)}, median ${fmt(core, s.median)}, Q3 ${fmt(core, s.q3)}, max ${fmt(core, s.max)}${s.outliers.length ? `; outliers ${s.outliers.map((o) => fmt(core, o)).join(", ")}` : ""}`; }).join(" · ")));
    }
    case "stem": {
      const s = stemAndLeaf(core.lists.numbers(v.list), v.leaf);
      return h("div", { class: "stem" },
        s.rows.map((r) => h("div", {}, h("span", { style: { display: "inline-block", minWidth: "3ch", textAlign: "right" } }, r.stem), h("span", { class: "bar" }, "|"), r.leaves.join(" "))),
        h("p", { class: "small muted" }, `Key: ${s.key}. Leaf unit = ${fmt(core, s.leafUnit)}.`));
    }
    case "scatter": {
      const xs = core.lists.numbers(v.x), ys = core.lists.numbers(v.y);
      const layers = [{ id: "plot-scatter", type: "points", xs, ys, color: "#2563eb", label: `Scatterplot ${v.x}, ${v.y}` }];
      let note = null;
      if (v.line) { const r = linearRegression(xs, ys); layers.push({ id: "plot-regline", type: "line", expression: r.expression, color: "#dc2626", label: r.equation }); note = h("p", {}, r.equation, `   (r = ${fmt(core, r.r)})`); }
      return h("div", {}, note, miniGraph(core, layers, fitWindow(xs, ys), { height: "300px" }));
    }
    case "residual": {
      const xs = core.lists.numbers(v.x), ys = core.lists.numbers(v.y);
      const r = linearRegression(xs, ys);
      return miniGraph(core, [{ id: "plot-resid", type: "points", xs, ys: r.residuals, color: "#9333ea", label: "Residuals" }, { id: "plot-resid0", type: "hline", y: 0, color: "#6b7280" }],
        fitWindow(xs, r.residuals.concat(0)), { height: "280px" });
    }
    case "qq": {
      const x = core.lists.numbers(v.list).slice().sort((a, b) => a - b);
      const n = x.length;
      const z = x.map((_, i) => invNorm((i + 1 - 0.375) / (n + 0.25)));
      const st = oneVar(x);
      return h("div", {}, h("p", { class: "small muted" }, "Data on the x-axis, normal scores (z) on the y-axis. Points close to a straight line suggest the data are roughly normal."),
        miniGraph(core, [{ id: "plot-qq", type: "points", xs: x, ys: z, color: "#2563eb", label: `Normal probability plot of ${v.list}` },
          { id: "plot-qq-line", type: "line", expression: `(x - ${st.mean}) / ${st.sx}`, color: "#9ca3af", style: "dashed" }], fitWindow(x, z), { height: "300px" }));
    }
    case "bar": case "pie": {
      const labels = v.labels.split(",").map((s) => s.trim()).filter(Boolean);
      const counts = v.counts;
      if (labels.length !== counts.length) throw new Error(`There are ${labels.length} names but ${counts.length} counts`);
      if (counts.some((c) => c < 0)) throw new Error("Counts can't be negative");
      if (type === "bar") {
        return miniGraph(core, [{ id: "plot-bar", type: "bars", labels, values: counts, palette: PALETTE, color: "#2563eb", label: "Bar chart" }],
          { xmin: 0.3, xmax: labels.length + 0.7, ymin: -Math.max(...counts) * 0.12, ymax: Math.max(...counts) * 1.12 }, { height: "280px" });
      }
      return pieChart(core, labels, counts);
    }
  }
  return null;
}

function pieChart(core, labels, counts) {
  const total = counts.reduce((s, c) => s + c, 0);
  if (!(total > 0)) throw new Error("The counts add up to 0");
  const size = 240;
  const canvas = h("canvas", { width: size * 2, height: size * 2, style: { width: `${size}px`, height: `${size}px` }, role: "img", "aria-label": "Pie chart" });
  const ctx = canvas.getContext("2d");
  ctx.scale(2, 2);
  let a0 = -Math.PI / 2;
  counts.forEach((c, i) => {
    const a1 = a0 + (c / total) * Math.PI * 2;
    ctx.beginPath(); ctx.moveTo(size / 2, size / 2); ctx.arc(size / 2, size / 2, size / 2 - 4, a0, a1); ctx.closePath();
    ctx.fillStyle = PALETTE[i % PALETTE.length]; ctx.fill();
    ctx.strokeStyle = "#fff"; ctx.lineWidth = 2; ctx.stroke();
    a0 = a1;
  });
  return h("div", { class: "pie-wrap" }, canvas,
    h("ul", { class: "legend" }, labels.map((l, i) => h("li", {}, h("span", { class: "swatch", style: { background: PALETTE[i % PALETTE.length] } }),
      `${l}: ${fmt(core, counts[i])} (${fmt(core, (100 * counts[i]) / total, 1)}%)`))));
}
