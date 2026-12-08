// Linear algebra for the Matrices tab: row reduction, rank, null space,
// solving Ax = b, determinants, inverses, characteristic polynomials,
// eigenvalues/eigenvectors and vector tools. Pure math, no screen code.
//
// Whenever every entry is a whole number or a fraction (including decimals
// such as 0.25), the work is done with exact fractions (BigInt), so an RREF
// never shows 0.3333333 where the answer key says 1/3. Otherwise ordinary
// numbers are used, and values within 1e-10 of zero count as zero.

// ---------------------------------------------------------------------------
// Exact fractions
// ---------------------------------------------------------------------------
const babs = (a) => (a < 0n ? -a : a);
function bgcd(a, b) { a = babs(a); b = babs(b); while (b) [a, b] = [b, a % b]; return a; }

export class Q {
  constructor(n, d = 1n) {
    if (d === 0n) throw new Error("Division by zero");
    if (d < 0n) { n = -n; d = -d; }
    const g = bgcd(n, d) || 1n;
    this.n = n / g; this.d = d / g;
  }
  static of(x) { return x instanceof Q ? x : Q.fromNumber(x); }
  /** Exact fraction for a number that is (to double precision) a simple fraction, else null. */
  static fromNumber(x) {
    if (typeof x !== "number" || !Number.isFinite(x)) return null;
    if (Number.isInteger(x)) return new Q(BigInt(x));
    const f = continued(x, 1e6);
    return f ? new Q(BigInt(f[0]), BigInt(f[1])) : null;
  }
  add(o) { return new Q(this.n * o.d + o.n * this.d, this.d * o.d); }
  sub(o) { return new Q(this.n * o.d - o.n * this.d, this.d * o.d); }
  mul(o) { return new Q(this.n * o.n, this.d * o.d); }
  div(o) { if (o.n === 0n) throw new Error("Division by zero"); return new Q(this.n * o.d, this.d * o.n); }
  neg() { return new Q(-this.n, this.d); }
  isZero() { return this.n === 0n; }
  eq(o) { return this.n === o.n && this.d === o.d; }
  toNumber() { return Number(this.n) / Number(this.d); }
  toString() { return this.d === 1n ? String(this.n) : `${this.n}/${this.d}`; }
}

/**
 * Continued-fraction search; returns [num, den] only if it reproduces x to within
 * rounding error (1e-14), so 1/3 and 0.25 count as fractions but √2 and π do not.
 */
function continued(x, maxDen) {
  const sign = x < 0 ? -1 : 1;
  let v = Math.abs(x);
  let h0 = 1, h1 = 0, k0 = 0, k1 = 1;
  for (let i = 0; i < 64; i++) {
    const a = Math.floor(v);
    const h = a * h0 + h1, k = a * k0 + k1;
    if (k > maxDen) break;
    [h0, h1, k0, k1] = [h, h0, k, k0];
    if (Math.abs(Math.abs(x) - h0 / k0) <= 1e-14 * Math.max(1, Math.abs(x))) return [sign * h0, k0];
    const frac = v - a;
    if (frac < 1e-15) break;
    v = 1 / frac;
  }
  return null;
}

// A "field" lets the same algorithm run on exact fractions or on plain numbers.
const EPS = 1e-10;
export const QF = {
  exact: true,
  zero: new Q(0n), one: new Q(1n),
  from: (x) => Q.of(x),
  add: (a, b) => a.add(b), sub: (a, b) => a.sub(b), mul: (a, b) => a.mul(b), div: (a, b) => a.div(b), neg: (a) => a.neg(),
  isZero: (a) => a.isZero(), abs: (a) => babs(a.n), num: (a) => a.toNumber(),
};
export const NF = {
  exact: false,
  zero: 0, one: 1,
  from: (x) => x,
  add: (a, b) => a + b, sub: (a, b) => a - b, mul: (a, b) => a * b, div: (a, b) => a / b, neg: (a) => -a,
  isZero: (a) => Math.abs(a) < EPS, abs: (a) => Math.abs(a), num: (a) => (Math.abs(a) < EPS ? 0 : a),
};

// ---------------------------------------------------------------------------
// Shapes and checks
// ---------------------------------------------------------------------------
export const isMatrix = (M) => Array.isArray(M) && M.length > 0 && M.every((r) => Array.isArray(r) && r.length === M[0].length && r.length > 0);
export const size = (M) => [M.length, M[0].length];
export const sizeText = (M) => `${M.length}×${M[0].length}`;

/** Check that M is a rectangular matrix of real numbers. `name` is used in messages. */
export function check(M, name = "The matrix") {
  if (!Array.isArray(M) || !M.length) throw new Error(`${name} must be a matrix, such as [[1, 2], [3, 4]]`);
  if (!Array.isArray(M[0])) throw new Error(`${name} must be a matrix, not a list. Use {…} lists as vectors on the Vectors page.`);
  if (!isMatrix(M)) throw new Error(`${name} has rows of different lengths`);
  for (const r of M) for (const x of r) if (typeof x !== "number" || !Number.isFinite(x)) throw new Error(`${name} has an entry that is not a real number`);
  return M;
}
export function checkSquare(M, name = "The matrix", what = "this") {
  check(M, name);
  if (M.length !== M[0].length) throw new Error(`${name} is ${sizeText(M)}, but ${what} needs a square matrix`);
  return M;
}

/** Pick exact fractions when every entry is a simple fraction, else numbers. */
export function fieldFor(...mats) {
  for (const M of mats) for (const r of M) for (const x of r) if (Q.fromNumber(x) === null) return NF;
  return QF;
}
const lift = (M, F) => M.map((r) => r.map((x) => F.from(x)));
const lower = (M, F) => M.map((r) => r.map((x) => F.num(x)));
const clean = (x) => (Math.abs(x) < EPS ? 0 : x);

export const identity = (n) => Array.from({ length: n }, (_, i) => Array.from({ length: n }, (_, j) => (i === j ? 1 : 0)));
export const transpose = (M) => M[0].map((_, j) => M.map((r) => r[j]));
export const column = (M, j) => M.map((r) => r[j]);

// ---------------------------------------------------------------------------
// Row reduction
// ---------------------------------------------------------------------------
/**
 * Row reduce in field F. reduced=true gives RREF, false gives a row echelon
 * form with leading 1s (the textbook REF; it is not unique).
 * Pivots are chosen the way students do it by hand: the first non-zero entry
 * going down the column (for plain numbers, the largest, to limit rounding).
 */
function reduce(M0, F, reduced = true, limitCols = Infinity) {
  const M = M0.map((r) => r.slice());
  const [m, n] = size(M);
  const pivots = [];
  let row = 0;
  for (let col = 0; col < Math.min(n, limitCols) && row < m; col++) {
    let p = -1;
    if (F.exact) { for (let i = row; i < m; i++) if (!F.isZero(M[i][col])) { p = i; break; } }
    else { let best = EPS; for (let i = row; i < m; i++) if (Math.abs(M[i][col]) > best) { best = Math.abs(M[i][col]); p = i; } }
    if (p < 0) { if (!F.exact) for (let i = row; i < m; i++) M[i][col] = 0; continue; }
    if (p !== row) [M[p], M[row]] = [M[row], M[p]];
    const pv = M[row][col];
    M[row] = M[row].map((x) => F.div(x, pv));
    for (let i = reduced ? 0 : row + 1; i < m; i++) {
      if (i === row || F.isZero(M[i][col])) continue;
      const k = M[i][col];
      M[i] = M[i].map((x, j) => F.sub(x, F.mul(k, M[row][j])));
      if (!F.exact) M[i][col] = 0;
    }
    pivots.push(col);
    row++;
  }
  return { R: M, pivots };
}

export function rref(M) {
  check(M);
  const F = fieldFor(M);
  const { R, pivots } = reduce(lift(M, F), F, true);
  return { matrix: lower(R, F), pivots, exact: F.exact };
}
export function ref(M) {
  check(M);
  const F = fieldFor(M);
  const { R, pivots } = reduce(lift(M, F), F, false);
  return { matrix: lower(R, F), pivots, exact: F.exact };
}
export const rank = (M) => rref(M).pivots.length;
export const freeColumns = (n, pivots) => Array.from({ length: n }, (_, j) => j).filter((j) => !pivots.includes(j));

/** Basis of the null space, as a list of vectors (each scaled to whole numbers when exact). */
export function nullspace(M) {
  check(M);
  const F = fieldFor(M);
  return nullspaceF(lift(M, F), F).map((v) => lowerVec(v, F));
}
function nullspaceF(M, F) {
  const n = M[0].length;
  const { R, pivots } = reduce(M, F, true);
  return freeColumns(n, pivots).map((f) => {
    const v = Array(n).fill(F.zero);
    v[f] = F.one;
    pivots.forEach((pc, i) => { v[pc] = F.neg(R[i][f]); });
    return F.exact ? wholeVector(v) : v;
  });
}
/** Scale an exact vector to the smallest whole numbers, first non-zero entry positive. */
function wholeVector(v) {
  let l = 1n;
  for (const x of v) l = (l * x.d) / bgcd(l, x.d);
  let ints = v.map((x) => (x.n * l) / x.d);
  const g = ints.reduce((a, b) => bgcd(a, b), 0n) || 1n;
  ints = ints.map((x) => x / g);
  const first = ints.find((x) => x !== 0n);
  if (first !== undefined && first < 0n) ints = ints.map((x) => -x);
  return ints.map((x) => new Q(x));
}
const lowerVec = (v, F) => v.map((x) => F.num(x));
const normalizeVec = (v) => {
  const nrm = Math.hypot(...v);
  if (!nrm) return v;
  let s = v.map((x) => clean(x / nrm));
  const first = s.find((x) => x !== 0);
  if (first < 0) s = s.map((x) => -x || 0);
  return s;
};

/** Column space basis: the pivot columns of the original matrix. */
export function colspace(M) { const { pivots } = rref(M); return pivots.map((j) => column(M, j)); }
/** Row space basis: the non-zero rows of the RREF. */
export function rowspace(M) { const { matrix, pivots } = rref(M); return matrix.slice(0, pivots.length); }

// ---------------------------------------------------------------------------
// Elementary row operations (rows counted from 1, like a TI-84)
// ---------------------------------------------------------------------------
function rowIndex(M, i, label = "row") {
  if (!Number.isInteger(i) || i < 1 || i > M.length) throw new Error(`The ${label} number must be a whole number from 1 to ${M.length}`);
  return i - 1;
}
export function rowSwap(M, i, j) { check(M); const a = rowIndex(M, i), b = rowIndex(M, j); const R = M.map((r) => r.slice()); [R[a], R[b]] = [R[b], R[a]]; return R; }
export function multR(k, M, i) {
  check(M); const a = rowIndex(M, i);
  if (typeof k !== "number") throw new Error("The multiplier must be a number");
  if (k === 0) throw new Error("Multiplying a row by 0 is not a valid row operation");
  return M.map((r, idx) => (idx === a ? r.map((x) => exactMul(k, x)) : r.slice()));
}
/** Add k × row i to row j. */
export function mRowAdd(k, M, i, j) {
  check(M); const a = rowIndex(M, i), b = rowIndex(M, j);
  if (a === b) throw new Error("Choose two different rows");
  return M.map((r, idx) => (idx === b ? r.map((x, c) => exactAdd(x, exactMul(k, M[a][c]))) : r.slice()));
}
// Keep simple fractions exact through row operations (1/3 + 1/3 = 2/3, not 0.6666…7).
function exactMul(a, b) { const qa = Q.fromNumber(a), qb = Q.fromNumber(b); return qa && qb ? qa.mul(qb).toNumber() : a * b; }
function exactAdd(a, b) { const qa = Q.fromNumber(a), qb = Q.fromNumber(b); return qa && qb ? qa.add(qb).toNumber() : clean(a + b); }

export function augment(A, B) {
  check(A, "The first matrix"); check(B, "The second matrix");
  if (A.length !== B.length) throw new Error(`Can't augment a ${sizeText(A)} and a ${sizeText(B)} matrix: they need the same number of rows`);
  return A.map((r, i) => [...r, ...B[i]]);
}

/** Build a matrix whose columns are the given lists (shorter lists are padded with 0). */
export function listsToMatrix(lists) {
  if (!lists.length) throw new Error("Give at least one list");
  const m = Math.max(...lists.map((l) => l.length));
  if (!m) throw new Error("The lists are empty");
  return Array.from({ length: m }, (_, i) => lists.map((l) => l[i] ?? 0));
}
export function matrixColumn(M, col) {
  check(M);
  if (!Number.isInteger(col) || col < 1 || col > M[0].length) throw new Error(`The column number must be from 1 to ${M[0].length}`);
  return column(M, col - 1);
}

// ---------------------------------------------------------------------------
// Determinant, inverse, trace
// ---------------------------------------------------------------------------
export function det(M) {
  checkSquare(M, "The matrix", "det");
  const F = fieldFor(M);
  const A = lift(M, F);
  const n = A.length;
  let d = F.one;
  for (let c = 0; c < n; c++) {
    let p = -1;
    if (F.exact) { for (let i = c; i < n; i++) if (!F.isZero(A[i][c])) { p = i; break; } }
    else { let best = 0; for (let i = c; i < n; i++) if (Math.abs(A[i][c]) > best) { best = Math.abs(A[i][c]); p = i; } }
    if (p < 0 || (!F.exact && Math.abs(A[p][c]) < 1e-300)) return 0;
    if (p !== c) { [A[p], A[c]] = [A[c], A[p]]; d = F.neg(d); }
    d = F.mul(d, A[c][c]);
    for (let i = c + 1; i < n; i++) {
      if (F.isZero(A[i][c]) && F.exact) continue;
      const k = F.div(A[i][c], A[c][c]);
      for (let j = c; j < n; j++) A[i][j] = F.sub(A[i][j], F.mul(k, A[c][j]));
    }
  }
  if (F.exact) return F.num(d);
  // Relative zero test for floating-point input.
  const scale = M.reduce((s, r) => s * Math.max(1e-300, Math.hypot(...r)), 1);
  return Math.abs(d) < 1e-12 * scale ? 0 : d;
}

export function inverse(M, name = "The matrix") {
  checkSquare(M, name, "an inverse");
  const n = M.length;
  const F = fieldFor(M);
  const { R, pivots } = reduce(lift(augment(M, identity(n)), F), F, true, n);
  if (pivots.length < n) throw new Error(`${name} has no inverse: its determinant is 0`);
  return lower(R.map((r) => r.slice(n)), F);
}

export function trace(M) { checkSquare(M, "The matrix", "trace"); return M.reduce((s, r, i) => s + r[i], 0); }

export function multiply(A, B) {
  if (A[0].length !== B.length) throw new Error(`Can't multiply a ${sizeText(A)} by a ${sizeText(B)} matrix: the columns of the first must match the rows of the second`);
  const F = fieldFor(A, B);
  const a = lift(A, F), b = lift(B, F);
  return a.map((r) => b[0].map((_, j) => F.num(r.reduce((s, x, k) => F.add(s, F.mul(x, b[k][j])), F.zero))));
}

// ---------------------------------------------------------------------------
// Matrix properties
// ---------------------------------------------------------------------------
const close = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(a), Math.abs(b));
export const isSquare = (M) => M.length === M[0].length;
export const isSymmetric = (M) => isSquare(M) && M.every((r, i) => r.every((x, j) => close(x, M[j][i])));
export const isDiagonal = (M) => isSquare(M) && M.every((r, i) => r.every((x, j) => i === j || Math.abs(x) < EPS));
export const isUpperTriangular = (M) => isSquare(M) && M.every((r, i) => r.every((x, j) => j >= i || Math.abs(x) < EPS));
export const isLowerTriangular = (M) => isSquare(M) && M.every((r, i) => r.every((x, j) => j <= i || Math.abs(x) < EPS));
export function isOrthogonal(M) {
  if (!isSquare(M)) return false;
  const P = multiply(transpose(M), M);
  return P.every((r, i) => r.every((x, j) => close(x, i === j ? 1 : 0, 1e-9)));
}
export const isInvertible = (M) => isSquare(M) && rank(M) === M.length;

// ---------------------------------------------------------------------------
// Solving Ax = b
// ---------------------------------------------------------------------------
/**
 * Solve from an augmented matrix [A | b] (last column = right-hand side).
 * Returns { kind: "unique" | "infinite" | "none", x?, particular?, directions?,
 *           free?, pivots, rref, inconsistentRow? }  (rows/columns counted from 0).
 */
export function solveAugmented(Aug) {
  check(Aug, "The augmented matrix");
  const n = Aug[0].length - 1;
  if (n < 1) throw new Error("The augmented matrix needs at least two columns (coefficients and the right-hand side)");
  const F = fieldFor(Aug);
  const { R, pivots } = reduce(lift(Aug, F), F, true, n);
  const out = { pivots, rref: lower(R, F), exact: F.exact, unknowns: n };
  for (let i = pivots.length; i < R.length; i++) {
    if (!F.isZero(R[i][n])) return { ...out, kind: "none", inconsistentRow: i };
  }
  const free = freeColumns(n, pivots);
  const particular = Array(n).fill(F.zero);
  pivots.forEach((pc, i) => { particular[pc] = R[i][n]; });
  if (!free.length) return { ...out, kind: "unique", x: lowerVec(particular, F) };
  const directions = free.map((f) => {
    const v = Array(n).fill(F.zero);
    v[f] = F.one;
    pivots.forEach((pc, i) => { v[pc] = F.neg(R[i][f]); });
    return lowerVec(v, F);
  });
  return { ...out, kind: "infinite", particular: lowerVec(particular, F), directions, free };
}
export function solve(A, b) {
  check(A, "The coefficient matrix");
  let B = b;
  if (Array.isArray(b) && !Array.isArray(b[0])) B = b.map((x) => [x]);
  check(B, "The right-hand side");
  if (B[0].length !== 1) throw new Error("The right-hand side must be one column");
  if (B.length !== A.length) throw new Error(`The coefficient matrix has ${A.length} rows but the right-hand side has ${B.length}`);
  return solveAugmented(augment(A, B));
}

const PARAMS = ["t", "s", "r", "u", "v", "w", "p", "q"];
/** Parameter names for free variables: t, s, r, … then t1, t2, … */
export const paramNames = (k) => (k <= PARAMS.length ? PARAMS.slice(0, k) : Array.from({ length: k }, (_, i) => `t${i + 1}`));

/**
 * The general solution as lines of text, e.g. ["x₁ = 2 − t", "x₂ = t"].
 * fmt formats one number (default: fractions when exact).
 */
export function parametricLines(sol, names, fmt = defaultFmt) {
  const params = paramNames(sol.free.length);
  return names.map((nm, j) => {
    const fi = sol.free.indexOf(j);
    if (fi >= 0) return `${nm} = ${params[fi]}`;
    return `${nm} = ${linearText(sol.particular[j], sol.directions.map((d) => d[j]), params, fmt)}`;
  });
}
function linearText(c, coefs, params, fmt) {
  const terms = [];
  if (Math.abs(c) > EPS) terms.push([c, ""]);
  coefs.forEach((k, i) => { if (Math.abs(k) > EPS) terms.push([k, params[i]]); });
  if (!terms.length) return "0";
  return terms.map(([k, p], idx) => {
    const neg = k < 0, a = Math.abs(k);
    const body = p ? (close(a, 1) ? p : `${fmt(a)}${p}`) : fmt(a);
    if (idx === 0) return neg ? `−${body}` : body;
    return `${neg ? "−" : "+"} ${body}`;
  }).join(" ");
}
export function defaultFmt(x) {
  const q = Q.fromNumber(x);
  if (q && q.d <= 10000n) return q.toString().replace(/^-/, "−");
  return String(+x.toPrecision(10)).replace(/^-/, "−");
}

/** Least-squares solution of Ax ≈ b (solves AᵀA x = Aᵀb). */
export function leastSquares(A, b) {
  const At = transpose(A);
  const B = Array.isArray(b[0]) ? b : b.map((x) => [x]);
  const sol = solve(multiply(At, A), multiply(At, B));
  if (sol.kind !== "unique") throw new Error("The columns of the matrix are dependent, so there is no single least-squares solution");
  const fit = multiply(A, sol.x.map((x) => [x]));
  const residual = B.map((r, i) => clean(r[0] - fit[i][0]));
  return { x: sol.x, residual, residualNorm: Math.hypot(...residual) };
}

// ---------------------------------------------------------------------------
// Characteristic polynomial and eigenvalues
// ---------------------------------------------------------------------------
/**
 * Coefficients of det(λI − A), highest power first: [1, c1, …, cn].
 * Uses the Faddeev–LeVerrier method (exact for fraction entries).
 */
export function charpoly(M) {
  checkSquare(M, "The matrix", "a characteristic polynomial");
  const F = fieldFor(M);
  return lower([charpolyF(lift(M, F), F)], F)[0];
}
function charpolyF(A, F) {
  const n = A.length;
  const c = [F.one];
  let Mk = A.map((r) => r.map(() => F.zero)); // M0 = 0
  for (let k = 1; k <= n; k++) {
    // M_k = A·M_{k−1} + c_{k−1}·I ;  c_k = −tr(A·M_k)/k
    const AM = A.map((r) => Mk[0].map((_, j) => r.reduce((s, x, t) => F.add(s, F.mul(x, Mk[t][j])), F.zero)));
    Mk = AM.map((r, i) => r.map((x, j) => (i === j ? F.add(x, c[k - 1]) : x)));
    const AMk = A.map((r) => Mk[0].map((_, j) => r.reduce((s, x, t) => F.add(s, F.mul(x, Mk[t][j])), F.zero)));
    let tr = F.zero;
    for (let i = 0; i < n; i++) tr = F.add(tr, AMk[i][i]);
    c.push(F.div(F.neg(tr), F.from(k)));
  }
  return c;
}

/** Polynomial as text, e.g. "λ² − 5λ − 2". */
export function polyText(coefs, v = "λ", fmt = defaultFmt) {
  const n = coefs.length - 1;
  const sup = (k) => String(k).replace(/\d/g, (d) => "⁰¹²³⁴⁵⁶⁷⁸⁹"[d]);
  const parts = [];
  coefs.forEach((c, i) => {
    const p = n - i;
    if (Math.abs(c) < EPS) return;
    const neg = c < 0, a = Math.abs(c);
    const varPart = p === 0 ? "" : p === 1 ? v : `${v}${sup(p)}`;
    const body = varPart ? (close(a, 1) ? varPart : `${fmt(a)}${varPart}`) : fmt(a);
    parts.push(parts.length ? `${neg ? "−" : "+"} ${body}` : `${neg ? "−" : ""}${body}`);
  });
  return parts.join(" ") || "0";
}
/** Same polynomial typed for the Graph tab, in x. */
export function polyExpr(coefs, v = "x") {
  const n = coefs.length - 1;
  return coefs.map((c, i) => [c, n - i]).filter(([c]) => Math.abs(c) > EPS)
    .map(([c, p]) => {
      const a = Math.abs(c), pw = p ? `${v}${p > 1 ? `^${p}` : ""}` : "";
      const k = defaultFmt(a).replace("−", "");
      return `${c < 0 ? "-" : "+"}${p && close(a, 1) ? pw : p ? `${k.includes("/") ? `(${k})` : k}*${pw}` : k}`;
    })
    .join("").replace(/^\+/, "") || "0";
}

/** All roots of a real polynomial (highest power first) by the Durand–Kerner method. */
export function polyRoots(coefs) {
  let c = coefs.slice();
  while (c.length > 1 && Math.abs(c[0]) < EPS) c.shift();
  const n = c.length - 1;
  if (n < 1) return [];
  c = c.map((x) => x / c[0]);
  const mul = (a, b) => [a[0] * b[0] - a[1] * b[1], a[0] * b[1] + a[1] * b[0]];
  const div = (a, b) => { const d = b[0] * b[0] + b[1] * b[1] || 1e-300; return [(a[0] * b[0] + a[1] * b[1]) / d, (a[1] * b[0] - a[0] * b[1]) / d]; };
  const evalP = (z) => c.reduce((acc, k) => { const m = mul(acc, z); return [m[0] + k, m[1]]; }, [0, 0]);
  const R = 1 + Math.max(...c.slice(1).map(Math.abs));
  let z = Array.from({ length: n }, (_, k) => { const a = (2 * Math.PI * k) / n + 0.4; return [R * Math.cos(a), R * Math.sin(a)]; });
  for (let it = 0; it < 2000; it++) {
    let moved = 0;
    z = z.map((zi, i) => {
      let den = [1, 0];
      z.forEach((zj, j) => { if (j !== i) den = mul(den, [zi[0] - zj[0], zi[1] - zj[1]]); });
      const step = div(evalP(zi), den);
      moved = Math.max(moved, Math.hypot(...step));
      return [zi[0] - step[0], zi[1] - step[1]];
    });
    if (moved < 1e-15) break;
  }
  return z.map(([re, im]) => ({ re: clean(re), im: Math.abs(im) < 1e-7 * Math.max(1, Math.abs(re)) ? 0 : im }));
}

/** A simple fraction within 1e-6 of x (eigenvalues from root finding are only that accurate), or null. */
function nearFraction(x) {
  const sign = x < 0 ? -1n : 1n;
  let v = Math.abs(x), h0 = 1, h1 = 0, k0 = 0, k1 = 1;
  for (let i = 0; i < 30; i++) {
    const a = Math.floor(v);
    const h = a * h0 + h1, k = a * k0 + k1;
    if (k > 10000) break;
    [h0, h1, k0, k1] = [h, h0, k, k0];
    if (Math.abs(Math.abs(x) - h0 / k0) <= 1e-6 * Math.max(1, Math.abs(x))) return new Q(sign * BigInt(h0), BigInt(k0));
    const frac = v - a;
    if (frac < 1e-12) break;
    v = 1 / frac;
  }
  return null;
}
const evalQ = (coefs, x) => coefs.reduce((acc, k) => acc.mul(x).add(k), new Q(0n));

/**
 * Eigenvalues with multiplicities, plus eigenvectors.
 * `numeric` (optional) is [{ value, vector }] from another solver (e.g. math.js eigs);
 * it is used for eigenvalues that are not fractions. Fraction eigenvalues are found
 * exactly, and their eigenvectors are a basis of the eigenspace in whole numbers.
 * Returns [{ value: number | {re, im}, multiplicity, exact, vectors: [[…]] }]
 */
export function eigen(M, numeric = null) {
  checkSquare(M, "The matrix", "eigenvalues");
  const n = M.length;
  const F = fieldFor(M);
  const cp = charpolyF(lift(M, F), F);
  const cpNum = cp.map((x) => F.num(x));
  const raw = numeric?.length ? numeric.map((e) => toComplex(e.value)) : polyRoots(cpNum);
  // Snap values that are exact fractions (checked by plugging into the exact polynomial).
  const found = [];
  for (const r of raw) {
    let value = r.im === 0 ? r.re : r, exact = false, q = null;
    if (r.im === 0 && F.exact) {
      const cand = nearFraction(r.re);
      if (cand && evalQ(cp, cand).isZero()) { q = cand; value = cand.toNumber(); exact = true; }
    }
    const same = found.find((f) => (exact && f.q ? f.q.eq(q) : sameValue(f.value, value)));
    if (same) same.multiplicity++; else found.push({ value, q, exact, multiplicity: 1 });
  }
  found.sort((a, b) => re(b.value) - re(a.value) || im(b.value) - im(a.value));
  for (const f of found) {
    if (f.exact) {
      const A = lift(M, QF).map((r, i) => r.map((x, j) => (i === j ? x.sub(f.q) : x)));
      f.vectors = nullspaceF(A, QF).map((v) => v.map((x) => x.toNumber()));
    } else if (numeric) {
      f.vectors = numeric.filter((e) => sameValue(toComplex(e.value), toComplex(f.value), 1e-6)).map((e) => normalizeAny(e.vector));
    } else if (typeof f.value === "number") {
      const A = M.map((r, i) => r.map((x, j) => (i === j ? x - f.value : x)));
      f.vectors = approxNull(A).map(normalizeVec);
    } else f.vectors = [];
    delete f.q;
  }
  return { values: found, charpoly: cpNum, exact: F.exact, n };
}
const re = (v) => (typeof v === "number" ? v : v.re);
const im = (v) => (typeof v === "number" ? 0 : v.im);
const toComplex = (v) => (typeof v === "number" ? { re: v, im: 0 } : { re: v.re, im: v.im });
function sameValue(a, b, tol = 1e-7) { return Math.abs(re(a) - re(b)) <= tol * Math.max(1, Math.abs(re(a))) && Math.abs(im(a) - im(b)) <= tol * Math.max(1, Math.abs(im(a))); }
function normalizeAny(v) {
  const flat = v.map((x) => (Array.isArray(x) ? x[0] : x));
  if (flat.every((x) => typeof x === "number" || x.im === 0 || Math.abs(x.im) < 1e-12)) return normalizeVec(flat.map((x) => (typeof x === "number" ? x : x.re)));
  // Complex: scale so the first non-zero entry is 1.
  const c = flat.map(toComplex);
  const p = c.find((z) => Math.hypot(z.re, z.im) > 1e-12) || { re: 1, im: 0 };
  const d = p.re * p.re + p.im * p.im;
  return c.map((z) => {
    const r = clean((z.re * p.re + z.im * p.im) / d), i = clean((z.im * p.re - z.re * p.im) / d);
    return i === 0 ? r : { re: r, im: i };
  });
}
/** Null space with a looser tolerance, for approximate eigenvalues. */
function approxNull(A) {
  const scale = Math.max(1, ...A.flat().map(Math.abs));
  const B = A.map((r) => r.map((x) => x / scale));
  const m = B.length, n = B[0].length, R = B.map((r) => r.slice()), pivots = [];
  let row = 0;
  for (let col = 0; col < n && row < m; col++) {
    let p = -1, best = 1e-7;
    for (let i = row; i < m; i++) if (Math.abs(R[i][col]) > best) { best = Math.abs(R[i][col]); p = i; }
    if (p < 0) continue;
    [R[p], R[row]] = [R[row], R[p]];
    const pv = R[row][col];
    R[row] = R[row].map((x) => x / pv);
    for (let i = 0; i < m; i++) if (i !== row) { const k = R[i][col]; R[i] = R[i].map((x, j) => x - k * R[row][j]); }
    pivots.push(col); row++;
  }
  return freeColumns(n, pivots).map((f) => { const v = Array(n).fill(0); v[f] = 1; pivots.forEach((pc, i) => { v[pc] = -R[i][f]; }); return v; });
}

// ---------------------------------------------------------------------------
// Vectors
// ---------------------------------------------------------------------------
/** Turn a list, a 1-column or a 1-row matrix into a plain vector. */
export function toVector(v, name = "The vector") {
  if (Array.isArray(v) && v.length && !Array.isArray(v[0])) {
    if (!v.every((x) => typeof x === "number")) throw new Error(`${name} has an entry that is not a number`);
    return v.slice();
  }
  if (isMatrix(v)) {
    if (v[0].length === 1) return v.map((r) => r[0]);
    if (v.length === 1) return v[0].slice();
    throw new Error(`${name} is a ${sizeText(v)} matrix. A vector is a list {1, 2, 3} or a matrix with one column.`);
  }
  throw new Error(`${name} must be a vector, such as {1, 2, 3}`);
}
const sameLength = (u, v) => { if (u.length !== v.length) throw new Error(`The vectors have different lengths (${u.length} and ${v.length})`); };
const exactDot = (u, v) => {
  const F = fieldFor([u, v]);
  return F.num(u.reduce((s, x, i) => F.add(s, F.mul(F.from(x), F.from(v[i]))), F.zero));
};
export function dot(u, v) { sameLength(u, v); return exactDot(u, v); }
export function cross(u, v) {
  if (u.length !== 3 || v.length !== 3) throw new Error("The cross product needs two vectors with 3 entries");
  const F = fieldFor([u, v]);
  const [a, b] = [u.map(F.from), v.map(F.from)];
  const c = (i, j) => F.sub(F.mul(a[i], b[j]), F.mul(a[j], b[i]));
  return [c(1, 2), c(2, 0), c(0, 1)].map(F.num);
}
export const norm = (u) => Math.sqrt(exactDot(u, u));
export function unitVector(u) { const n = norm(u); if (n < EPS) throw new Error("The zero vector has no direction"); return u.map((x) => clean(x / n)); }
/** Angle between u and v in radians. */
export function angle(u, v) {
  sameLength(u, v);
  const nu = norm(u), nv = norm(v);
  if (nu < EPS || nv < EPS) throw new Error("The angle with the zero vector is not defined");
  return Math.acos(Math.max(-1, Math.min(1, dot(u, v) / (nu * nv))));
}
/** Projection of u onto v. */
export function proj(u, v) {
  sameLength(u, v);
  const vv = dot(v, v);
  if (Math.abs(vv) < EPS) throw new Error("Can't project onto the zero vector");
  const F = fieldFor([u, v]);
  const k = F.div(F.from(dot(u, v)), F.from(vv));
  return v.map((x) => F.num(F.mul(k, F.from(x))));
}
/**
 * Are the vectors linearly independent? If not, gives whole-number weights c
 * with c₁v₁ + c₂v₂ + … = 0.
 */
export function independence(vectors) {
  if (vectors.length < 1) throw new Error("Give at least one vector");
  vectors.forEach((v) => sameLength(vectors[0], v));
  const A = transpose(vectors);
  const r = rank(A);
  const out = { independent: r === vectors.length, rank: r };
  if (!out.independent) out.dependency = nullspace(A)[0];
  return out;
}
