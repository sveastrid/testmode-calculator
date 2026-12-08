// Hypothesis tests.
import { h, clear } from "../../../ui/dom.js";
import { Form, gridTable, fmt } from "../../../ui/form.js";
import { subMenu, sampleFields, readSample, alphaField, altField, showTest } from "../common.js";
import { pairedDiffs, mean_sd } from "./intervals.js";
import * as I from "../../../math/inference.js";

export default {
  id: "tests",
  label: "Tests",
  title: "Hypothesis tests",
  flag: "tests",
  render(box, core, state) {
    const mk = (id, title, build, onSubmit, note) => ({
      id, label: title, build: (el) => {
        const f = new Form(core, { title, note, state: (state[id] ||= {}), onSubmit });
        build(f);
        el.append(f.el);
      },
    });
    const dataStats = (f) => f.modeSwitch("mode", [["stats", "Stats (x̄, s, n)"], ["data", "Data (list)"]], "stats");
    const twoAlt = (f) => f.select("alt", "Alternative Hₐ", [["ne", "μ₁ ≠ μ₂"], ["lt", "μ₁ < μ₂"], ["gt", "μ₁ > μ₂"]], "ne");

    subMenu(box, [
      mk("z1", "1-sample z", (f) => { dataStats(f); sampleFields(f, "", { noSd: true }); f.number("sigma", "σ (population SD, known)", ""); f.number("mu0", "H₀: μ₀ =", "0"); altField(f); alphaField(f); },
        (v) => { const s = readSample(core, v); return showTest(core, I.zTest({ xbar: s.xbar, sigma: v.sigma, n: s.n, mu0: v.mu0, alt: v.alt, alpha: v.alpha }), [["x̄", s.xbar], ["n", s.n]]); }),
      mk("t1", "1-sample t", (f) => { dataStats(f); sampleFields(f); f.number("mu0", "H₀: μ₀ =", "0"); altField(f); alphaField(f); },
        (v) => { const s = readSample(core, v); return showTest(core, I.tTest({ xbar: s.xbar, s: s.sd, n: s.n, mu0: v.mu0, alt: v.alt, alpha: v.alpha }), [["x̄", s.xbar], ["s", s.sd], ["n", s.n]]); }),
      mk("p1", "1-proportion z", (f) => { f.number("x", "x (successes)", "60").number("n", "n (sample size)", "100").number("p0", "H₀: p₀ =", "0.5"); altField(f, "p", "p₀"); alphaField(f); },
        (v) => { const r = I.onePropZTest(v); return showTest(core, r, [["p̂", r.phat]]); }),
      mk("z2", "2-sample z", (f) => { dataStats(f); sampleFields(f, "1", { noSd: true }); sampleFields(f, "2", { noSd: true }); f.number("sigma1", "σ₁ (known)", "").number("sigma2", "σ₂ (known)", ""); twoAlt(f); alphaField(f); },
        (v) => {
          const a = readSample(core, v, "1"), b = readSample(core, v, "2");
          return showTest(core, I.twoSampZTest({ xbar1: a.xbar, sigma1: v.sigma1, n1: a.n, xbar2: b.xbar, sigma2: v.sigma2, n2: b.n, alt: v.alt, alpha: v.alpha }), [["x̄₁ − x̄₂", a.xbar - b.xbar]]);
        }),
      mk("t2", "2-sample t", (f) => { dataStats(f); sampleFields(f, "1"); sampleFields(f, "2"); f.checkbox("pooled", "Pooled (assume equal variances)", false); twoAlt(f); alphaField(f); },
        (v) => {
          const a = readSample(core, v, "1"), b = readSample(core, v, "2");
          const r = I.twoSampTTest({ xbar1: a.xbar, s1: a.sd, n1: a.n, xbar2: b.xbar, s2: b.sd, n2: b.n, pooled: v.pooled, alt: v.alt, alpha: v.alpha });
          return showTest(core, r, [["x̄₁ − x̄₂", a.xbar - b.xbar], ["Standard error", r.se], r.sp ? ["Pooled SD sₚ", r.sp] : null]);
        }, "Welch's method (unequal variances) is used unless you tick Pooled."),
      mk("p2", "2-proportion z", (f) => { f.number("x1", "x₁ (successes)", "40").number("n1", "n₁", "100").number("x2", "x₂ (successes)", "30").number("n2", "n₂", "100");
        f.select("alt", "Alternative Hₐ", [["ne", "p₁ ≠ p₂"], ["lt", "p₁ < p₂"], ["gt", "p₁ > p₂"]], "ne"); alphaField(f); },
        (v) => { const r = I.twoPropZTest(v); return showTest(core, r, [["p̂₁", r.p1], ["p̂₂", r.p2], ["Pooled p̂", r.pooled]]); }),
      mk("paired", "Paired t", (f) => {
        f.modeSwitch("pmode", [["two", "Two lists"], ["diff", "List of differences"]], "two");
        f.list("a", "List 1 (before)", { def: "L1", group: "pmode:two" }).list("b", "List 2 (after)", { def: "L2", group: "pmode:two" });
        f.list("d", "Differences list", { def: "L3", group: "pmode:diff" });
        f.number("mu0", "H₀: μ_d =", "0"); altField(f, "μ_d", "μ₀"); alphaField(f);
      }, (v) => {
        const d = pairedDiffs(core, v), st = mean_sd(d);
        const r = I.tTest({ xbar: st.mean, s: st.sd, n: d.length, mu0: v.mu0, alt: v.alt, alpha: v.alpha });
        r.title = "Paired t test"; r.h0 = r.h0.replace("μ", "μ_d"); r.ha = r.ha.replace("μ", "μ_d");
        return showTest(core, r, [["Mean difference x̄_d", st.mean], ["SD of differences s_d", st.sd], ["Pairs", d.length]]);
      }, "Differences are List 1 − List 2."),
      mk("gof", "χ² goodness of fit", (f) => {
        f.list("obs", "Observed counts list", { def: "L1" }).list("exp", "Expected counts or proportions list", { def: "L2" }); alphaField(f);
      }, (v) => {
        const obs = core.lists.numbers(v.obs), exp = core.lists.numbers(v.exp);
        const r = I.chi2GOF({ observed: obs, expected: exp, alpha: v.alpha });
        return showTest(core, r, [], [gridTable(core, ["Category", "Observed", "Expected", "Contribution (O − E)²/E"],
          obs.map((o, i) => [i + 1, o, r.expected[i], r.contributions[i]]))]);
      }, "Expected values can be counts or proportions (proportions that add to 1 are multiplied by the total)."),
      { id: "indep", label: "χ² two-way table", build: (el) => buildIndependence(el, core, (state.indep ||= {})) },
      mk("F", "2-sample F (variances)", (f) => {
        dataStats(f);
        sampleFields(f, "1"); sampleFields(f, "2");
        f.fields.filter((x) => x.key.startsWith("xbar")).forEach((x) => { x.row.hidden = true; x.input.value = "0"; });
        f.select("alt", "Alternative Hₐ", [["ne", "σ₁² ≠ σ₂²"], ["lt", "σ₁² < σ₂²"], ["gt", "σ₁² > σ₂²"]], "ne"); alphaField(f);
      }, (v) => {
        const a = readSample(core, v, "1"), b = readSample(core, v, "2");
        const r = I.twoSampFTest({ s1: a.sd, n1: a.n, s2: b.sd, n2: b.n, alt: v.alt, alpha: v.alpha });
        return showTest(core, r, [["s₁", a.sd], ["s₂", b.sd]]);
      }),
      mk("linreg", "Linear regression t", (f) => {
        f.list("x", "x list", { def: "L1" }).list("y", "y list", { def: "L2" });
        f.select("alt", "Alternative Hₐ", [["ne", "β ≠ 0 (and ρ ≠ 0)"], ["lt", "β < 0"], ["gt", "β > 0"]], "ne"); alphaField(f);
      }, (v) => {
        const r = I.linRegTTest({ x: core.lists.numbers(v.x), y: core.lists.numbers(v.y), alt: v.alt, alpha: v.alpha });
        return showTest(core, r, [["Equation", r.equation], ["Intercept a", r.a], ["Slope b", r.b], ["SE of slope", r.se], ["s (residual SD)", r.s], ["r", r.r], ["r²", r.r2]]);
      }),
      mk("anova", "One-way ANOVA", (f) => { f.list("groups", "Lists (one per group)", { multiple: true, def: ["L1", "L2", "L3"] }); alphaField(f); },
        (v) => {
          if (!v.groups || v.groups.length < 2) throw new Error("choose at least 2 lists");
          const groups = v.groups.map((n) => core.lists.numbers(n));
          const r = I.anova({ groups, alpha: v.alpha });
          const t = r.table;
          return showTest(core, r, [["Pooled SD sₚ", r.sp]], [
            gridTable(core, ["Source", "df", "SS", "MS", "F", "p-value"], [
              [t[0].source, t[0].df, t[0].ss, t[0].ms, t[0].F, t[0].p],
              [t[1].source, t[1].df, t[1].ss, t[1].ms, "", ""],
              [t[2].source, t[2].df, t[2].ss, "", "", ""],
            ], { caption: "ANOVA table" }),
            gridTable(core, ["Group", "n", "Mean", "SD"], r.groups.map((g, i) => [v.groups[i], g.n, g.mean, g.sd])),
          ]);
        }),
    ], state);
  },
};

/** χ² test of independence / homogeneity with an editable two-way table. */
function buildIndependence(el, core, state) {
  state.rows ||= 2; state.cols ||= 2; state.cells ||= [[10, 20], [20, 10]];
  const grid = h("div", { class: "table-scroll" });
  const result = h("div", { class: "result" });
  const alpha = h("input", { type: "text", value: state.alpha ?? "0.05", "aria-label": "Significance level", oninput: () => { state.alpha = alpha.value; } });
  const draw = () => {
    const tbl = h("table", { class: "sheet" },
      h("thead", {}, h("tr", {}, h("th", {}, ""), Array.from({ length: state.cols }, (_, j) => h("th", {}, h("button", { type: "button" }, `Col ${j + 1}`))))),
      h("tbody", {}, Array.from({ length: state.rows }, (_, i) => h("tr", {}, h("td", { class: "idx" }, `Row ${i + 1}`),
        Array.from({ length: state.cols }, (_, j) => h("td", {}, h("input", { type: "text", inputmode: "decimal", value: state.cells[i]?.[j] ?? "", "aria-label": `Row ${i + 1} column ${j + 1}`,
          oninput: (e) => { (state.cells[i] ||= [])[j] = e.target.value; core.scheduleSave(); } })))))));
    clear(grid).append(tbl);
  };
  const resize = (dr, dc) => { state.rows = Math.max(2, Math.min(10, state.rows + dr)); state.cols = Math.max(2, Math.min(10, state.cols + dc)); draw(); };
  const run = () => {
    clear(result);
    try {
      const table = Array.from({ length: state.rows }, (_, i) => Array.from({ length: state.cols }, (_, j) => {
        const v = Number(state.cells[i]?.[j]);
        if (state.cells[i]?.[j] === "" || state.cells[i]?.[j] === undefined || Number.isNaN(v)) throw new Error(`Row ${i + 1}, column ${j + 1} needs a number`);
        return v;
      }));
      const r = I.chi2Independence({ table, alpha: Number(alpha.value) });
      result.append(showTest(core, r, [["Total", r.total]], [
        gridTable(core, ["", ...table[0].map((_, j) => `Col ${j + 1}`)], r.expected.map((row, i) => [`Row ${i + 1}`, ...row.map((x) => fmt(core, x, 3))]), { caption: "Expected counts" }),
      ]));
    } catch (e) { result.append(h("div", { class: "error-box" }, e.message)); }
  };
  el.append(h("div", { class: "stat-form" },
    h("h3", {}, "χ² test of independence / homogeneity"),
    h("p", { class: "small muted" }, "Enter the observed counts of the two-way table."),
    h("div", { class: "data-toolbar" },
      h("button", { type: "button", class: "btn small", onclick: () => resize(1, 0) }, "+ Row"), h("button", { type: "button", class: "btn small", onclick: () => resize(-1, 0) }, "− Row"),
      h("button", { type: "button", class: "btn small", onclick: () => resize(0, 1) }, "+ Column"), h("button", { type: "button", class: "btn small", onclick: () => resize(0, -1) }, "− Column")),
    grid,
    h("div", { class: "field", style: { maxWidth: "200px", marginTop: ".5rem" } }, h("label", {}, "Significance level α"), alpha),
    h("div", { class: "form-actions" }, h("button", { type: "button", class: "btn primary", onclick: run }, "Calculate")),
    result));
  draw();
}
