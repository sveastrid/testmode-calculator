// Probability distributions: pdf/pmf, cdf (as an interval probability) and inverse.
// Function names and argument order follow the TI-84 where one exists.
import { lgamma, lbeta, gammaP, gammaQ, betaI, normalUpper, normalLower, probit, invertCdf } from "./special.js";

export class MathError extends Error {}
const check = (ok, msg) => { if (!ok) throw new MathError(msg); };
const isNum = (v) => typeof v === "number" && !Number.isNaN(v);
const pos = (v, name) => check(isNum(v) && v > 0, `${name} must be a positive number`);
const prob = (v, name = "p") => check(isNum(v) && v >= 0 && v <= 1, `${name} must be between 0 and 1`);
const area = (v) => check(isNum(v) && v > 0 && v < 1, "area must be between 0 and 1 (not equal to 0 or 1)");
const nonNegInt = (v, name) => check(Number.isInteger(v) && v >= 0, `${name} must be a whole number ≥ 0`);
const bounds = (lo, hi) => {
  check(isNum(lo) && isNum(hi), "lower and upper must be numbers (use -∞ or ∞ for no bound)");
  check(lo <= hi, "lower bound must not be greater than upper bound");
};

// ---------- Normal ----------
export function normalpdf(x, mu = 0, sigma = 1) {
  pos(sigma, "σ");
  const z = (x - mu) / sigma;
  return Math.exp(-0.5 * z * z) / (sigma * Math.sqrt(2 * Math.PI));
}
export function normalcdf(lower, upper, mu = 0, sigma = 1) {
  bounds(lower, upper); pos(sigma, "σ");
  const a = (lower - mu) / sigma, b = (upper - mu) / sigma;
  // Subtract in whichever tail keeps precision.
  if (a >= 0) return normalUpper(a) - normalUpper(b);
  if (b <= 0) return normalLower(b) - normalLower(a);
  return 1 - normalLower(a) - normalUpper(b);
}
/** tail: "left" (default), "right", or "center" (returns [low, high]). */
export function invNorm(p, mu = 0, sigma = 1, tail = "left") {
  area(p); pos(sigma, "σ");
  if (tail === "right") return mu + sigma * probit(1 - p);
  if (tail === "center") {
    const z = probit((1 + p) / 2);
    return [mu - z * sigma, mu + z * sigma];
  }
  check(tail === "left", 'tail must be "left", "right" or "center"');
  return mu + sigma * probit(p);
}

// ---------- Student's t ----------
export function tpdf(x, df) {
  pos(df, "df");
  return Math.exp(lgamma((df + 1) / 2) - lgamma(df / 2) - 0.5 * Math.log(df * Math.PI) - ((df + 1) / 2) * Math.log(1 + (x * x) / df));
}
/** P(T > t). */
export function tUpper(t, df) {
  if (t === Infinity) return 0;
  if (t === -Infinity) return 1;
  const tail = 0.5 * betaI(df / (df + t * t), df / 2, 0.5);
  return t >= 0 ? tail : 1 - tail;
}
export function tLower(t, df) { return tUpper(-t, df); }
export function tcdf(lower, upper, df) {
  bounds(lower, upper); pos(df, "df");
  if (lower >= 0) return tUpper(lower, df) - tUpper(upper, df);
  if (upper <= 0) return tLower(upper, df) - tLower(lower, df);
  return 1 - tLower(lower, df) - tUpper(upper, df);
}
export function invT(p, df, tail = "left") {
  area(p); pos(df, "df");
  // solve(q) finds t with P(T ≤ t) = q, searching on the positive side for precision.
  const solve = (q) => {
    if (q === 0.5) return 0;
    const upperTail = q > 0.5 ? 1 - q : q;
    const t = invertCdf((s) => 1 - tUpper(s, df), 1 - upperTail, 0, Infinity, 2);
    return q > 0.5 ? t : -t;
  };
  if (tail === "right") return solve(1 - p);
  if (tail === "center") { const t = solve((1 + p) / 2); return [-t, t]; }
  return solve(p);
}

// ---------- Chi-square ----------
export function chi2pdf(x, df) {
  pos(df, "df");
  if (x < 0) return 0;
  if (x === 0) return df === 2 ? 0.5 : df < 2 ? Infinity : 0;
  const k = df / 2;
  return Math.exp((k - 1) * Math.log(x) - x / 2 - k * Math.log(2) - lgamma(k));
}
export function chi2Upper(x, df) { return x <= 0 ? 1 : gammaQ(df / 2, x / 2); }
export function chi2cdf(lower, upper, df) {
  bounds(lower, upper); pos(df, "df");
  const lo = Math.max(lower, 0), hi = Math.max(upper, 0);
  if (lo >= df) return chi2Upper(lo, df) - chi2Upper(hi, df);
  return gammaP(df / 2, hi / 2) - gammaP(df / 2, lo / 2);
}
export function invChi2(p, df, tail = "left") {
  area(p); pos(df, "df");
  const q = tail === "right" ? 1 - p : p;
  return invertCdf((x) => gammaP(df / 2, x / 2), q, 0, Infinity, df);
}

// ---------- F ----------
export function Fpdf(x, d1, d2) {
  pos(d1, "numerator df"); pos(d2, "denominator df");
  if (x < 0) return 0;
  if (x === 0) return d1 === 2 ? 1 : d1 < 2 ? Infinity : 0;
  return Math.exp(0.5 * (d1 * Math.log(d1 * x) + d2 * Math.log(d2) - (d1 + d2) * Math.log(d1 * x + d2)) - Math.log(x) - lbeta(d1 / 2, d2 / 2));
}
export function FLower(x, d1, d2) { return x <= 0 ? 0 : x === Infinity ? 1 : betaI((d1 * x) / (d1 * x + d2), d1 / 2, d2 / 2); }
export function FUpper(x, d1, d2) { return x <= 0 ? 1 : x === Infinity ? 0 : betaI(d2 / (d2 + d1 * x), d2 / 2, d1 / 2); }
export function Fcdf(lower, upper, d1, d2) {
  bounds(lower, upper); pos(d1, "numerator df"); pos(d2, "denominator df");
  const lo = Math.max(lower, 0), hi = Math.max(upper, 0);
  if (lo >= 1) return FUpper(lo, d1, d2) - FUpper(hi, d1, d2);
  return FLower(hi, d1, d2) - FLower(lo, d1, d2);
}
export function invF(p, d1, d2, tail = "left") {
  area(p); pos(d1, "numerator df"); pos(d2, "denominator df");
  const q = tail === "right" ? 1 - p : p;
  return invertCdf((x) => FLower(x, d1, d2), q, 0, Infinity, 1);
}

// ---------- Discrete helpers ----------
/** Turn an inequality on an integer-valued X into [first, last] integers. */
export function discreteRange(op, a, b) {
  switch (op) {
    case "between": return [Math.ceil(a), Math.floor(b)];   // a ≤ X ≤ b
    case "le": return [-Infinity, Math.floor(b ?? a)];      // X ≤ b
    case "lt": return [-Infinity, Math.ceil(b ?? a) - 1];   // X < b
    case "ge": return [Math.ceil(a), Infinity];             // X ≥ a
    case "gt": return [Math.floor(a) + 1, Infinity];        // X > a
    case "eq": return Number.isInteger(a) ? [a, a] : [1, 0];
    default: throw new MathError("unknown inequality");
  }
}

// ---------- Binomial ----------
const lchoose = (n, k) => lgamma(n + 1) - lgamma(k + 1) - lgamma(n - k + 1);
function binomParams(n, p) { nonNegInt(n, "n (number of trials)"); prob(p); }
export function binompdf(n, p, x) {
  binomParams(n, p);
  if (x === undefined) return Array.from({ length: n + 1 }, (_, k) => binompdf(n, p, k));
  if (!Number.isInteger(x) || x < 0 || x > n) return 0;
  if (p === 0) return x === 0 ? 1 : 0;
  if (p === 1) return x === n ? 1 : 0;
  return Math.exp(lchoose(n, x) + x * Math.log(p) + (n - x) * Math.log(1 - p));
}
/** P(X ≤ x). */
export function binomcdf(n, p, x) {
  binomParams(n, p);
  if (x === undefined) { let s = 0; return binompdf(n, p).map((v) => (s += v)); }
  const k = Math.floor(x);
  if (k < 0) return 0;
  if (k >= n) return 1;
  if (p === 0) return 1;
  if (p === 1) return 0;
  return betaI(1 - p, n - k, k + 1);
}
export function binomRange(n, p, first, last) {
  first = Math.max(first, 0); last = Math.min(last, n);
  if (first > last) return 0;
  return binomcdf(n, p, last) - (first > 0 ? binomcdf(n, p, first - 1) : 0);
}
export function binomStats(n, p) { binomParams(n, p); return { mean: n * p, sd: Math.sqrt(n * p * (1 - p)) }; }

// ---------- Poisson ----------
export function poissonpdf(lambda, x) {
  pos(lambda, "λ");
  if (!Number.isInteger(x) || x < 0) return 0;
  return Math.exp(-lambda + x * Math.log(lambda) - lgamma(x + 1));
}
export function poissoncdf(lambda, x) {
  pos(lambda, "λ");
  const k = Math.floor(x);
  if (k < 0) return 0;
  return gammaQ(k + 1, lambda);
}
export function poissonRange(lambda, first, last) {
  first = Math.max(first, 0);
  if (first > last) return 0;
  const upper = last === Infinity ? 1 : poissoncdf(lambda, last);
  return upper - (first > 0 ? poissoncdf(lambda, first - 1) : 0);
}

// ---------- Geometric (X = trial of first success, X = 1, 2, …) ----------
export function geometpdf(p, x) {
  check(isNum(p) && p > 0 && p <= 1, "p must be greater than 0 and at most 1");
  if (!Number.isInteger(x) || x < 1) return 0;
  return Math.pow(1 - p, x - 1) * p;
}
export function geometcdf(p, x) {
  check(isNum(p) && p > 0 && p <= 1, "p must be greater than 0 and at most 1");
  const k = Math.floor(x);
  if (k < 1) return 0;
  return 1 - Math.pow(1 - p, k);
}
export function geometRange(p, first, last) {
  first = Math.max(first, 1);
  if (first > last) return 0;
  const upper = last === Infinity ? 1 : geometcdf(p, last);
  return upper - geometcdf(p, first - 1);
}

// ---------- Continuous uniform ----------
function uniParams(a, b) { check(isNum(a) && isNum(b) && a < b, "need a < b for the uniform distribution"); }
export function uniformpdf(x, a, b) { uniParams(a, b); return x >= a && x <= b ? 1 / (b - a) : 0; }
export function uniformcdf(lower, upper, a, b) {
  uniParams(a, b); bounds(lower, upper);
  const lo = Math.min(Math.max(lower, a), b), hi = Math.min(Math.max(upper, a), b);
  return (hi - lo) / (b - a);
}
export function invUniform(p, a, b) { uniParams(a, b); prob(p, "area"); return a + p * (b - a); }

// ---------- Exponential ----------
export function exppdf(x, lambda) { pos(lambda, "λ (rate)"); return x < 0 ? 0 : lambda * Math.exp(-lambda * x); }
export function expcdf(lower, upper, lambda) {
  pos(lambda, "λ (rate)"); bounds(lower, upper);
  const F = (x) => (x <= 0 ? 0 : 1 - Math.exp(-lambda * x));
  return F(upper) - F(lower);
}
export function invExp(p, lambda) { area(p); pos(lambda, "λ (rate)"); return -Math.log(1 - p) / lambda; }

// ---------- Hypergeometric: population N with K successes, n draws ----------
export function hypergeompdf(N, K, n, x) {
  nonNegInt(N, "N"); nonNegInt(K, "K"); nonNegInt(n, "n");
  check(K <= N && n <= N, "K and n must not be larger than N");
  if (!Number.isInteger(x) || x < Math.max(0, n - (N - K)) || x > Math.min(n, K)) return 0;
  return Math.exp(lchoose(K, x) + lchoose(N - K, n - x) - lchoose(N, n));
}
export function hypergeomcdf(N, K, n, x) {
  let s = 0;
  for (let k = 0; k <= Math.min(Math.floor(x), n); k++) s += hypergeompdf(N, K, n, k);
  return Math.min(s, 1);
}

// ---------- Counting ----------
export function factorial(n) {
  check(Number.isInteger(n) && n >= 0, "n! needs a whole number ≥ 0");
  if (n > 170) return Infinity;
  let r = 1; for (let i = 2; i <= n; i++) r *= i; return r;
}
export function nPr(n, r) {
  nonNegInt(n, "n"); nonNegInt(r, "r");
  if (r > n) return 0;
  let v = 1; for (let i = n - r + 1; i <= n; i++) v *= i; return v;
}
export function nCr(n, r) {
  nonNegInt(n, "n"); nonNegInt(r, "r");
  if (r > n) return 0;
  r = Math.min(r, n - r);
  let v = 1; for (let i = 1; i <= r; i++) v = (v * (n - r + i)) / i;
  return Math.round(v);
}

// ---------- Generic wrapper used by the Distributions form ----------
/**
 * Table of distributions for the UI. Each entry describes its parameters and
 * provides prob(op, a, b, params), density(x, params) and inverse(area, params, tail).
 */
export const DISTRIBUTIONS = {
  normal: {
    label: "Normal", discrete: false,
    params: [{ key: "mu", label: "μ (mean)", def: 0 }, { key: "sigma", label: "σ (SD)", def: 1 }],
    density: (x, p) => normalpdf(x, p.mu, p.sigma),
    cdf: (lo, hi, p) => normalcdf(lo, hi, p.mu, p.sigma),
    inverse: (a, p, tail) => invNorm(a, p.mu, p.sigma, tail),
    range: (p) => [p.mu - 4 * p.sigma, p.mu + 4 * p.sigma],
    fn: { pdf: "normalpdf", cdf: "normalcdf", inv: "invNorm" },
  },
  t: {
    label: "Student's t", discrete: false,
    params: [{ key: "df", label: "df", def: 10 }],
    density: (x, p) => tpdf(x, p.df),
    cdf: (lo, hi, p) => tcdf(lo, hi, p.df),
    inverse: (a, p, tail) => invT(a, p.df, tail),
    range: (p) => { const w = Math.max(4, Math.min(12, Math.abs(invT(0.995, p.df)))); return [-w, w]; },
    fn: { pdf: "tpdf", cdf: "tcdf", inv: "invT" },
  },
  chi2: {
    label: "Chi-square (χ²)", discrete: false,
    params: [{ key: "df", label: "df", def: 5 }],
    density: (x, p) => chi2pdf(x, p.df),
    cdf: (lo, hi, p) => chi2cdf(lo, hi, p.df),
    inverse: (a, p, tail) => invChi2(a, p.df, tail),
    range: (p) => [0, Math.max(invChi2(0.999, p.df), 8)],
    fn: { pdf: "chi2pdf", cdf: "chi2cdf", inv: "invChi2" },
  },
  F: {
    label: "F", discrete: false,
    params: [{ key: "d1", label: "numerator df", def: 5 }, { key: "d2", label: "denominator df", def: 10 }],
    density: (x, p) => Fpdf(x, p.d1, p.d2),
    cdf: (lo, hi, p) => Fcdf(lo, hi, p.d1, p.d2),
    inverse: (a, p, tail) => invF(a, p.d1, p.d2, tail),
    range: (p) => [0, Math.min(Math.max(invF(0.99, p.d1, p.d2), 4), 30)],
    fn: { pdf: "Fpdf", cdf: "Fcdf", inv: "invF" },
  },
  uniform: {
    label: "Uniform (continuous)", discrete: false,
    params: [{ key: "a", label: "a (minimum)", def: 0 }, { key: "b", label: "b (maximum)", def: 1 }],
    density: (x, p) => uniformpdf(x, p.a, p.b),
    cdf: (lo, hi, p) => uniformcdf(lo, hi, p.a, p.b),
    inverse: (a, p) => invUniform(a, p.a, p.b),
    range: (p) => { const w = p.b - p.a; return [p.a - w * 0.25, p.b + w * 0.25]; },
    fn: { pdf: "uniformpdf", cdf: "uniformcdf", inv: "invUniform" },
  },
  exponential: {
    label: "Exponential", discrete: false,
    params: [{ key: "lambda", label: "λ (rate)", def: 1 }],
    density: (x, p) => exppdf(x, p.lambda),
    cdf: (lo, hi, p) => expcdf(lo, hi, p.lambda),
    inverse: (a, p) => invExp(a, p.lambda),
    range: (p) => [0, invExp(0.995, p.lambda)],
    fn: { pdf: "exppdf", cdf: "expcdf", inv: "invExp" },
  },
  binomial: {
    label: "Binomial", discrete: true,
    params: [{ key: "n", label: "n (trials)", def: 10 }, { key: "p", label: "p (success prob.)", def: 0.5 }],
    density: (x, p) => binompdf(p.n, p.p, x),
    rangeProb: (first, last, p) => binomRange(p.n, p.p, first, last),
    support: (p) => [0, p.n],
    stats: (p) => binomStats(p.n, p.p),
    fn: { pdf: "binompdf", cdf: "binomcdf" },
  },
  poisson: {
    label: "Poisson", discrete: true,
    params: [{ key: "lambda", label: "λ (mean)", def: 3 }],
    density: (x, p) => poissonpdf(p.lambda, x),
    rangeProb: (first, last, p) => poissonRange(p.lambda, first, last),
    support: (p) => [0, Math.ceil(p.lambda + 5 * Math.sqrt(p.lambda) + 5)],
    stats: (p) => ({ mean: p.lambda, sd: Math.sqrt(p.lambda) }),
    fn: { pdf: "poissonpdf", cdf: "poissoncdf" },
  },
  geometric: {
    label: "Geometric", discrete: true,
    params: [{ key: "p", label: "p (success prob.)", def: 0.2 }],
    density: (x, p) => geometpdf(p.p, x),
    rangeProb: (first, last, p) => geometRange(p.p, first, last),
    support: (p) => [1, Math.max(5, Math.ceil(Math.log(0.001) / Math.log(1 - Math.min(p.p, 0.999))))],
    stats: (p) => ({ mean: 1 / p.p, sd: Math.sqrt(1 - p.p) / p.p }),
    fn: { pdf: "geometpdf", cdf: "geometcdf" },
  },
  hypergeometric: {
    label: "Hypergeometric", discrete: true,
    params: [{ key: "N", label: "N (population)", def: 50 }, { key: "K", label: "K (successes in population)", def: 10 }, { key: "n", label: "n (draws)", def: 5 }],
    density: (x, p) => hypergeompdf(p.N, p.K, p.n, x),
    rangeProb: (first, last, p) => {
      let s = 0;
      for (let k = Math.max(first, 0); k <= Math.min(last, p.n); k++) s += hypergeompdf(p.N, p.K, p.n, k);
      return Math.min(s, 1);
    },
    support: (p) => [0, p.n],
    stats: (p) => { const m = (p.n * p.K) / p.N; return { mean: m, sd: Math.sqrt(m * (1 - p.K / p.N) * ((p.N - p.n) / Math.max(p.N - 1, 1))) }; },
    fn: { pdf: "hypergeompdf", cdf: "hypergeomcdf" },
  },
};

/**
 * P(...) for any distribution and inequality.
 * op: between | le | lt | ge | gt | eq ; a = lower value, b = upper value.
 */
export function probability(distKey, params, op, a, b) {
  const d = DISTRIBUTIONS[distKey];
  check(d, "unknown distribution");
  if (d.discrete) {
    const [first, last] = discreteRange(op, a, b);
    return d.rangeProb(first, last, params);
  }
  switch (op) {
    case "between": return d.cdf(a, b, params);
    case "le": case "lt": return d.cdf(-Infinity, b ?? a, params);
    case "ge": case "gt": return d.cdf(a, Infinity, params);
    case "eq": return 0;
    default: throw new MathError("unknown inequality");
  }
}
