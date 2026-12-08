// Describe: one-variable and two-variable statistics, frequency tables, percentiles and z-scores.
import { h } from "../../../ui/dom.js";
import { Form, resultTable, gridTable, fmt, miniGraph, fitWindow } from "../../../ui/form.js";
import { subMenu } from "../common.js";
import * as S from "../../../math/describe.js";

export default {
  id: "describe",
  label: "Describe",
  title: "Describe data",
  render(box, core, state) {
    const method = () => core.state.settings.quartile;
    const methodNote = () => h("p", { class: "small muted" }, `Quartiles use: ${S.QUARTILE_METHODS[method()]}. Change this in Settings ⚙ if your textbook does it differently.`);
    const getData = (v, key = "list", fkey = "freq") => [core.lists.numbers(v[key]), v[fkey] ? core.lists.numbers(v[fkey]) : null];

    subMenu(box, [
      {
        id: "one", label: "One-variable", build: (el) => {
          const f = new Form(core, { title: "One-variable statistics", state: (state.one ||= {}), onSubmit: (v) => {
            const [data, freq] = getData(v);
            const r = S.oneVar(data, freq, method());
            const modeText = r.modes.length ? `${r.modes.map((m) => fmt(core, m)).join(", ")} (appears ${r.modeCount} times)` : "no mode (no value repeats)";
            return h("div", {},
              resultTable(core, [
                ["n", r.n], ["Σx", r.sum], ["Σx²", r.sumSq],
                ["Mean x̄", r.mean, "key-row"], ["Median", r.median], ["Mode", modeText],
                ["Minimum", r.min, "sep"], ["Q1", r.q1], ["Median", r.median], ["Q3", r.q3], ["Maximum", r.max],
                ["Range", r.range, "sep"], ["IQR", r.iqr],
                ["Sample SD s", r.sx, "sep key-row"], ["Population SD σ", r.sigma], ["Sample variance s²", r.varS], ["Population variance σ²", r.varP],
                ["Standard error s/√n", r.se],
                ["Lower fence Q1 − 1.5·IQR", r.lowFence, "sep"], ["Upper fence Q3 + 1.5·IQR", r.highFence],
                ["Outliers", r.outliers.length ? r.outliers.map((x) => fmt(core, x)).join(", ") : "none"],
                ["Coefficient of variation s/x̄", Number.isFinite(r.cv) ? `${fmt(core, r.cv * 100)}%` : "—", "sep"],
                ["Skewness", Number.isFinite(r.skewness) ? r.skewness : "—"],
                ["5% trimmed mean", S.trimmedMean(data, 5, freq)],
              ], { caption: `${v.list}${v.freq ? ` with frequencies ${v.freq}` : ""}` }),
              h("p", { class: "small muted" }, `Five-number summary: ${[r.min, r.q1, r.median, r.q3, r.max].map((x) => fmt(core, x)).join(", ")}`),
              methodNote());
          } });
          f.list("list", "Data list").list("freq", "Frequency list (optional)", { optional: true });
          el.append(f.el);
        },
      },
      {
        id: "two", label: "Two-variable", build: (el) => {
          const f = new Form(core, { title: "Two-variable statistics", state: (state.two ||= {}), onSubmit: (v) => {
            const xs = core.lists.numbers(v.x), ys = core.lists.numbers(v.y);
            const r = S.twoVar(xs, ys, v.freq ? core.lists.numbers(v.freq) : null);
            return h("div", {},
              resultTable(core, [
                ["n", r.n], ["x̄", r.meanX, "key-row"], ["ȳ", r.meanY, "key-row"], ["sₓ", r.sx], ["s_y", r.sy], ["σₓ", r.sigmaX], ["σ_y", r.sigmaY],
                ["Σx", r.sumX, "sep"], ["Σy", r.sumY], ["Σx²", r.sumX2], ["Σy²", r.sumY2], ["Σxy", r.sumXY],
                ["Covariance", r.cov, "sep"], ["Correlation r", r.r, "key-row"], ["r²", r.r * r.r],
              ]),
              miniGraph(core, [{ id: "scatter", type: "points", xs, ys, color: "#2563eb" }], fitWindow(xs, ys)));
          } });
          f.list("x", "x list", { def: "L1" }).list("y", "y list", { def: "L2" }).list("freq", "Frequency list (optional)", { optional: true });
          el.append(f.el);
        },
      },
      {
        id: "freq", label: "Frequency table", build: (el) => {
          const f = new Form(core, { title: "Frequency table", note: "Bins include their lower edge and exclude their upper edge: [low, high).", state: (state.freq ||= {}), onSubmit: (v) => {
            const [data, freq] = getData(v);
            const start = v.start === "" || v.start === undefined ? Math.floor(Math.min(...data)) : v.start;
            const t = S.frequencyTable(data, start, v.width, freq);
            return h("div", {},
              gridTable(core, ["Class", "Midpoint", "Count", "Relative", "Cumulative", "Cum. relative"],
                t.rows.map((r) => [`${fmt(core, r.low)} – ${fmt(core, r.high)}`, r.mid, r.count, fmt(core, r.rel, 4), r.cum, fmt(core, r.cumRel, 4)])),
              resultTable(core, [["n", t.n], ["Estimated mean (grouped)", t.groupedMean], ["Estimated SD (grouped)", t.groupedSD]]),
              miniGraph(core, [{ id: "hist", type: "histogram", bins: t.rows, color: "#2563eb" }],
                fitWindow([t.rows[0].low, t.rows.at(-1).high], [0, Math.max(...t.rows.map((r) => r.count))], 0.08)));
          } });
          f.list("list", "Data list").list("freq", "Frequency list (optional)", { optional: true })
            .number("start", "First bin starts at", "0").number("width", "Bin width", "10");
          el.append(f.el);
        },
      },
      {
        id: "pct", label: "Percentile & z-score", build: (el) => {
          const p = new Form(core, { title: "Percentile", state: (state.pct ||= {}), onSubmit: (v) => {
            const [data, freq] = getData(v);
            return resultTable(core, [[`Value at the ${fmt(core, v.p)}th percentile`, S.percentile(data, v.p, freq, method()), "key-row"]]);
          } });
          p.list("list", "Data list").list("freq", "Frequency list (optional)", { optional: true }).number("p", "Percentile p (0–100)", "90");
          const r = new Form(core, { title: "Percentile rank of a value", state: (state.rank ||= {}), onSubmit: (v) => {
            const [data, freq] = getData(v);
            const k = S.percentileRank(data, v.value, freq);
            return resultTable(core, [["Percent of data below the value", `${fmt(core, k.below)}%`, "key-row"], ["Percent at or below the value", `${fmt(core, k.atOrBelow)}%`]]);
          } });
          r.list("list", "Data list").list("freq", "Frequency list (optional)", { optional: true }).number("value", "Value");
          const z = new Form(core, { title: "z-score", state: (state.z ||= {}), onSubmit: (v) => {
            let m = v.mean, sd = v.sd;
            if (v.zmode === "data") { const o = S.oneVar(core.lists.numbers(v.list)); m = o.mean; sd = o.sx; }
            const zz = S.zScore(v.value, m, sd);
            return resultTable(core, [["z-score", zz, "key-row"], ["Mean used", m], ["SD used", sd],
              ["Meaning", `${fmt(core, Math.abs(zz))} standard deviations ${zz >= 0 ? "above" : "below"} the mean`]]);
          } });
          z.modeSwitch("zmode", [["stats", "Mean & SD"], ["data", "From a list"]], "stats")
            .number("value", "Value x")
            .number("mean", "Mean", "", { group: "zmode:stats" }).number("sd", "Standard deviation", "", { group: "zmode:stats" })
            .list("list", "Data list (uses x̄ and s)", { group: "zmode:data" });
          el.append(p.el, r.el, z.el, methodNote());
        },
      },
    ], state);
  },
};
