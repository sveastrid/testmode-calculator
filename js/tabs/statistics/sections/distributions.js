// Distributions: probabilities written as inequalities, densities, inverses,
// a shaded graph, and the sampling-distribution helper.
import { h, clear } from "../../../ui/dom.js";
import { Form, resultTable, gridTable, fmt, miniGraph, shadeWindow } from "../../../ui/form.js";
import { subMenu } from "../common.js";
import { DISTRIBUTIONS, probability, discreteRange } from "../../../math/distributions.js";
import { samplingMean, samplingProp } from "../../../math/inference.js";

const OPS = [["between", "P(a ≤ X ≤ b)"], ["le", "P(X ≤ b)"], ["lt", "P(X < b)"], ["ge", "P(X ≥ a)"], ["gt", "P(X > a)"], ["eq", "P(X = a)"]];
const OP_TEXT = { between: (a, b) => `P(${a} ≤ X ≤ ${b})`, le: (a, b) => `P(X ≤ ${b})`, lt: (a, b) => `P(X < ${b})`, ge: (a) => `P(X ≥ ${a})`, gt: (a) => `P(X > ${a})`, eq: (a) => `P(X = ${a})` };

export default {
  id: "distributions",
  label: "Distributions",
  flag: "distributions",
  render(box, core, state) {
    subMenu(box, [
      { id: "dist", label: "Probability distributions", build: (el) => buildDist(el, core, state) },
      { id: "sampling", label: "Sampling distributions", build: (el) => buildSampling(el, core, state) },
    ], state);
  },
};

function buildDist(el, core, state) {
  state.dist ||= "normal";
  const holder = h("div", {});
  const picker = h("select", { "aria-label": "Distribution", onchange: () => { state.dist = picker.value; draw(); core.scheduleSave(); } },
    Object.entries(DISTRIBUTIONS).map(([k, d]) => h("option", { value: k, selected: k === state.dist }, d.label)));
  el.append(h("div", { class: "field", style: { maxWidth: "320px", marginBottom: ".6rem" } }, h("label", {}, "Distribution"), picker), holder);

  const draw = () => {
    clear(holder);
    const key = state.dist, d = DISTRIBUTIONS[key];
    const fstate = (state[`d_${key}`] ||= {});
    const f = new Form(core, { title: d.label, state: fstate, onSubmit: (v) => solve(core, key, d, v) });
    const modes = d.discrete
      ? [["prob", "Probability"], ["table", "Table of P(X = x)"]]
      : [["prob", "Probability"], ["density", "pdf at x"], ["inverse", "Inverse (find x)"]];
    f.modeSwitch("mode", modes, "prob");
    for (const p of d.params) f.number(p.key, p.label, String(p.def));
    f.select("op", "Inequality", d.discrete ? OPS : OPS.slice(0, 5), "between", { group: "mode:prob" });
    f.number("a", "a (lower value)", d.discrete ? "3" : "-1", { group: "mode:prob", hint: "use -∞ for no lower bound" });
    f.number("b", "b (upper value)", d.discrete ? "6" : "1", { group: "mode:prob", hint: "use ∞ for no upper bound" });
    if (!d.discrete) {
      f.number("x", "x", "0", { group: "mode:density" });
      f.number("area", "Area (probability)", "0.95", { group: "mode:inverse" });
      f.select("tail", "Where is the area?", key === "normal" || key === "t"
        ? [["left", "Left of x"], ["right", "Right of x"], ["center", "Center (between −x and x)"]]
        : [["left", "Left of x"], ["right", "Right of x"]], "left", { group: "mode:inverse" });
    }
    holder.append(f.el, h("p", { class: "small muted" },
      `Typed version: ${d.fn.cdf}(…) and ${d.fn.pdf}(…)${d.fn.inv ? ` and ${d.fn.inv}(…)` : ""}. Open Help (?) for the inputs.`));
  };
  draw();
}

function solve(core, key, d, v) {
  const params = Object.fromEntries(d.params.map((p) => [p.key, v[p.key]]));
  const color = "#2563eb";
  const statsRows = d.stats ? (() => { const s = d.stats(params); return [["Mean μ", s.mean], ["SD σ", s.sd]]; })() : [];
  if (v.mode === "density") {
    const y = d.density(v.x, params);
    return h("div", {}, resultTable(core, [[`${d.fn.pdf} at x = ${fmt(core, v.x)}`, y, "key-row"]]),
      miniGraph(core, [{ id: "dist", type: "shade", dist: key, params, regions: [], color }, { id: "pt", type: "points", xs: [v.x], ys: [y], color: "#dc2626" }],
        shadeWindow({ dist: key, params, regions: [[v.x, v.x]] })));
  }
  if (v.mode === "inverse") {
    const x = d.inverse(v.area, params, v.tail);
    let regions, rows;
    if (Array.isArray(x)) { regions = [[x[0], x[1]]]; rows = [["Lower cut-off", x[0], "key-row"], ["Upper cut-off", x[1], "key-row"]]; }
    else if (v.tail === "right") { regions = [[x, Infinity]]; rows = [[`x with area ${fmt(core, v.area)} to its right`, x, "key-row"]]; }
    else { regions = [[-Infinity, x]]; rows = [[`x with area ${fmt(core, v.area)} to its left`, x, "key-row"]]; }
    const shade = { dist: key, params, regions };
    return h("div", {}, resultTable(core, rows), miniGraph(core, [{ id: "dist", type: "shade", ...shade, color }], shadeWindow(shade)));
  }
  if (v.mode === "table") {
    const [a, b] = d.support(params);
    const top = Math.min(b, a + 200);
    let cum = 0;
    const rows = [];
    for (let k = a; k <= top; k++) { const p = d.density(k, params); cum += p; rows.push([k, p, Math.min(cum, 1)]); }
    return h("div", {}, resultTable(core, statsRows), gridTable(core, ["x", "P(X = x)", "P(X ≤ x)"], rows),
      b > top ? h("p", { class: "small muted" }, "Only the first 200 values are shown.") : null);
  }
  // Probability
  const a = v.a, b = v.b;
  const p = probability(key, params, v.op, a, b);
  let regions;
  if (d.discrete) regions = [discreteRange(v.op, a, b)];
  else regions = [{ between: [a, b], le: [-Infinity, b], lt: [-Infinity, b], ge: [a, Infinity], gt: [a, Infinity] }[v.op]];
  const label = OP_TEXT[v.op](fmt(core, a), fmt(core, b));
  const shade = { dist: key, params, regions };
  return h("div", {},
    resultTable(core, [[label, p, "key-row"], ...statsRows]),
    d.discrete ? null : h("p", { class: "small muted" }, "For continuous distributions, < and ≤ give the same probability."),
    miniGraph(core, [{ id: "dist", type: "shade", ...shade, color }], shadeWindow(shade)));
}

function buildSampling(el, core, state) {
  const m = new Form(core, { title: "Sampling distribution of x̄", state: (state.smean ||= {}), onSubmit: (v) => {
    const r = samplingMean(v);
    return h("div", {}, resultTable(core, [["Mean of x̄", r.mean, "key-row"], ["Standard error σ/√n", r.se, "key-row"]]),
      h("div", { class: `conditions ${r.normalOK ? "" : "warn"}` }, r.note));
  } });
  m.number("mu", "Population mean μ", "100").number("sigma", "Population SD σ", "15").number("n", "Sample size n", "36");
  const p = new Form(core, { title: "Sampling distribution of p̂", state: (state.sprop ||= {}), onSubmit: (v) => {
    const r = samplingProp(v);
    return h("div", {}, resultTable(core, [["Mean of p̂", r.mean, "key-row"], ["Standard error √(p(1 − p)/n)", r.se, "key-row"]]),
      h("div", { class: `conditions ${r.normalOK ? "" : "warn"}` }, r.note));
  } });
  p.number("p", "Population proportion p", "0.3").number("n", "Sample size n", "100");
  el.append(m.el, p.el);
}
