// Confidence intervals and hypothesis tests. Pure functions.
// Every procedure returns a plain object: named values, a `rows` list for display,
// `conditions` (reminders only, never blocking) and `shade` (what to draw on a graph).
import {
  MathError, invNorm, invT, tUpper, tLower, chi2Upper, FUpper, FLower,
} from "./distributions.js";
import { normalUpper, normalLower } from "./special.js";
import { linearRegression } from "./regression.js";

const check = (ok, msg) => { if (!ok) throw new MathError(msg); };
const num = (v, name) => check(typeof v === "number" && Number.isFinite(v), `${name} must be a number`);
const posNum = (v, name) => check(typeof v === "number" && v > 0, `${name} must be a positive number`);
const count = (v, name) => check(Number.isInteger(v) && v >= 0, `${name} must be a whole number ≥ 0`);
const level = (c) => {
  check(typeof c === "number" && c > 0 && c < 100, "confidence level must be between 0 and 100 (for example 95 or 0.95)");
  return c > 1 ? c / 100 : c;
};

export const ALT_SYMBOL = { ne: "≠", lt: "<", gt: ">" };

// ---------- p-values ----------
function zP(z, alt) {
  if (alt === "lt") return normalLower(z);
  if (alt === "gt") return normalUpper(z);
  return 2 * normalUpper(Math.abs(z));
}
function tP(t, df, alt) {
  if (alt === "lt") return tLower(t, df);
  if (alt === "gt") return tUpper(t, df);
  return Math.min(1, 2 * tUpper(Math.abs(t), df));
}
function tailRegions(stat, alt) {
  if (alt === "lt") return [[-Infinity, stat]];
  if (alt === "gt") return [[stat, Infinity]];
  const a = Math.abs(stat);
  return [[-Infinity, -a], [a, Infinity]];
}

function decision(p, alpha) {
  check(alpha > 0 && alpha < 1, "α must be between 0 and 1 (for example 0.05)");
  return p < alpha
    ? { reject: true, text: `Reject H₀ (p-value ${fmtP(p)} < α = ${alpha})` }
    : { reject: false, text: `Fail to reject H₀ (p-value ${fmtP(p)} ≥ α = ${alpha})` };
}
const fmtP = (p) => (p < 0.0001 ? p.toExponential(3) : String(+p.toFixed(4)));

function hypotheses(param, value, alt) {
  return { h0: `H₀: ${param} = ${value}`, ha: `Hₐ: ${param} ${ALT_SYMBOL[alt] || "≠"} ${value}` };
}

function interval(title, est, crit, se, extra = {}) {
  const me = crit * se;
  const out = {
    kind: "interval", title, estimate: est, critical: crit, se, me,
    lower: est - me, upper: est + me, ...extra,
  };
  return out;
}

// ---------- Intervals ----------
export function zInterval({ xbar, sigma, n, level: c }) {
  num(xbar, "x̄"); posNum(sigma, "σ"); posNum(n, "n");
  const C = level(c), z = invNorm((1 + C) / 2);
  const r = interval("1-sample z interval", xbar, z, sigma / Math.sqrt(n), { level: C, df: null, criticalName: "z*" });
  r.conditions = ["Random sample", "Population is roughly normal, or n ≥ 30"];
  return r;
}

export function tInterval({ xbar, s, n, level: c }) {
  num(xbar, "x̄"); posNum(s, "s"); check(n >= 2, "n must be at least 2");
  const C = level(c), df = n - 1, t = invT((1 + C) / 2, df);
  const r = interval("1-sample t interval", xbar, t, s / Math.sqrt(n), { level: C, df, criticalName: "t*" });
  r.conditions = ["Random sample", "Population is roughly normal, or n ≥ 30"];
  return r;
}

export function onePropZInterval({ x, n, level: c }) {
  count(x, "x (successes)"); count(n, "n"); check(n > 0 && x <= n, "x must be between 0 and n");
  const C = level(c), p = x / n, z = invNorm((1 + C) / 2);
  const r = interval("1-proportion z interval", p, z, Math.sqrt((p * (1 - p)) / n), { level: C, df: null, criticalName: "z*" });
  r.conditions = [`n·p̂ = ${x} and n(1 − p̂) = ${n - x} should both be ≥ 10`];
  r.warn = x < 10 || n - x < 10;
  return r;
}

export function twoSampZInterval({ xbar1, sigma1, n1, xbar2, sigma2, n2, level: c }) {
  [xbar1, xbar2].forEach((v) => num(v, "x̄")); posNum(sigma1, "σ₁"); posNum(sigma2, "σ₂"); posNum(n1, "n₁"); posNum(n2, "n₂");
  const C = level(c), z = invNorm((1 + C) / 2);
  const se = Math.sqrt(sigma1 ** 2 / n1 + sigma2 ** 2 / n2);
  const r = interval("2-sample z interval (μ₁ − μ₂)", xbar1 - xbar2, z, se, { level: C, df: null, criticalName: "z*" });
  r.conditions = ["Two independent random samples", "Each population roughly normal, or each n ≥ 30"];
  return r;
}

function twoSampT({ xbar1, s1, n1, xbar2, s2, n2, pooled }) {
  [xbar1, xbar2].forEach((v) => num(v, "x̄")); posNum(s1, "s₁"); posNum(s2, "s₂");
  check(n1 >= 2 && n2 >= 2, "each sample needs n ≥ 2");
  if (pooled) {
    const sp2 = ((n1 - 1) * s1 ** 2 + (n2 - 1) * s2 ** 2) / (n1 + n2 - 2);
    return { se: Math.sqrt(sp2 * (1 / n1 + 1 / n2)), df: n1 + n2 - 2, sp: Math.sqrt(sp2) };
  }
  const a = s1 ** 2 / n1, b = s2 ** 2 / n2;
  return { se: Math.sqrt(a + b), df: (a + b) ** 2 / (a ** 2 / (n1 - 1) + b ** 2 / (n2 - 1)) };
}

export function twoSampTInterval(args) {
  const C = level(args.level);
  const { se, df, sp } = twoSampT(args);
  const t = invT((1 + C) / 2, df);
  const r = interval(`2-sample t interval (μ₁ − μ₂)${args.pooled ? ", pooled" : ""}`, args.xbar1 - args.xbar2, t, se, { level: C, df, sp, criticalName: "t*" });
  r.conditions = ["Two independent random samples", "Each population roughly normal, or each n ≥ 30"];
  return r;
}

export function twoPropZInterval({ x1, n1, x2, n2, level: c }) {
  count(x1, "x₁"); count(x2, "x₂"); check(n1 > 0 && n2 > 0 && x1 <= n1 && x2 <= n2, "each x must be between 0 and its n");
  const C = level(c), z = invNorm((1 + C) / 2);
  const p1 = x1 / n1, p2 = x2 / n2;
  const se = Math.sqrt((p1 * (1 - p1)) / n1 + (p2 * (1 - p2)) / n2);
  const r = interval("2-proportion z interval (p₁ − p₂)", p1 - p2, z, se, { level: C, df: null, p1, p2, criticalName: "z*" });
  r.conditions = ["Successes and failures in each sample should all be ≥ 10"];
  r.warn = [x1, n1 - x1, x2, n2 - x2].some((v) => v < 10);
  return r;
}

export function slopeTInterval({ x, y, level: c }) {
  const C = level(c), reg = linearRegression(x, y), df = reg.n - 2;
  const t = invT((1 + C) / 2, df);
  const r = interval("t interval for the regression slope β", reg.b, t, reg.seSlope, { level: C, df, a: reg.a, b: reg.b, s: reg.s, r: reg.r, r2: reg.r2, criticalName: "t*" });
  r.conditions = ["Linear pattern in the scatterplot", "Residuals roughly normal with equal spread"];
  return r;
}

export function sampleSizeMean({ me, sigma, level: c }) {
  posNum(me, "margin of error"); posNum(sigma, "σ");
  const C = level(c), z = invNorm((1 + C) / 2);
  return { kind: "sampleSize", n: Math.ceil(((z * sigma) / me) ** 2 - 1e-9), exact: ((z * sigma) / me) ** 2, critical: z, level: C };
}
export function sampleSizeProp({ me, phat = 0.5, level: c }) {
  posNum(me, "margin of error"); check(phat > 0 && phat < 1, "p̂ must be between 0 and 1");
  const C = level(c), z = invNorm((1 + C) / 2);
  const exact = (z * z * phat * (1 - phat)) / (me * me);
  return { kind: "sampleSize", n: Math.ceil(exact - 1e-9), exact, critical: z, level: C };
}

// ---------- Tests ----------
function test(title, stat, statName, p, alpha, hyp, extra = {}) {
  return { kind: "test", title, stat, statName, p, alpha, ...hyp, decision: decision(p, alpha), ...extra };
}

export function zTest({ xbar, sigma, n, mu0, alt = "ne", alpha = 0.05 }) {
  num(xbar, "x̄"); posNum(sigma, "σ"); posNum(n, "n"); num(mu0, "μ₀");
  const se = sigma / Math.sqrt(n), z = (xbar - mu0) / se;
  return test("1-sample z test", z, "z", zP(z, alt), alpha, hypotheses("μ", mu0, alt), {
    se, df: null, conditions: ["Random sample", "Population roughly normal, or n ≥ 30"],
    shade: { dist: "normal", params: { mu: 0, sigma: 1 }, regions: tailRegions(z, alt) },
  });
}

export function tTest({ xbar, s, n, mu0, alt = "ne", alpha = 0.05 }) {
  num(xbar, "x̄"); posNum(s, "s"); check(n >= 2, "n must be at least 2"); num(mu0, "μ₀");
  const se = s / Math.sqrt(n), t = (xbar - mu0) / se, df = n - 1;
  return test("1-sample t test", t, "t", tP(t, df, alt), alpha, hypotheses("μ", mu0, alt), {
    se, df, conditions: ["Random sample", "Population roughly normal, or n ≥ 30"],
    shade: { dist: "t", params: { df }, regions: tailRegions(t, alt) },
  });
}

export function onePropZTest({ x, n, p0, alt = "ne", alpha = 0.05 }) {
  count(x, "x (successes)"); check(n > 0 && x <= n, "x must be between 0 and n");
  check(p0 > 0 && p0 < 1, "p₀ must be between 0 and 1");
  const phat = x / n, se = Math.sqrt((p0 * (1 - p0)) / n), z = (phat - p0) / se;
  return test("1-proportion z test", z, "z", zP(z, alt), alpha, hypotheses("p", p0, alt), {
    phat, se, df: null,
    conditions: [`n·p₀ = ${+(n * p0).toFixed(2)} and n(1 − p₀) = ${+(n * (1 - p0)).toFixed(2)} should both be ≥ 10`],
    warn: n * p0 < 10 || n * (1 - p0) < 10,
    shade: { dist: "normal", params: { mu: 0, sigma: 1 }, regions: tailRegions(z, alt) },
  });
}

export function twoSampZTest({ xbar1, sigma1, n1, xbar2, sigma2, n2, alt = "ne", alpha = 0.05 }) {
  posNum(sigma1, "σ₁"); posNum(sigma2, "σ₂"); posNum(n1, "n₁"); posNum(n2, "n₂");
  const se = Math.sqrt(sigma1 ** 2 / n1 + sigma2 ** 2 / n2), z = (xbar1 - xbar2) / se;
  return test("2-sample z test", z, "z", zP(z, alt), alpha, hypotheses("μ₁ − μ₂", 0, alt), {
    se, df: null, conditions: ["Two independent random samples", "Each population roughly normal, or each n ≥ 30"],
    shade: { dist: "normal", params: { mu: 0, sigma: 1 }, regions: tailRegions(z, alt) },
  });
}

export function twoSampTTest(args) {
  const { alt = "ne", alpha = 0.05 } = args;
  const { se, df, sp } = twoSampT(args);
  const t = (args.xbar1 - args.xbar2) / se;
  return test(`2-sample t test${args.pooled ? " (pooled)" : ""}`, t, "t", tP(t, df, alt), alpha, hypotheses("μ₁ − μ₂", 0, alt), {
    se, df, sp, conditions: ["Two independent random samples", "Each population roughly normal, or each n ≥ 30"],
    shade: { dist: "t", params: { df }, regions: tailRegions(t, alt) },
  });
}

export function twoPropZTest({ x1, n1, x2, n2, alt = "ne", alpha = 0.05 }) {
  count(x1, "x₁"); count(x2, "x₂"); check(n1 > 0 && n2 > 0 && x1 <= n1 && x2 <= n2, "each x must be between 0 and its n");
  const p1 = x1 / n1, p2 = x2 / n2, pc = (x1 + x2) / (n1 + n2);
  const se = Math.sqrt(pc * (1 - pc) * (1 / n1 + 1 / n2));
  check(se > 0, "the pooled proportion is 0 or 1, so the test can't be done");
  const z = (p1 - p2) / se;
  return test("2-proportion z test", z, "z", zP(z, alt), alpha, hypotheses("p₁ − p₂", 0, alt), {
    p1, p2, pooled: pc, se, df: null,
    conditions: ["Expected successes and failures in each sample (using the pooled p̂) should be ≥ 10"],
    warn: [n1 * pc, n1 * (1 - pc), n2 * pc, n2 * (1 - pc)].some((v) => v < 10),
    shade: { dist: "normal", params: { mu: 0, sigma: 1 }, regions: tailRegions(z, alt) },
  });
}

/** χ² goodness of fit. `expected` may be counts or proportions (scaled to the total). */
export function chi2GOF({ observed, expected, alpha = 0.05 }) {
  check(observed.length >= 2, "need at least 2 categories");
  check(observed.length === expected.length, "observed and expected lists must be the same length");
  const total = observed.reduce((s, v) => s + v, 0);
  const eSum = expected.reduce((s, v) => s + v, 0);
  check(expected.every((v) => v > 0), "expected values must all be positive");
  const exp = Math.abs(eSum - 1) < 1e-6 ? expected.map((p) => p * total) : expected.map((v) => (v * total) / eSum);
  const contrib = observed.map((o, i) => (o - exp[i]) ** 2 / exp[i]);
  const chi2 = contrib.reduce((s, v) => s + v, 0);
  const df = observed.length - 1;
  return test("χ² goodness-of-fit test", chi2, "χ²", chi2Upper(chi2, df), alpha,
    { h0: "H₀: the distribution matches the expected proportions", ha: "Hₐ: the distribution is different" }, {
      df, expected: exp, contributions: contrib,
      conditions: ["Random sample", "All expected counts ≥ 5"],
      warn: exp.some((e) => e < 5),
      shade: { dist: "chi2", params: { df }, regions: [[chi2, Infinity]] },
    });
}

/** χ² test of independence / homogeneity on a two-way table (array of rows). */
export function chi2Independence({ table, alpha = 0.05 }) {
  const r = table.length, c = table[0]?.length || 0;
  check(r >= 2 && c >= 2, "the table needs at least 2 rows and 2 columns");
  table.forEach((row) => { check(row.length === c, "every row needs the same number of columns"); row.forEach((v) => check(v >= 0, "counts must be ≥ 0")); });
  const rowT = table.map((row) => row.reduce((s, v) => s + v, 0));
  const colT = table[0].map((_, j) => table.reduce((s, row) => s + row[j], 0));
  const N = rowT.reduce((s, v) => s + v, 0);
  check(rowT.every((v) => v > 0) && colT.every((v) => v > 0), "every row and column needs a total above 0");
  const expected = table.map((row, i) => row.map((_, j) => (rowT[i] * colT[j]) / N));
  let chi2 = 0;
  const contributions = table.map((row, i) => row.map((o, j) => { const v = (o - expected[i][j]) ** 2 / expected[i][j]; chi2 += v; return v; }));
  const df = (r - 1) * (c - 1);
  return test("χ² test of independence / homogeneity", chi2, "χ²", chi2Upper(chi2, df), alpha,
    { h0: "H₀: no association (the variables are independent)", ha: "Hₐ: there is an association" }, {
      df, expected, contributions, rowTotals: rowT, colTotals: colT, total: N,
      conditions: ["Random sample(s)", "All expected counts ≥ 5"],
      warn: expected.flat().some((e) => e < 5),
      shade: { dist: "chi2", params: { df }, regions: [[chi2, Infinity]] },
    });
}

export function twoSampFTest({ s1, n1, s2, n2, alt = "ne", alpha = 0.05 }) {
  posNum(s1, "s₁"); posNum(s2, "s₂"); check(n1 >= 2 && n2 >= 2, "each sample needs n ≥ 2");
  const F = s1 ** 2 / s2 ** 2, d1 = n1 - 1, d2 = n2 - 1;
  let p;
  if (alt === "gt") p = FUpper(F, d1, d2);
  else if (alt === "lt") p = FLower(F, d1, d2);
  else p = Math.min(1, 2 * Math.min(FUpper(F, d1, d2), FLower(F, d1, d2)));
  let regions;
  if (alt === "gt") regions = [[F, Infinity]];
  else if (alt === "lt") regions = [[0, F]];
  else {
    // Two equal tails with total area p.
    const lowTail = FLower(F, d1, d2) < 0.5;
    regions = lowTail ? [[0, F]] : [[F, Infinity]];
  }
  return test("2-sample F test for variances", F, "F", p, alpha, hypotheses("σ₁² / σ₂²", 1, alt), {
    df: `${d1}, ${d2}`, df1: d1, df2: d2,
    conditions: ["Two independent random samples", "Both populations normal (this test is sensitive to non-normal data)"],
    shade: { dist: "F", params: { d1, d2 }, regions },
  });
}

export function linRegTTest({ x, y, alt = "ne", alpha = 0.05 }) {
  const reg = linearRegression(x, y), df = reg.n - 2;
  const t = reg.b / reg.seSlope;
  return test("Linear regression t test", t, "t", tP(t, df, alt), alpha, hypotheses("β (and ρ)", 0, alt), {
    df, a: reg.a, b: reg.b, s: reg.s, r: reg.r, r2: reg.r2, se: reg.seSlope, equation: reg.equation,
    conditions: ["Linear pattern in the scatterplot", "Residuals roughly normal with equal spread", "Independent observations"],
    shade: { dist: "t", params: { df }, regions: tailRegions(t, alt) },
  });
}

/** One-way ANOVA on several groups (arrays). */
export function anova({ groups, alpha = 0.05 }) {
  check(groups.length >= 2, "choose at least 2 lists");
  groups.forEach((g) => check(g.length >= 2, "each group needs at least 2 values"));
  const all = groups.flat();
  const N = all.length, k = groups.length;
  const grand = all.reduce((s, v) => s + v, 0) / N;
  let ssb = 0, ssw = 0;
  const stats = groups.map((g) => {
    const m = g.reduce((s, v) => s + v, 0) / g.length;
    const ss = g.reduce((s, v) => s + (v - m) ** 2, 0);
    ssb += g.length * (m - grand) ** 2; ssw += ss;
    return { n: g.length, mean: m, sd: Math.sqrt(ss / (g.length - 1)) };
  });
  const dfb = k - 1, dfw = N - k;
  check(dfw > 0, "not enough data");
  const msb = ssb / dfb, msw = ssw / dfw, F = msb / msw;
  const sds = stats.map((s) => s.sd);
  return test("One-way ANOVA", F, "F", FUpper(F, dfb, dfw), alpha,
    { h0: "H₀: all group means are equal", ha: "Hₐ: at least one mean is different" }, {
      df: `${dfb}, ${dfw}`, groups: stats, sp: Math.sqrt(msw),
      table: [
        { source: "Factor (between)", df: dfb, ss: ssb, ms: msb, F, p: FUpper(F, dfb, dfw) },
        { source: "Error (within)", df: dfw, ss: ssw, ms: msw },
        { source: "Total", df: N - 1, ss: ssb + ssw },
      ],
      conditions: ["Independent random samples", "Each population roughly normal", "Similar spreads: largest SD ≤ 2 × smallest SD"],
      warn: Math.max(...sds) > 2 * Math.min(...sds),
      shade: { dist: "F", params: { d1: dfb, d2: dfw }, regions: [[F, Infinity]] },
    });
}

/** Sampling distributions of x̄ and p̂. */
export function samplingMean({ mu, sigma, n }) {
  num(mu, "μ"); posNum(sigma, "σ"); posNum(n, "n");
  return { mean: mu, se: sigma / Math.sqrt(n), normalOK: n >= 30, note: n >= 30 ? "n ≥ 30, so x̄ is approximately normal (Central Limit Theorem)" : "n < 30: x̄ is normal only if the population is normal" };
}
export function samplingProp({ p, n }) {
  check(p > 0 && p < 1, "p must be between 0 and 1"); posNum(n, "n");
  const ok = n * p >= 10 && n * (1 - p) >= 10;
  return { mean: p, se: Math.sqrt((p * (1 - p)) / n), normalOK: ok, note: `np = ${+(n * p).toFixed(3)}, n(1 − p) = ${+(n * (1 - p)).toFixed(3)}: ${ok ? "both ≥ 10, so p̂ is approximately normal" : "not both ≥ 10, so the normal approximation is not reliable"}` };
}
