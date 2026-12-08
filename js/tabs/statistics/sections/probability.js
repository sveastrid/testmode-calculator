// Probability: counting, discrete random variables, probability rules, Bayes and random numbers.
import { h, toast } from "../../../ui/dom.js";
import { Form, resultTable, fmt, miniGraph, fitWindow } from "../../../ui/form.js";
import { subMenu } from "../common.js";
import { factorial, nPr, nCr } from "../../../math/distributions.js";
import { discreteRV, probabilityRules, bayes } from "../../../math/describe.js";

export default {
  id: "probability",
  label: "Probability",
  render(box, core, state) {
    subMenu(box, [
      {
        id: "count", label: "Counting", build: (el) => {
          const f = new Form(core, { title: "Counting", note: "Also typeable anywhere: n!, nPr(n, r), nCr(n, r).", state: (state.count ||= {}), onSubmit: (v) => resultTable(core, [
            [`${fmt(core, v.n)}!`, factorial(v.n)],
            [`nPr: ordered arrangements of ${fmt(core, v.r)} from ${fmt(core, v.n)}`, nPr(v.n, v.r), "key-row"],
            [`nCr: groups of ${fmt(core, v.r)} from ${fmt(core, v.n)}`, nCr(v.n, v.r), "key-row"],
          ]) });
          f.number("n", "n (total items)", "10").number("r", "r (items chosen)", "3");
          el.append(f.el);
        },
      },
      {
        id: "rv", label: "Discrete random variable", build: (el) => {
          const f = new Form(core, { title: "Discrete random variable", state: (state.rv ||= {}), onSubmit: (v) => {
            const xs = v.rvmode === "lists" ? core.lists.numbers(v.xl) : v.xs;
            const ps = v.rvmode === "lists" ? core.lists.numbers(v.pl) : v.ps;
            const r = discreteRV(xs, ps);
            return h("div", {},
              r.sumsToOne ? null : h("div", { class: "conditions warn" }, `⚠ The probabilities add up to ${fmt(core, r.total)}, not 1. Check your entries.`),
              resultTable(core, [["E(X) = μ", r.mean, "key-row"], ["Var(X) = σ²", r.variance], ["SD(X) = σ", r.sd, "key-row"], ["Σ P(x)", r.total]]),
              miniGraph(core, [{ id: "rv-bars", type: "histogram", bins: xs.map((x, i) => ({ low: x - 0.4, high: x + 0.4, count: ps[i] })), color: "#2563eb" }],
                fitWindow([Math.min(...xs) - 0.6, Math.max(...xs) + 0.6], [0, Math.max(...ps)], 0.08)));
          } });
          f.modeSwitch("rvmode", [["typed", "Type values"], ["lists", "Use lists"]], "typed")
            .numbers("xs", "Values of X", "0, 1, 2, 3", { group: "rvmode:typed" })
            .numbers("ps", "Probabilities P(X = x)", "0.1, 0.3, 0.4, 0.2", { group: "rvmode:typed" })
            .list("xl", "List of values", { def: "L1", group: "rvmode:lists" })
            .list("pl", "List of probabilities", { def: "L2", group: "rvmode:lists" });
          el.append(f.el);
        },
      },
      {
        id: "rules", label: "Probability rules", build: (el) => {
          const f = new Form(core, { title: "Probability rules", state: (state.rules ||= {}), onSubmit: (v) => {
            const r = probabilityRules(v.a, v.b, v.ab);
            return resultTable(core, [
              ["P(A or B) = P(A) + P(B) − P(A and B)", r.or, "key-row"],
              ["P(A | B) = P(A and B) / P(B)", r.aGivenB],
              ["P(B | A) = P(A and B) / P(A)", r.bGivenA],
              ["P(not A)", r.notA], ["P(not B)", r.notB],
              ["Independent? (P(A and B) = P(A)·P(B))", r.independent ? `Yes: ${fmt(core, v.a)} × ${fmt(core, v.b)} = ${fmt(core, v.a * v.b)}` : `No: P(A)·P(B) = ${fmt(core, v.a * v.b)}`],
              ["Mutually exclusive? (P(A and B) = 0)", r.mutuallyExclusive ? "Yes" : "No"],
            ]);
          } });
          f.number("a", "P(A)", "0.5").number("b", "P(B)", "0.4").number("ab", "P(A and B)", "0.2");
          el.append(f.el);
        },
      },
      {
        id: "bayes", label: "Bayes' theorem", build: (el) => {
          const f = new Form(core, { title: "Bayes' theorem", note: "P(A | B) = P(B | A)·P(A) / P(B), where P(B) = P(B | A)·P(A) + P(B | not A)·P(not A).", state: (state.bayes ||= {}), onSubmit: (v) => {
            const r = bayes(v.a, v.ba, v.bna);
            return resultTable(core, [["P(B)", r.pB], ["P(A | B)", r.posterior, "key-row"]]);
          } });
          f.number("a", "P(A) (prior)", "0.01").number("ba", "P(B | A)", "0.95").number("bna", "P(B | not A)", "0.05");
          el.append(f.el);
        },
      },
      {
        id: "random", label: "Random numbers", build: (el) => {
          const f = new Form(core, { title: "Random numbers", submitLabel: "Generate", state: (state.random ||= {}), onChange: () => {}, onSubmit: (v) => {
            if (!core.policy.featureAllowed("random")) throw new Error("Random numbers are turned off for this test");
            if (v.seed !== "" && v.seed !== undefined && String(v.seed).trim() !== "") { core.random.seed(Number(v.seed)); core.state.seed = Number(v.seed); }
            const n = v.count;
            let out;
            switch (v.kind) {
              case "rand": out = core.random.rand(n); break;
              case "randInt": out = core.random.randInt(v.p1, v.p2, n); break;
              case "randNorm": out = core.random.randNorm(v.p1, v.p2, n); break;
              case "randBin": out = core.random.randBin(v.p1, v.p2, n); break;
              case "sample": out = core.random.sample(core.lists.numbers(v.src), n); break;
            }
            if (v.store) { core.lists.set(v.store, out); toast(`Stored in ${v.store}`); }
            return h("div", {}, h("p", {}, h("strong", {}, `${out.length} values${v.store ? ` (stored in ${v.store})` : ""}: `)),
              h("p", { class: "stem" }, out.map((x) => fmt(core, x)).join(", ")));
          } });
          f.select("kind", "Kind", [["randInt", "Whole numbers randInt(lower, upper)"], ["rand", "Decimals between 0 and 1"], ["randNorm", "Normal randNorm(μ, σ)"], ["randBin", "Binomial randBin(n, p)"], ["sample", "Sample from a list (no replacement)"]], "randInt")
            .number("p1", "lower / μ / n", "1", { hint: "first input of the chosen kind (ignored for rand and sample)" })
            .number("p2", "upper / σ / p", "6", { hint: "second input (ignored for rand and sample)" })
            .number("count", "How many", "10")
            .list("src", "List to sample from", { def: "L1" })
            .list("store", "Store in list (optional)", { optional: true })
            .text("seed", "Seed (optional)", "", { hint: "same seed = same numbers" });
          el.append(f.el);
        },
      },
    ], state);
  },
};
