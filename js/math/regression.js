// Regression models. Pure functions.
import { MathError } from "./distributions.js";

const check = (ok, msg) => { if (!ok) throw new MathError(msg); };
const fmt = (v) => +v.toPrecision(10);

function pairs(xs, ys, min) {
  check(xs.length === ys.length, "the x and y lists must be the same length");
  check(xs.length >= min, `need at least ${min} data pairs`);
  xs.forEach((v, i) => check(Number.isFinite(v) && Number.isFinite(ys[i]), "a list contains something that is not a number"));
}

/** Least-squares line ŷ = a + b·x with the usual summary values. */
export function linearRegression(xs, ys) {
  pairs(xs, ys, 3);
  const n = xs.length;
  const mx = xs.reduce((s, v) => s + v, 0) / n;
  const my = ys.reduce((s, v) => s + v, 0) / n;
  let sxx = 0, syy = 0, sxy = 0;
  for (let i = 0; i < n; i++) { sxx += (xs[i] - mx) ** 2; syy += (ys[i] - my) ** 2; sxy += (xs[i] - mx) * (ys[i] - my); }
  check(sxx > 0, "all x values are the same, so no line can be fitted");
  const b = sxy / sxx;
  let a = my - b * mx;
  // Remove floating-point noise such as 1.8e-15 for an intercept that is really 0.
  if (Math.abs(a) < 1e-12 * (Math.abs(my) + Math.abs(b * mx))) a = 0;
  const residuals = xs.map((x, i) => ys[i] - (a + b * x));
  const sse = residuals.reduce((s, e) => s + e * e, 0);
  const s = Math.sqrt(sse / (n - 2));
  const r = syy > 0 ? sxy / Math.sqrt(sxx * syy) : NaN;
  return {
    model: "linear", n, a, b, r, r2: r * r, s, residuals, sxx, meanX: mx, meanY: my,
    seSlope: s / Math.sqrt(sxx),
    seIntercept: s * Math.sqrt(1 / n + (mx * mx) / sxx),
    predict: (x) => a + b * x,
    equation: a === 0 ? `ŷ = ${fmt(b)}x` : `ŷ = ${fmt(a)} ${b < 0 ? "−" : "+"} ${fmt(Math.abs(b))}x`,
    expression: a === 0 ? `${fmt(b)} * x` : `${fmt(a)} + ${fmt(b)} * x`,
  };
}

/** Solve a small linear system A·v = y by Gaussian elimination with pivoting. */
export function solveLinear(A, y) {
  const n = y.length;
  const M = A.map((row, i) => [...row, y[i]]);
  for (let c = 0; c < n; c++) {
    let p = c;
    for (let r = c + 1; r < n; r++) if (Math.abs(M[r][c]) > Math.abs(M[p][c])) p = r;
    check(Math.abs(M[p][c]) > 1e-12, "the data don't determine this model (try more distinct x values)");
    [M[c], M[p]] = [M[p], M[c]];
    for (let r = 0; r < n; r++) {
      if (r === c) continue;
      const f = M[r][c] / M[c][c];
      for (let k = c; k <= n; k++) M[r][k] -= f * M[c][k];
    }
  }
  return M.map((row, i) => row[n] / row[i]);
}

/** Polynomial fit of the given degree. Coefficients are returned lowest power first. */
export function polyRegression(xs, ys, degree) {
  pairs(xs, ys, degree + 2);
  const m = degree + 1;
  // Center x to keep the normal equations well conditioned.
  const cx = xs.reduce((s, v) => s + v, 0) / xs.length;
  const A = Array.from({ length: m }, () => new Array(m).fill(0));
  const y = new Array(m).fill(0);
  xs.forEach((x0, i) => {
    const x = x0 - cx;
    for (let r = 0; r < m; r++) {
      y[r] += ys[i] * x ** r;
      for (let c = 0; c < m; c++) A[r][c] += x ** (r + c);
    }
  });
  const cc = solveLinear(A, y);
  // Expand Σ cc_k (x − cx)^k back into powers of x.
  const coef = new Array(m).fill(0);
  const binom = (n, k) => { let v = 1; for (let i = 1; i <= k; i++) v = (v * (n - k + i)) / i; return v; };
  for (let k = 0; k < m; k++) for (let j = 0; j <= k; j++) coef[j] += cc[k] * binom(k, j) * (-cx) ** (k - j);
  const predict = (x) => coef.reduce((s, c, k) => s + c * x ** k, 0);
  const my = ys.reduce((s, v) => s + v, 0) / ys.length;
  const residuals = xs.map((x, i) => ys[i] - predict(x));
  const sse = residuals.reduce((s, e) => s + e * e, 0);
  const sst = ys.reduce((s, v) => s + (v - my) ** 2, 0);
  const names = ["", "x", "x²", "x³"];
  const terms = coef.map((c, k) => `${fmt(c)}${names[k]}`).reverse();
  return {
    model: degree === 2 ? "quadratic" : degree === 3 ? "cubic" : `degree ${degree}`,
    n: xs.length, coef, r2: 1 - sse / sst, residuals, predict,
    s: Math.sqrt(sse / (xs.length - m)),
    equation: `ŷ = ${terms.join(" + ").replace(/\+ -/g, "− ")}`,
    expression: coef.map((c, k) => `${fmt(c)} * x^${k}`).join(" + "),
  };
}

/** Models fitted by transforming to a straight line (the same way the TI-84 does). */
export function transformedRegression(xs, ys, model) {
  pairs(xs, ys, 3);
  let tx = xs, ty = ys;
  if (model === "exponential" || model === "power") {
    check(ys.every((v) => v > 0), `${model} regression needs every y value to be positive`);
    ty = ys.map(Math.log);
  }
  if (model === "power" || model === "logarithmic") {
    check(xs.every((v) => v > 0), `${model} regression needs every x value to be positive`);
    tx = xs.map(Math.log);
  }
  const lin = linearRegression(tx, ty);
  let a, b, predict, equation, expression;
  if (model === "exponential") {
    a = Math.exp(lin.a); b = Math.exp(lin.b);
    predict = (x) => a * b ** x;
    equation = `ŷ = ${fmt(a)} · ${fmt(b)}^x`; expression = `${fmt(a)} * ${fmt(b)}^x`;
  } else if (model === "power") {
    a = Math.exp(lin.a); b = lin.b;
    predict = (x) => a * x ** b;
    equation = `ŷ = ${fmt(a)} · x^${fmt(b)}`; expression = `${fmt(a)} * x^${fmt(b)}`;
  } else if (model === "logarithmic") {
    a = lin.a; b = lin.b;
    predict = (x) => a + b * Math.log(x);
    equation = `ŷ = ${fmt(a)} + ${fmt(b)} ln x`; expression = `${fmt(a)} + ${fmt(b)} * log(x)`;
  } else {
    throw new MathError("unknown model");
  }
  const residuals = xs.map((x, i) => ys[i] - predict(x));
  return { model, n: xs.length, a, b, r: lin.r, r2: lin.r2, residuals, predict, equation, expression };
}

/** Fit any model by name. */
export function regression(xs, ys, model = "linear") {
  if (model === "linear") return linearRegression(xs, ys);
  if (model === "quadratic") return polyRegression(xs, ys, 2);
  if (model === "cubic") return polyRegression(xs, ys, 3);
  return transformedRegression(xs, ys, model);
}
