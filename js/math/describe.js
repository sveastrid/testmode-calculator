// Descriptive statistics. Pure functions.
import { MathError } from "./distributions.js";

const check = (ok, msg) => { if (!ok) throw new MathError(msg); };

export const QUARTILE_METHODS = {
  ti: "TI-84 (median of each half, median left out)",
  tukey: "Tukey hinges (median of each half, median included)",
  r7: "Linear interpolation (Excel QUARTILE.INC, R default)",
  r6: "Exclusive interpolation (Excel QUARTILE.EXC, Minitab)",
};

/** Expand data with an optional frequency list into a plain array. */
export function expand(data, freq) {
  check(Array.isArray(data) && data.length > 0, "the list is empty");
  data.forEach((v) => check(typeof v === "number" && Number.isFinite(v), "the list contains something that is not a number"));
  if (!freq) return data.slice();
  check(freq.length === data.length, "the data list and frequency list must be the same length");
  const out = [];
  data.forEach((v, i) => {
    const f = freq[i];
    check(Number.isInteger(f) && f >= 0, "frequencies must be whole numbers ≥ 0");
    for (let k = 0; k < f; k++) out.push(v);
  });
  check(out.length > 0, "the frequencies add up to 0");
  return out;
}

const sum = (a) => a.reduce((s, v) => s + v, 0);
export const mean = (a) => sum(a) / a.length;

function medianSorted(s) {
  const n = s.length;
  if (n === 0) return NaN;
  const m = Math.floor(n / 2);
  return n % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

/** Quantile of sorted data with R's type 6 or 7 interpolation. p in [0, 1]. */
export function quantileSorted(s, p, type = 7) {
  const n = s.length;
  check(p >= 0 && p <= 1, "the percentile must be between 0 and 100");
  let h = type === 6 ? (n + 1) * p : (n - 1) * p + 1; // 1-based position
  h = Math.min(Math.max(h, 1), n);
  const lo = Math.floor(h), frac = h - lo;
  return lo >= n ? s[n - 1] : s[lo - 1] + frac * (s[lo] - s[lo - 1]);
}

export function quartiles(sorted, method = "ti") {
  const n = sorted.length;
  if (method === "r7" || method === "r6") {
    const t = method === "r6" ? 6 : 7;
    return [quantileSorted(sorted, 0.25, t), medianSorted(sorted), quantileSorted(sorted, 0.75, t)];
  }
  if (n === 1) return [sorted[0], sorted[0], sorted[0]];
  const half = Math.floor(n / 2);
  const odd = n % 2 === 1;
  const include = method === "tukey" && odd;
  const lower = sorted.slice(0, include ? half + 1 : half);
  const upper = sorted.slice(odd ? (include ? half : half + 1) : half);
  return [medianSorted(lower), medianSorted(sorted), medianSorted(upper)];
}

/** All one-variable statistics. */
export function oneVar(data, freq, method = "ti") {
  const x = expand(data, freq);
  const s = x.slice().sort((a, b) => a - b);
  const n = x.length;
  const sx = sum(x);
  const sx2 = sum(x.map((v) => v * v));
  const m = sx / n;
  const ss = sum(x.map((v) => (v - m) ** 2));
  const varS = n > 1 ? ss / (n - 1) : NaN;
  const varP = ss / n;
  const [q1, med, q3] = quartiles(s, method);
  const iqr = q3 - q1;
  const lowFence = q1 - 1.5 * iqr, highFence = q3 + 1.5 * iqr;
  const outliers = s.filter((v) => v < lowFence || v > highFence);

  // Mode(s)
  const counts = new Map();
  s.forEach((v) => counts.set(v, (counts.get(v) || 0) + 1));
  const top = Math.max(...counts.values());
  const modes = top > 1 ? [...counts].filter(([, c]) => c === top).map(([v]) => v) : [];
  const nonOut = s.filter((v) => v >= lowFence && v <= highFence);

  return {
    n, sum: sx, sumSq: sx2, mean: m, median: med, modes, modeCount: top,
    min: s[0], max: s[n - 1], range: s[n - 1] - s[0],
    q1, q3, iqr, sx: Math.sqrt(varS), sigma: Math.sqrt(varP), varS, varP,
    se: Math.sqrt(varS) / Math.sqrt(n),
    lowFence, highFence, outliers,
    whiskerLow: nonOut.length ? nonOut[0] : s[0],
    whiskerHigh: nonOut.length ? nonOut[nonOut.length - 1] : s[n - 1],
    cv: Math.sqrt(varS) / m,
    skewness: n > 2 ? (n / ((n - 1) * (n - 2))) * sum(x.map((v) => ((v - m) / Math.sqrt(varS)) ** 3)) : NaN,
    sorted: s,
  };
}

/** Value at the p-th percentile (p from 0 to 100). */
export function percentile(data, p, freq, method = "ti") {
  const s = expand(data, freq).sort((a, b) => a - b);
  return quantileSorted(s, p / 100, method === "r6" ? 6 : 7);
}

/** Percentile rank of a value: percent of data below it, and at or below it. */
export function percentileRank(data, value, freq) {
  const x = expand(data, freq);
  const below = x.filter((v) => v < value).length;
  const atOrBelow = x.filter((v) => v <= value).length;
  return { below: (100 * below) / x.length, atOrBelow: (100 * atOrBelow) / x.length };
}

export function zScore(value, m, sd) {
  check(sd > 0, "the standard deviation must be positive");
  return (value - m) / sd;
}

export function trimmedMean(data, pct, freq) {
  const s = expand(data, freq).sort((a, b) => a - b);
  const k = Math.floor((s.length * pct) / 100);
  const t = s.slice(k, s.length - k);
  check(t.length > 0, "trimmed too much");
  return mean(t);
}

/** Two-variable statistics. */
export function twoVar(xs, ys, freq) {
  check(xs.length === ys.length, "the two lists must be the same length");
  let x = xs, y = ys;
  if (freq) {
    x = []; y = [];
    check(freq.length === xs.length, "the frequency list must be the same length as the data");
    xs.forEach((v, i) => { for (let k = 0; k < freq[i]; k++) { x.push(v); y.push(ys[i]); } });
  }
  const n = x.length;
  check(n >= 2, "need at least 2 data pairs");
  [...x, ...y].forEach((v) => check(Number.isFinite(v), "a list contains something that is not a number"));
  const mx = mean(x), my = mean(y);
  let sxx = 0, syy = 0, sxy = 0;
  for (let i = 0; i < n; i++) {
    sxx += (x[i] - mx) ** 2; syy += (y[i] - my) ** 2; sxy += (x[i] - mx) * (y[i] - my);
  }
  return {
    n, meanX: mx, meanY: my,
    sumX: sum(x), sumY: sum(y),
    sumX2: sum(x.map((v) => v * v)), sumY2: sum(y.map((v) => v * v)),
    sumXY: x.reduce((s, v, i) => s + v * y[i], 0),
    sx: Math.sqrt(sxx / (n - 1)), sy: Math.sqrt(syy / (n - 1)),
    sigmaX: Math.sqrt(sxx / n), sigmaY: Math.sqrt(syy / n),
    cov: sxy / (n - 1), r: sxy / Math.sqrt(sxx * syy),
  };
}

/** Frequency table from a list, a bin start and a bin width. Bins are [low, high). */
export function frequencyTable(data, start, width, freq) {
  check(width > 0, "bin width must be positive");
  const x = expand(data, freq);
  const lo = Math.min(...x);
  check(start <= lo, `bin start must be at or below the smallest value (${lo})`);
  const nb = Math.max(1, Math.floor((Math.max(...x) - start) / width) + 1);
  check(nb <= 1000, "too many bins: use a larger width");
  const counts = new Array(nb).fill(0);
  x.forEach((v) => { counts[Math.min(Math.floor((v - start) / width + 1e-9), nb - 1)]++; });
  const n = x.length;
  let cum = 0;
  const rows = counts.map((c, i) => {
    cum += c;
    const low = start + i * width;
    return { low, high: low + width, mid: low + width / 2, count: c, rel: c / n, cum, cumRel: cum / n };
  });
  const gm = sum(rows.map((r) => r.mid * r.count)) / n;
  const gss = sum(rows.map((r) => r.count * (r.mid - gm) ** 2));
  return { rows, n, groupedMean: gm, groupedSD: n > 1 ? Math.sqrt(gss / (n - 1)) : NaN };
}

/** Stem-and-leaf display. Returns rows of {stem, leaves} and the leaf unit. */
export function stemAndLeaf(data, leafUnit) {
  const x = expand(data).slice().sort((a, b) => a - b);
  if (!leafUnit) {
    const range = Math.max(x[x.length - 1] - x[0], 1e-9);
    leafUnit = Math.pow(10, Math.floor(Math.log10(range)) - 1);
    if (range / (leafUnit * 10) > 20) leafUnit *= 10;
  }
  const scaled = x.map((v) => Math.round(v / leafUnit));
  const rows = [];
  const add = (stem, leaf) => {
    let row = rows.find((r) => r.stem === stem);
    if (!row) { row = { stem, leaves: [] }; rows.push(row); }
    if (leaf !== null) row.leaves.push(leaf);
  };
  let prev = null;
  scaled.forEach((v) => {
    const stemNum = v < 0 ? -Math.floor(-v / 10) : Math.floor(v / 10);
    const stem = v < 0 ? `-${Math.floor(-v / 10)}` : String(stemNum);
    // Show empty stems between positive stems so gaps are visible.
    if (v >= 0 && prev !== null && prev >= 0) for (let k = prev + 1; k < stemNum; k++) add(String(k), null);
    add(stem, Math.abs(v) % 10);
    if (v >= 0) prev = stemNum;
  });
  const first = rows[0];
  const keyVal = (Number(first.stem) * 10 + (first.stem.startsWith("-") ? -first.leaves[0] : first.leaves[0])) * leafUnit;
  return { leafUnit, rows, key: `${first.stem} | ${first.leaves[0]} means ${+keyVal.toPrecision(12)}` };
}

/** Discrete random variable summary. */
export function discreteRV(values, probs) {
  check(values.length === probs.length, "values and probabilities must be the same length");
  check(values.length > 0, "enter at least one value");
  probs.forEach((p) => check(p >= 0 && p <= 1, "each probability must be between 0 and 1"));
  const total = sum(probs);
  const ex = sum(values.map((v, i) => v * probs[i]));
  const ex2 = sum(values.map((v, i) => v * v * probs[i]));
  const variance = ex2 - ex * ex;
  return { total, sumsToOne: Math.abs(total - 1) < 1e-9, mean: ex, variance, sd: Math.sqrt(Math.max(variance, 0)) };
}

/** Probability rules from P(A), P(B), P(A and B). */
export function probabilityRules(pA, pB, pAB) {
  [pA, pB, pAB].forEach((p) => check(p >= 0 && p <= 1, "probabilities must be between 0 and 1"));
  check(pAB <= Math.min(pA, pB) + 1e-12, "P(A and B) cannot be larger than P(A) or P(B)");
  const orP = pA + pB - pAB;
  check(orP <= 1 + 1e-12, "these values give P(A or B) > 1, so they can't all be right");
  return {
    or: orP,
    aGivenB: pB > 0 ? pAB / pB : NaN,
    bGivenA: pA > 0 ? pAB / pA : NaN,
    notA: 1 - pA, notB: 1 - pB,
    independent: Math.abs(pAB - pA * pB) < 1e-9,
    mutuallyExclusive: pAB === 0,
  };
}

/** Bayes' theorem: P(A | B) from P(A), P(B | A), P(B | not A). */
export function bayes(pA, pBgA, pBgNotA) {
  [pA, pBgA, pBgNotA].forEach((p) => check(p >= 0 && p <= 1, "probabilities must be between 0 and 1"));
  const pB = pBgA * pA + pBgNotA * (1 - pA);
  check(pB > 0, "P(B) works out to 0");
  return { pB, posterior: (pBgA * pA) / pB };
}
