// Seeded random numbers, so a class can reproduce the same "random" sample.
import { MathError } from "./distributions.js";

const check = (ok, msg) => { if (!ok) throw new MathError(msg); };

/** Small, fast seeded generator (mulberry32). */
export class Random {
  constructor(seed) { this.seed(seed ?? Date.now()); }
  seed(s) { this.state = (Math.floor(Math.abs(s)) * 2654435761) >>> 0 || 1; }
  next() {
    let t = (this.state = (this.state + 0x6d2b79f5) >>> 0);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  rand(count) { return count === undefined ? this.next() : this.many(count, () => this.next()); }
  randInt(lo, hi, count) {
    check(Number.isInteger(lo) && Number.isInteger(hi) && lo <= hi, "randInt needs whole numbers lower ≤ upper");
    const one = () => lo + Math.floor(this.next() * (hi - lo + 1));
    return count === undefined ? one() : this.many(count, one);
  }
  randNorm(mu = 0, sigma = 1, count) {
    check(sigma > 0, "σ must be positive");
    const one = () => {
      let u = 0; while (u === 0) u = this.next();
      return mu + sigma * Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * this.next());
    };
    return count === undefined ? one() : this.many(count, one);
  }
  randBin(n, p, count) {
    check(Number.isInteger(n) && n >= 0 && p >= 0 && p <= 1, "randBin needs whole n ≥ 0 and 0 ≤ p ≤ 1");
    const one = () => { let k = 0; for (let i = 0; i < n; i++) if (this.next() < p) k++; return k; };
    return count === undefined ? one() : this.many(count, one);
  }
  /** Random sample of k items without replacement. */
  sample(list, k) {
    check(Number.isInteger(k) && k >= 0 && k <= list.length, "sample size must be between 0 and the list length");
    const a = list.slice();
    for (let i = 0; i < k; i++) {
      const j = i + Math.floor(this.next() * (a.length - i));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a.slice(0, k);
  }
  many(count, fn) {
    check(Number.isInteger(count) && count >= 1 && count <= 100000, "count must be a whole number from 1 to 100000");
    return Array.from({ length: count }, fn);
  }
}

/** seq(expression-as-function, start, end, step) */
export function seq(fn, start, end, step = 1) {
  check(step !== 0, "step can't be 0");
  check(Math.abs((end - start) / step) <= 100000, "that sequence is too long");
  const out = [];
  if (step > 0) for (let v = start; v <= end + 1e-12; v += step) out.push(fn(v));
  else for (let v = start; v >= end - 1e-12; v += step) out.push(fn(v));
  return out;
}
