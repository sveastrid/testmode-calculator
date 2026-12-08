// Statistics functions that can be typed anywhere (for example on the Scientific tab).
import * as D from "../../math/distributions.js";
import * as S from "../../math/describe.js";
import { seq } from "../../math/random.js";

const list = (v, name = "list") => {
  if (!Array.isArray(v)) throw new Error(`${name} must be a list, such as L1 or {1, 2, 3}`);
  return v.flat(Infinity);
};
const tail = (t) => (t === undefined ? "left" : String(t).toLowerCase());

export function statFunctions(core) {
  const rnd = () => core.random;
  const method = () => core.state.settings.quartile;
  const FLAGS = { Distributions: "distributions", Random: "random" };
  return [
    // Distributions
    { name: "normalpdf", args: ["x", "μ=0", "σ=1"], help: "Height of the normal curve at x.", example: "normalpdf(0) = 0.3989", category: "Distributions", fn: D.normalpdf },
    { name: "normalcdf", args: ["lower", "upper", "μ=0", "σ=1"], help: "P(lower ≤ X ≤ upper) for a normal distribution. Use -∞ or ∞ for no bound.", example: "normalcdf(-1.96, 1.96) = 0.95", category: "Distributions", fn: D.normalcdf },
    { name: "invNorm", args: ["area", "μ=0", "σ=1", 'tail="left"'], help: 'Value with the given area to its left. tail can be "left", "right" or "center" (center gives both cut-offs).', example: "invNorm(0.975) = 1.96", category: "Distributions", fn: (a, m, s, t) => D.invNorm(a, m, s, tail(t)) },
    { name: "tpdf", args: ["x", "df"], help: "Height of the t curve at x.", example: "tpdf(0, 10) = 0.3891", category: "Distributions", fn: D.tpdf },
    { name: "tcdf", args: ["lower", "upper", "df"], help: "P(lower ≤ T ≤ upper) for Student's t.", example: "tcdf(-∞, 2, 10) = 0.9633", category: "Distributions", fn: D.tcdf },
    { name: "invT", args: ["area", "df", 'tail="left"'], help: "t value with the given area to its left.", example: "invT(0.975, 10) = 2.2281", category: "Distributions", fn: (a, df, t) => D.invT(a, df, tail(t)) },
    { name: "chi2pdf", args: ["x", "df"], help: "Height of the χ² curve at x. You can also type χ²pdf.", example: "chi2pdf(2, 3) = 0.2076", category: "Distributions", fn: D.chi2pdf },
    { name: "chi2cdf", args: ["lower", "upper", "df"], help: "P(lower ≤ χ² ≤ upper).", example: "chi2cdf(3.84, ∞, 1) = 0.05", category: "Distributions", fn: D.chi2cdf },
    { name: "invChi2", args: ["area", "df", 'tail="left"'], help: "χ² value with the given area to its left.", example: "invChi2(0.95, 5) = 11.0705", category: "Distributions", fn: (a, df, t) => D.invChi2(a, df, tail(t)) },
    { name: "Fpdf", args: ["x", "df1", "df2"], help: "Height of the F curve at x.", example: "Fpdf(1, 5, 10)", category: "Distributions", fn: D.Fpdf },
    { name: "Fcdf", args: ["lower", "upper", "df1", "df2"], help: "P(lower ≤ F ≤ upper).", example: "Fcdf(3.48, ∞, 4, 10) = 0.05", category: "Distributions", fn: D.Fcdf },
    { name: "invF", args: ["area", "df1", "df2", 'tail="left"'], help: "F value with the given area to its left.", example: "invF(0.95, 4, 10) = 3.478", category: "Distributions", fn: (a, d1, d2, t) => D.invF(a, d1, d2, tail(t)) },
    { name: "binompdf", args: ["n", "p", "x"], help: "P(X = x) for a binomial distribution. Leave out x to get the whole list.", example: "binompdf(10, 0.5, 5) = 0.2461", category: "Distributions", fn: D.binompdf },
    { name: "binomcdf", args: ["n", "p", "x"], help: "P(X ≤ x) for a binomial distribution. For other inequalities use the Distributions page.", example: "binomcdf(10, 0.5, 5) = 0.6230", category: "Distributions", fn: D.binomcdf },
    { name: "poissonpdf", args: ["λ", "x"], help: "P(X = x) for a Poisson distribution with mean λ.", example: "poissonpdf(3, 2) = 0.2240", category: "Distributions", fn: D.poissonpdf },
    { name: "poissoncdf", args: ["λ", "x"], help: "P(X ≤ x) for a Poisson distribution.", example: "poissoncdf(3, 2) = 0.4232", category: "Distributions", fn: D.poissoncdf },
    { name: "geometpdf", args: ["p", "x"], help: "P(first success on trial x).", example: "geometpdf(0.2, 3) = 0.128", category: "Distributions", fn: D.geometpdf },
    { name: "geometcdf", args: ["p", "x"], help: "P(first success on or before trial x).", example: "geometcdf(0.2, 3) = 0.488", category: "Distributions", fn: D.geometcdf },
    { name: "uniformpdf", args: ["x", "a", "b"], help: "Height of the continuous uniform distribution on [a, b].", example: "uniformpdf(2, 0, 10) = 0.1", category: "Distributions", fn: D.uniformpdf },
    { name: "uniformcdf", args: ["lower", "upper", "a", "b"], help: "P(lower ≤ X ≤ upper) for a uniform distribution on [a, b].", example: "uniformcdf(2, 5, 0, 10) = 0.3", category: "Distributions", fn: D.uniformcdf },
    { name: "exppdf", args: ["x", "λ"], help: "Exponential density with rate λ.", example: "exppdf(1, 2)", category: "Distributions", fn: D.exppdf },
    { name: "expcdf", args: ["lower", "upper", "λ"], help: "P(lower ≤ X ≤ upper) for an exponential distribution.", example: "expcdf(0, 1, 2) = 0.8647", category: "Distributions", fn: D.expcdf },
    { name: "invExp", args: ["area", "λ"], help: "Exponential value with the given area to its left.", example: "invExp(0.5, 1) = 0.6931", category: "Distributions", fn: D.invExp },
    { name: "hypergeompdf", args: ["N", "K", "n", "x"], help: "P(X = x) drawing n from N items of which K are successes.", example: "hypergeompdf(50, 10, 5, 2) = 0.2098", category: "Distributions", fn: D.hypergeompdf },
    { name: "hypergeomcdf", args: ["N", "K", "n", "x"], help: "P(X ≤ x) for the hypergeometric distribution.", example: "hypergeomcdf(50, 10, 5, 2)", category: "Distributions", fn: D.hypergeomcdf },

    // Describing lists
    { name: "mean", args: ["list"], help: "Average of a list.", example: "mean({2, 4, 9}) = 5", category: "Lists" },
    { name: "median", args: ["list"], help: "Middle value of a list.", example: "median(L1)", category: "Lists" },
    { name: "stdDev", args: ["list"], help: "Sample standard deviation s.", example: "stdDev({2, 4, 4, 4, 5, 5, 7, 9}) = 2.138", category: "Lists", fn: (l) => S.oneVar(list(l)).sx },
    { name: "popStdDev", args: ["list"], help: "Population standard deviation σ.", example: "popStdDev({2, 4, 4, 4, 5, 5, 7, 9}) = 2", category: "Lists", fn: (l) => S.oneVar(list(l)).sigma },
    { name: "variance", args: ["list"], help: "Sample variance s².", example: "variance({1, 2, 3, 4}) = 1.6667", category: "Lists" },
    { name: "sum", args: ["list"], help: "Total of a list.", example: "sum(L1)", category: "Lists" },
    { name: "min", args: ["list"], help: "Smallest value.", example: "min(L1)", category: "Lists" },
    { name: "max", args: ["list"], help: "Largest value.", example: "max(L1)", category: "Lists" },
    { name: "dim", args: ["list"], help: "Number of items in a list.", example: "dim({4, 5, 6}) = 3", category: "Lists", fn: (l) => list(l).length },
    { name: "Q1", args: ["list"], help: "First quartile (uses the quartile method in Settings).", example: "Q1(L1)", category: "Lists", fn: (l) => S.oneVar(list(l), null, method()).q1 },
    { name: "Q3", args: ["list"], help: "Third quartile (uses the quartile method in Settings).", example: "Q3(L1)", category: "Lists", fn: (l) => S.oneVar(list(l), null, method()).q3 },
    { name: "IQR", args: ["list"], help: "Interquartile range Q3 − Q1.", example: "IQR(L1)", category: "Lists", fn: (l) => S.oneVar(list(l), null, method()).iqr },
    { name: "percentile", args: ["list", "p"], help: "Value at the p-th percentile (p from 0 to 100).", example: "percentile(L1, 90)", category: "Lists", fn: (l, p) => S.percentile(list(l), p, null, method()) },
    { name: "zscore", args: ["x", "mean", "sd"], help: "z-score (x − mean) / sd.", example: "zscore(85, 70, 10) = 1.5", category: "Lists", fn: S.zScore },
    { name: "corr", args: ["xlist", "ylist"], help: "Correlation r.", example: "corr(L1, L2)", category: "Lists" },
    { name: "sortA", args: ["list"], help: "List sorted smallest to largest.", example: "sortA({3, 1, 2}) = {1, 2, 3}", category: "Lists", fn: (l) => list(l).slice().sort((a, b) => a - b) },
    { name: "sortD", args: ["list"], help: "List sorted largest to smallest.", example: "sortD({3, 1, 2}) = {3, 2, 1}", category: "Lists", fn: (l) => list(l).slice().sort((a, b) => b - a) },
    { name: "cumSum", args: ["list"], help: "Running totals of a list.", example: "cumSum({1, 2, 3}) = {1, 3, 6}", category: "Lists", fn: (l) => { let s = 0; return list(l).map((v) => (s += v)); } },
    {
      name: "seq", args: ["expression", "variable", "start", "end", "step=1"], help: "Make a list from a formula.", example: "seq(x^2, x, 1, 5) = {1, 4, 9, 16, 25}", category: "Lists",
      rawArgs: true,
      fn: (args, math, scope, engine) => {
        if (args.length < 4) throw new Error("seq needs: expression, variable, start, end (and optional step)");
        const v = args[1].name;
        if (!v) throw new Error("the second input of seq must be a variable name such as x");
        const code = args[0].compile();
        const num = (n) => n.compile().evaluate(scope);
        const start = num(args[2]), end = num(args[3]), step = args[4] ? num(args[4]) : 1;
        const locals = new Map([[v, 0]]);
        const sub = { get: (k) => (locals.has(k) ? locals.get(k) : scope.get(k)), has: (k) => locals.has(k) || scope.has(k), set: (k, val) => locals.set(k, val), keys: () => scope.keys(), delete() {}, clear() {} };
        void engine;
        return seq((x) => { locals.set(v, x); return code.evaluate(sub); }, start, end, step);
      },
    },

    // Random numbers (seeded: set a seed in Settings or with randSeed)
    { name: "rand", args: ["count"], help: "Random number between 0 and 1 (or a list of count of them).", example: "rand(5)", category: "Random", fn: (c) => rnd().rand(c) },
    { name: "randInt", args: ["lower", "upper", "count"], help: "Random whole number from lower to upper.", example: "randInt(1, 6, 10)", category: "Random", fn: (a, b, c) => rnd().randInt(a, b, c) },
    { name: "randNorm", args: ["μ", "σ", "count"], help: "Random values from a normal distribution.", example: "randNorm(100, 15, 20)", category: "Random", fn: (m, s, c) => rnd().randNorm(m, s, c) },
    { name: "randBin", args: ["n", "p", "count"], help: "Random values from a binomial distribution.", example: "randBin(10, 0.5, 5)", category: "Random", fn: (n, p, c) => rnd().randBin(n, p, c) },
    { name: "randSamp", args: ["list", "k"], help: "Random sample of k items from a list, without replacement.", example: "randSamp(L1, 5)", category: "Random", fn: (l, k) => rnd().sample(list(l), k) },
    { name: "randSeed", args: ["seed"], help: "Set the random seed so the same numbers come out again.", example: "randSeed(42)", category: "Random", fn: (s) => { core.state.seed = s; rnd().seed(s); return s; } },
  ].map((f) => ({ ...f, flag: FLAGS[f.category] }));
}
