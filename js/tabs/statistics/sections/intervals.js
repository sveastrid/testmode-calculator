// Confidence intervals and sample size.
import { h } from "../../../ui/dom.js";
import { Form, resultTable, fmt } from "../../../ui/form.js";
import { subMenu, sampleFields, readSample, levelField, showInterval } from "../common.js";
import * as I from "../../../math/inference.js";

export default {
  id: "intervals",
  label: "Intervals",
  title: "Confidence intervals",
  flag: "intervals",
  render(box, core, state) {
    const mk = (id, title, build, onSubmit, note) => ({
      id, label: title, build: (el) => {
        const f = new Form(core, { title, note, state: (state[id] ||= {}), onSubmit: (v) => onSubmit(v, f) });
        build(f);
        el.append(f.el);
      },
    });
    const dataStats = (f) => f.modeSwitch("mode", [["stats", "Stats (x̄, s, n)"], ["data", "Data (list)"]], "stats");

    subMenu(box, [
      mk("z1", "1-sample z", (f) => { dataStats(f); sampleFields(f, "", { noSd: true }); f.number("sigma", "σ (population SD, known)", ""); levelField(f); },
        (v) => { const s = readSample(core, v); return showInterval(core, I.zInterval({ xbar: s.xbar, sigma: v.sigma, n: s.n, level: v.level })); }),
      mk("t1", "1-sample t", (f) => { dataStats(f); sampleFields(f); levelField(f); },
        (v) => { const s = readSample(core, v); return showInterval(core, I.tInterval({ xbar: s.xbar, s: s.sd, n: s.n, level: v.level }), [["Sample: x̄, s, n", `${fmt(core, s.xbar)}, ${fmt(core, s.sd)}, ${s.n}`]]); }),
      mk("p1", "1-proportion z", (f) => { f.number("x", "x (number of successes)", "40").number("n", "n (sample size)", "100"); levelField(f); },
        (v) => showInterval(core, I.onePropZInterval(v), [["p̂", v.x / v.n]])),
      mk("z2", "2-sample z", (f) => {
        dataStats(f); sampleFields(f, "1", { noSd: true }); sampleFields(f, "2", { noSd: true });
        f.number("sigma1", "σ₁ (known)", "").number("sigma2", "σ₂ (known)", ""); levelField(f);
      }, (v) => {
        const a = readSample(core, v, "1"), b = readSample(core, v, "2");
        return showInterval(core, I.twoSampZInterval({ xbar1: a.xbar, sigma1: v.sigma1, n1: a.n, xbar2: b.xbar, sigma2: v.sigma2, n2: b.n, level: v.level }));
      }),
      mk("t2", "2-sample t", (f) => { dataStats(f); sampleFields(f, "1"); sampleFields(f, "2"); f.checkbox("pooled", "Pooled (assume equal variances)", false); levelField(f); },
        (v) => {
          const a = readSample(core, v, "1"), b = readSample(core, v, "2");
          const r = I.twoSampTInterval({ xbar1: a.xbar, s1: a.sd, n1: a.n, xbar2: b.xbar, s2: b.sd, n2: b.n, pooled: v.pooled, level: v.level });
          return showInterval(core, r, r.sp ? [["Pooled SD sₚ", r.sp]] : []);
        }, "Welch's method (unequal variances) is used unless you tick Pooled."),
      mk("p2", "2-proportion z", (f) => { f.number("x1", "x₁ (successes)", "40").number("n1", "n₁", "100").number("x2", "x₂ (successes)", "30").number("n2", "n₂", "100"); levelField(f); },
        (v) => { const r = I.twoPropZInterval(v); return showInterval(core, r, [["p̂₁", r.p1], ["p̂₂", r.p2]]); }),
      mk("paired", "Paired t", (f) => {
        f.modeSwitch("pmode", [["two", "Two lists"], ["diff", "List of differences"]], "two");
        f.list("a", "List 1 (before)", { def: "L1", group: "pmode:two" }).list("b", "List 2 (after)", { def: "L2", group: "pmode:two" });
        f.list("d", "Differences list", { def: "L3", group: "pmode:diff" });
        levelField(f);
      }, (v) => {
        const d = pairedDiffs(core, v);
        const st = mean_sd(d);
        return showInterval(core, I.tInterval({ xbar: st.mean, s: st.sd, n: d.length, level: v.level }), [["Mean difference x̄_d", st.mean], ["SD of differences s_d", st.sd], ["Number of pairs", d.length]]);
      }, "Differences are List 1 − List 2."),
      mk("slope", "Regression slope t", (f) => { f.list("x", "x list", { def: "L1" }).list("y", "y list", { def: "L2" }); levelField(f); },
        (v) => {
          const r = I.slopeTInterval({ x: core.lists.numbers(v.x), y: core.lists.numbers(v.y), level: v.level });
          return showInterval(core, r, [["Intercept a", r.a], ["Slope b", r.b], ["s (residual SD)", r.s], ["r", r.r], ["r²", r.r2]]);
        }),
      {
        id: "size", label: "Sample size", build: (el) => {
          const m = new Form(core, { title: "Sample size for a mean", state: (state.sizeM ||= {}), onSubmit: (v) => sizeResult(core, I.sampleSizeMean(v)) });
          m.number("me", "Margin of error E", "2").number("sigma", "σ (estimate of the SD)", "15"); levelField(m);
          const p = new Form(core, { title: "Sample size for a proportion", state: (state.sizeP ||= {}), onSubmit: (v) => sizeResult(core, I.sampleSizeProp(v)) });
          p.number("me", "Margin of error E", "0.03").number("phat", "p̂ (use 0.5 if unknown)", "0.5"); levelField(p);
          el.append(m.el, p.el);
        },
      },
    ], state);
  },
};

function sizeResult(core, r) {
  return h("div", {}, resultTable(core, [["Smallest sample size n", r.n, "key-row"], ["Exact value before rounding up", r.exact], ["Critical value z*", r.critical]]),
    h("p", { class: "small muted" }, "Always round up to the next whole number."));
}

export function pairedDiffs(core, v) {
  if (v.pmode === "diff") return core.lists.numbers(v.d);
  const a = core.lists.numbers(v.a), b = core.lists.numbers(v.b);
  if (a.length !== b.length) throw new Error(`${v.a} has ${a.length} values but ${v.b} has ${b.length}. Paired data need the same number.`);
  return a.map((x, i) => x - b[i]);
}

export function mean_sd(d) {
  const n = d.length, m = d.reduce((s, x) => s + x, 0) / n;
  return { mean: m, sd: Math.sqrt(d.reduce((s, x) => s + (x - m) ** 2, 0) / (n - 1)) };
}
