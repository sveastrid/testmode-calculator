// Automated checks of the math library against values from R and the TI-84.
// Run with:  node --test tests/
import { test } from "node:test";
import assert from "node:assert/strict";
import * as D from "../js/math/distributions.js";
import * as S from "../js/math/describe.js";
import * as I from "../js/math/inference.js";
import * as R from "../js/math/regression.js";
import { Random } from "../js/math/random.js";

const near = (actual, expected, tol = 1e-6) =>
  assert.ok(Math.abs(actual - expected) <= tol * Math.max(1, Math.abs(expected)), `expected ${expected}, got ${actual}`);

test("normal distribution", () => {
  near(D.normalcdf(-1.96, 1.96), 0.9500042097);
  near(D.normalcdf(-Infinity, -5), 2.866515719e-7, 1e-12);
  near(D.normalcdf(5, Infinity), 2.866515719e-7, 1e-12);
  near(D.normalcdf(60, 75, 70, 5), 0.8185946784);
  near(D.normalpdf(0), 0.3989422804);
  near(D.invNorm(0.975), 1.959963985);
  near(D.invNorm(0.1, 100, 15), 80.77672619);
  near(D.invNorm(0.05, 0, 1, "right"), 1.644853627);
  const [lo, hi] = D.invNorm(0.95, 0, 1, "center");
  near(lo, -1.959963985); near(hi, 1.959963985);
  assert.throws(() => D.normalcdf(0, 1, 0, -1));
});

test("t, chi-square and F distributions", () => {
  near(D.tcdf(-Infinity, 2, 10), 0.9633062);
  near(D.tcdf(-2.228138852, 2.228138852, 10), 0.95);
  near(D.invT(0.975, 10), 2.228138852);
  near(D.invT(0.05, 4), -2.131846786);
  near(D.tpdf(0, 5), 0.3796066898);
  near(D.chi2cdf(0, 3.841458821, 1), 0.95);
  near(D.invChi2(0.95, 5), 11.07049769);
  near(D.chi2pdf(2, 3), 0.2075537487);
  near(D.invF(0.95, 4, 10), 3.47804969, 1e-6);
  near(D.Fcdf(3.47804969, Infinity, 4, 10), 0.05);
});

test("discrete distributions", () => {
  near(D.binompdf(10, 0.5, 5), 0.24609375);
  near(D.binomcdf(10, 0.5, 5), 0.623046875);
  near(D.probability("binomial", { n: 10, p: 0.5 }, "between", 3, 6), 0.7734375);
  near(D.probability("binomial", { n: 10, p: 0.5 }, "gt", 7), 0.0546875);
  near(D.probability("binomial", { n: 10, p: 0.5 }, "lt", 2), 0.0107421875);
  near(D.poissoncdf(3, 2), 0.4231900811);
  near(D.poissonpdf(3, 2), 0.2240418077);
  near(D.geometcdf(0.2, 3), 0.488);
  near(D.geometpdf(0.2, 3), 0.128);
  near(D.probability("geometric", { p: 0.2 }, "ge", 3), 0.64);
  near(D.hypergeompdf(50, 10, 5, 2), 0.2098397);
  assert.equal(D.nCr(10, 3), 120);
  assert.equal(D.nPr(10, 3), 720);
  assert.equal(D.factorial(6), 720);
});

test("one-variable statistics and quartile methods", () => {
  const ten = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
  let r = S.oneVar(ten, null, "ti");
  assert.equal(r.q1, 3); assert.equal(r.q3, 8); assert.equal(r.median, 5.5);
  near(r.sx, 3.027650354); near(r.sigma, 2.872281323);
  r = S.oneVar(ten, null, "r7"); assert.equal(r.q1, 3.25); assert.equal(r.q3, 7.75);
  r = S.oneVar(ten, null, "r6"); assert.equal(r.q1, 2.75); assert.equal(r.q3, 8.25);
  const nine = [1, 2, 3, 4, 5, 6, 7, 8, 9];
  r = S.oneVar(nine, null, "ti"); assert.equal(r.q1, 2.5); assert.equal(r.q3, 7.5);
  r = S.oneVar(nine, null, "tukey"); assert.equal(r.q1, 3); assert.equal(r.q3, 7);
  r = S.oneVar([1, 2, 2, 3, 4, 5, 50]);
  assert.deepEqual(r.modes, [2]); assert.deepEqual(r.outliers, [50]);
  r = S.oneVar([1, 2, 3], [1, 2, 1]);
  assert.equal(r.n, 4); assert.equal(r.mean, 2);
  near(S.percentile(ten, 90), 9.1);
  assert.deepEqual(S.percentileRank(ten, 4), { below: 30, atOrBelow: 40 });
});

test("two-variable statistics, frequency table, stem plot", () => {
  const r = S.twoVar([1, 2, 3, 4, 5], [2, 4, 5, 4, 5]);
  near(r.r, 0.7745966692); near(r.cov, 1.5);
  const ft = S.frequencyTable([1, 2, 2, 5, 9], 0, 5);
  assert.deepEqual(ft.rows.map((x) => x.count), [3, 2]);
  const st = S.stemAndLeaf([12, 15, 21, 33, 38]);
  assert.deepEqual(st.rows.map((x) => x.stem), ["1", "2", "3"]);
  assert.deepEqual(st.rows[0].leaves, [2, 5]);
});

test("regression", () => {
  const r = R.linearRegression([1, 2, 3, 4, 5], [2, 4, 5, 4, 5]);
  near(r.a, 2.2); near(r.b, 0.6); near(r.r2, 0.6);
  const q = R.polyRegression([0, 1, 2, 3, 4], [1, 2, 5, 10, 17], 2); // y = x² + 1
  near(q.coef[0], 1); near(q.coef[1], 0, 1e-9); near(q.coef[2], 1); near(q.r2, 1);
  const e = R.transformedRegression([0, 1, 2, 3], [3, 6, 12, 24], "exponential");
  near(e.a, 3); near(e.b, 2);
  const p = R.transformedRegression([1, 2, 4], [2, 8, 32], "power");
  near(p.a, 2); near(p.b, 2);
});

test("confidence intervals", () => {
  let r = I.zInterval({ xbar: 50, sigma: 10, n: 25, level: 95 });
  near(r.lower, 46.08007203); near(r.upper, 53.91992797);
  r = I.tInterval({ xbar: 50, s: 10, n: 25, level: 0.95 });
  near(r.critical, 2.063898562); near(r.me, 4.127797124);
  r = I.onePropZInterval({ x: 40, n: 100, level: 95 });
  near(r.lower, 0.3039817); near(r.upper, 0.4960183);
  r = I.twoSampTInterval({ xbar1: 10, s1: 2, n1: 10, xbar2: 8, s2: 3, n2: 15, level: 95 });
  near(r.df, 22.9927007, 1e-6);
  r = I.twoSampTInterval({ xbar1: 10, s1: 2, n1: 10, xbar2: 8, s2: 3, n2: 15, level: 95, pooled: true });
  assert.equal(r.df, 23);
  assert.equal(I.sampleSizeProp({ me: 0.03, level: 95 }).n, 1068);
  assert.equal(I.sampleSizeMean({ me: 2, sigma: 15, level: 95 }).n, 217);
});

test("hypothesis tests", () => {
  let r = I.zTest({ xbar: 52, sigma: 10, n: 25, mu0: 50, alt: "gt" });
  near(r.stat, 1); near(r.p, 0.1586552539);
  r = I.tTest({ xbar: 52, s: 10, n: 25, mu0: 50, alt: "ne" });
  near(r.stat, 1); near(r.p, 0.3272869);
  r = I.onePropZTest({ x: 60, n: 100, p0: 0.5, alt: "ne" });
  near(r.stat, 2); near(r.p, 0.04550026);
  assert.equal(r.decision.reject, true);
  r = I.chi2Independence({ table: [[10, 20], [20, 10]] });
  near(r.stat, 6.666666667); near(r.p, 0.009823275);
  r = I.chi2GOF({ observed: [30, 20, 50], expected: [0.25, 0.25, 0.5] });
  near(r.stat, 2); assert.equal(r.df, 2); near(r.p, 0.3678794412);
  r = I.anova({ groups: [[1, 2, 3], [2, 3, 4], [5, 6, 7]] });
  near(r.stat, 13); near(r.p, 0.006591797);
  r = I.twoPropZTest({ x1: 40, n1: 100, x2: 30, n2: 100 });
  near(r.stat, 1.4824986, 1e-6);
  r = I.linRegTTest({ x: [1, 2, 3, 4, 5], y: [2, 4, 5, 4, 5] });
  near(r.stat, 2.12132, 1e-5); near(r.p, 0.1240, 1e-3);
  r = I.twoSampFTest({ s1: 3, n1: 11, s2: 2, n2: 11, alt: "gt" });
  near(r.stat, 2.25); near(r.p, 0.1086, 1e-3);
});

test("seeded random numbers repeat", () => {
  const a = new Random(42).randInt(1, 6, 5), b = new Random(42).randInt(1, 6, 5);
  assert.deepEqual(a, b);
  assert.equal(new Random(1).sample([1, 2, 3, 4], 4).sort().join(), "1,2,3,4");
});
