// Numerical tools for the Graph tab: zeros, minimums, maximums, intersections,
// slope at a point and area. Pure functions of a JS function f(x).

const safe = (f) => (x) => { try { const y = f(x); return Number.isFinite(y) ? y : NaN; } catch { return NaN; } };

function bisect(f, a, b, fa) {
  for (let i = 0; i < 200; i++) {
    const m = (a + b) / 2;
    if (m === a || m === b) break;
    const fm = f(m);
    if (fm === 0) return m;
    if (Math.sign(fm) === Math.sign(fa)) { a = m; fa = fm; } else b = m;
  }
  return (a + b) / 2;
}

/** All zeros of f in [a, b] (sign changes plus touching zeros). */
export function zeros(fn, a, b, samples = 2000) {
  const f = safe(fn);
  const out = [];
  const dx = (b - a) / samples;
  let x0 = a, y0 = f(a);
  for (let i = 1; i <= samples; i++) {
    const x1 = a + i * dx, y1 = f(x1);
    if (Number.isFinite(y0) && Number.isFinite(y1)) {
      if (y0 === 0) out.push(x0);
      else if (Math.sign(y0) !== Math.sign(y1) && y1 !== 0) {
        const r = bisect(f, x0, x1, y0);
        // Skip jumps across asymptotes: a real zero has a small |f| near it.
        if (Math.abs(f(r)) < 1e-6 * Math.max(1, Math.abs(y0), Math.abs(y1))) out.push(r);
      }
    }
    x0 = x1; y0 = y1;
  }
  if (Number.isFinite(y0) && y0 === 0) out.push(x0);
  // Touching zeros (like x² at 0): local min of |f| that is ~0.
  for (const m of extrema((x) => Math.abs(f(x)), a, b, "min", samples)) {
    if (m.y < 1e-9 && !out.some((z) => Math.abs(z - m.x) < dx)) out.push(m.x);
  }
  return dedupe(out.sort((p, q) => p - q), dx);
}

function golden(f, a, b, findMin) {
  const g = (Math.sqrt(5) - 1) / 2;
  const s = findMin ? 1 : -1;
  let c = b - g * (b - a), d = a + g * (b - a);
  for (let i = 0; i < 120; i++) {
    if (s * f(c) < s * f(d)) b = d; else a = c;
    c = b - g * (b - a); d = a + g * (b - a);
  }
  return (a + b) / 2;
}

/** Local minimums or maximums of f inside (a, b). */
export function extrema(fn, a, b, kind = "min", samples = 2000) {
  const f = safe(fn);
  const s = kind === "min" ? 1 : -1;
  const dx = (b - a) / samples;
  const ys = Array.from({ length: samples + 1 }, (_, i) => f(a + i * dx));
  const out = [];
  for (let i = 1; i < samples; i++) {
    const [p, c, n] = [ys[i - 1], ys[i], ys[i + 1]];
    if (![p, c, n].every(Number.isFinite)) continue;
    if (s * c <= s * p && s * c < s * n) {
      const x = golden(f, a + (i - 1) * dx, a + (i + 1) * dx, kind === "min");
      out.push({ x, y: f(x) });
    }
  }
  return out;
}

export function intersections(f, g, a, b) {
  const F = safe(f), G = safe(g);
  return zeros((x) => F(x) - G(x), a, b).map((x) => ({ x, y: F(x) }));
}

/** Numerical derivative (central difference). */
export function slopeAt(fn, x) {
  const f = safe(fn);
  const hh = 1e-5 * Math.max(1, Math.abs(x));
  return (f(x + hh) - f(x - hh)) / (2 * hh);
}

/** Definite integral by adaptive Simpson's rule. */
export function integrate(fn, a, b, tol = 1e-9) {
  const f = safe(fn);
  const simpson = (a, b, fa, fm, fb) => ((b - a) / 6) * (fa + 4 * fm + fb);
  const rec = (a, b, fa, fm, fb, whole, tol, depth) => {
    const m = (a + b) / 2, lm = (a + m) / 2, rm = (m + b) / 2;
    const flm = f(lm), frm = f(rm);
    const left = simpson(a, m, fa, flm, fm), right = simpson(m, b, fm, frm, fb);
    if (depth > 40 || Math.abs(left + right - whole) <= 15 * tol) return left + right + (left + right - whole) / 15;
    return rec(a, m, fa, flm, fm, left, tol / 2, depth + 1) + rec(m, b, fm, frm, fb, right, tol / 2, depth + 1);
  };
  const fa = f(a), fb = f(b), fm = f((a + b) / 2);
  return rec(a, b, fa, fm, fb, simpson(a, b, fa, fm, fb), tol, 0);
}

function dedupe(xs, eps) {
  const out = [];
  for (const x of xs) if (!out.length || Math.abs(x - out[out.length - 1]) > eps) out.push(x);
  return out;
}
