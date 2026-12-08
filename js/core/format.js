// Turning numbers into text, following the user's number-format settings.

/** Best fraction approximation by continued fractions. Returns [num, den] or null. */
export function toFraction(x, maxDen = 10000) {
  if (!Number.isFinite(x)) return null;
  if (Number.isInteger(x)) return [x, 1];
  const sign = x < 0 ? -1 : 1;
  let v = Math.abs(x);
  let h0 = 1, h1 = 0, k0 = 0, k1 = 1;
  for (let i = 0; i < 40; i++) {
    const a = Math.floor(v);
    [h0, h1] = [a * h0 + h1, h0];
    [k0, k1] = [a * k0 + k1, k0];
    if (k0 > maxDen) { [h0, k0] = [h1, k1]; break; }
    if (Math.abs(Math.abs(x) - h0 / k0) < 1e-12 * Math.max(1, Math.abs(x))) break;
    const frac = v - a;
    if (frac < 1e-14) break;
    v = 1 / frac;
  }
  if (k0 === 0 || k0 > maxDen) return null;
  if (Math.abs(Math.abs(x) - h0 / k0) > 1e-10 * Math.max(1, Math.abs(x))) return null;
  return [sign * h0, k0];
}

export function fractionText(x, { mixed = false } = {}) {
  const f = toFraction(x);
  if (!f) return null;
  const [n, d] = f;
  if (d === 1) return String(n);
  if (mixed && Math.abs(n) > d) {
    const w = Math.trunc(n / d), r = Math.abs(n % d);
    return `${w} ${r}/${d}`;
  }
  return `${n}/${d}`;
}

/**
 * Format one number.
 * settings: { format: "float" | "fix" | "sci", digits: number }
 */
export function formatNumber(x, settings = {}) {
  if (typeof x !== "number") return String(x);
  if (Number.isNaN(x)) return "undefined";
  if (x === Infinity) return "∞";
  if (x === -Infinity) return "−∞";
  const { format = "float", digits = 4 } = settings;
  if (format === "fix") {
    if (Math.abs(x) >= 1e10 || (x !== 0 && Math.abs(x) < 10 ** -digits / 2 && Math.abs(x) < 1e-3)) return sci(x, digits);
    return minus(x.toFixed(digits));
  }
  if (format === "sci") return sci(x, digits);
  // Float: up to 10 significant digits, like a TI-84.
  if (x === 0) return "0";
  const ax = Math.abs(x);
  if (ax >= 1e10 || ax < 1e-6) return sci(x, 9, true);
  return minus(String(+x.toPrecision(10)));
}

function sci(x, digits, trim = false) {
  let [m, e] = x.toExponential(Math.max(0, Math.min(digits, 14))).split("e");
  if (trim) m = String(+m);
  return `${minus(m)}ᴇ${minus(String(+e))}`;
}
const minus = (s) => s.replace(/^-/, "−");

/** Format any evaluation result (number, list, boolean, complex, …) as text. */
export function formatValue(v, settings = {}, mathjs = null) {
  if (v === undefined || v === null) return "";
  if (typeof v === "number") {
    if (settings.exact) {
      const f = fractionText(v);
      if (f && f.includes("/")) return minus(f);
    }
    return formatNumber(v, settings);
  }
  if (typeof v === "boolean") return v ? "true" : "false";
  if (typeof v === "string") return v;
  if (Array.isArray(v)) {
    if (v.length && Array.isArray(v[0])) return "[" + v.map((r) => "[" + r.map((x) => formatValue(x, settings, mathjs)).join(", ") + "]").join(", ") + "]";
    return "{" + v.map((x) => formatValue(x, settings, mathjs)).join(", ") + "}";
  }
  if (typeof v === "function") return `${v.syntax || "function"} defined`;
  if (v && typeof v === "object" && "re" in v && "im" in v) {
    const re = formatNumber(v.re, settings), im = formatNumber(Math.abs(v.im), settings);
    if (v.re === 0) return `${v.im < 0 ? "−" : ""}${im}i`;
    return `${re} ${v.im < 0 ? "−" : "+"} ${im}i`;
  }
  if (mathjs) return mathjs.format(v, { precision: 10 });
  return String(v);
}

/** A matrix as a bracketed grid (HTML string). Entries follow the number settings. */
export function matrixHtml(M, settings = {}, { pivots = null } = {}) {
  const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  // pivots[i] = column of the pivot in row i (highlighted).
  const rows = M.map((r, i) => "<tr>" + r.map((x, j) => `<td${pivots && pivots[i] === j ? ' class="pivot"' : ""}>${esc(formatValue(x, settings))}</td>`).join("") + "</tr>").join("");
  return `<span class="mat" role="img" aria-label="${M.length} by ${M[0].length} matrix"><table>${rows}</table></span>`;
}
