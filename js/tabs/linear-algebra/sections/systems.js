// Systems: solve Ax = b from A and b, from one augmented matrix, or from
// equations typed the textbook way (2x + y = 5). Says which case it is.
import { h, matrixField, getMatrix, displaySettings, record, matrixResult } from "../ui.js";
import { Form, resultTable } from "../../../ui/form.js";
import { formatValue, matrixHtml } from "../../../core/format.js";
import * as L from "../../../math/linalg.js";
import { solutionText } from "../functions.js";

const CONSTANTS = new Set(["pi", "e", "i", "Infinity", "Ans", "true", "false", "NaN", "phi", "tau"]);
const sub = (k) => String(k).replace(/\d/g, (d) => "₀₁₂₃₄₅₆₇₈₉"[d]);

/**
 * Turn lines like "2x + y − z = 5" into an augmented matrix.
 * Each side is evaluated by the engine, so 1/2x, 3(x − y) and π·z all work.
 */
export function parseEquations(core, text) {
  const lines = text.split(/[\n;]+/).map((l) => l.trim()).filter(Boolean);
  if (!lines.length) throw new Error("Type one equation per line, for example 2x + y = 5");
  if (lines.length > 10) throw new Error("At most 10 equations");
  const names = [];
  const exprs = lines.map((line, k) => {
    const parts = line.replace(/==/g, "=").split("=");
    if (parts.length !== 2 || !parts[0].trim() || !parts[1].trim()) throw new Error(`Equation ${k + 1} needs exactly one = sign`);
    let node;
    try { node = core.engine.parse(`(${parts[0]})-(${parts[1]})`); } catch (e) { throw new Error(`Equation ${k + 1}: ${e.message}`); }
    node.traverse((n, path, parent) => {
      if (n.type !== "SymbolNode" || CONSTANTS.has(n.name) || /^_M/.test(n.name)) return;
      if (parent && parent.type === "FunctionNode" && path === "fn") return;
      if (!names.includes(n.name)) names.push(n.name);
    });
    return { node, line };
  });
  if (!names.length) throw new Error("No unknowns found. Use letters such as x, y and z.");
  if (names.length > 10) throw new Error("At most 10 unknowns");
  const at = (node, vals) => {
    const v = core.engine.evalNode(node, new Map(names.map((nm, i) => [nm, vals[i]])));
    if (typeof v !== "number" || !Number.isFinite(v)) throw new Error("Each side of an equation must give a number");
    return v;
  };
  const rows = exprs.map(({ node }, k) => {
    const zero = names.map(() => 0);
    const c0 = at(node, zero);
    const coefs = names.map((_, j) => at(node, zero.map((_, t) => (t === j ? 1 : 0))) - c0);
    // Linear check at an unusual point.
    const probe = names.map((_, j) => 0.37 + 1.13 * j);
    const lin = c0 + coefs.reduce((s, c, j) => s + c * probe[j], 0);
    if (Math.abs(at(node, probe) - lin) > 1e-8 * Math.max(1, Math.abs(lin))) throw new Error(`Equation ${k + 1} is not linear (no powers, products of unknowns or functions of the unknowns)`);
    return [...coefs.map(snap), snap(-c0)];
  });
  return { aug: rows, names };
}
// Undo tiny rounding from evaluating, e.g. 0.30000000000000004 → 0.3.
const snap = (x) => { const r = +x.toPrecision(12); return Math.abs(r) < 1e-12 ? 0 : r; };

export default {
  id: "systems",
  label: "Systems",
  title: "Solve a linear system Ax = b",
  flag: "solve",
  render(box, core, state) {
    const f = new Form(core, { title: "Solve", state, onSubmit: (v) => {
      let aug, names = null, typed;
      if (v.mode === "ab") {
        const A = getMatrix(core, v.A), b = getMatrix(core, v.b);
        if (b[0].length !== 1) throw new Error(`[${v.b}] should be one column (the right-hand side b), but it is ${L.sizeText(b)}`);
        if (b.length !== A.length) throw new Error(`[${v.A}] has ${A.length} rows but [${v.b}] has ${b.length}: they must match`);
        aug = L.augment(A, b);
        typed = `linsolve([${v.A}], [${v.b}])`;
      } else if (v.mode === "aug") {
        aug = getMatrix(core, v.aug);
        typed = `linsolve([${v.aug}])`;
      } else {
        ({ aug, names } = parseEquations(core, v.eqs));
        typed = `linsolve(${JSON.stringify(aug)})`;
      }
      const sol = L.solveAugmented(aug);
      record(core, typed);
      const settings = displaySettings(core);
      const fmt = (x) => formatValue(x, settings);
      const nm = names || Array.from({ length: sol.unknowns }, (_, i) => `x${sub(i + 1)}`);
      const head = sol.kind === "unique" ? "One solution" : sol.kind === "infinite" ? `Infinitely many solutions (${sol.free.length} free variable${sol.free.length > 1 ? "s" : ""})` : "No solution";
      let body;
      if (sol.kind === "unique") body = resultTable(core, nm.map((n, i) => [n, fmt(sol.x[i]), "key-row"]));
      else if (sol.kind === "infinite") {
        const lines = L.parametricLines(sol, nm, fmt);
        body = h("div", {},
          h("ul", { class: "plain-list big" }, lines.map((t) => h("li", {}, t))),
          h("p", { class: "small muted" }, `Free: ${sol.free.map((j) => nm[j]).join(", ")}. Each parameter (${L.paramNames(sol.free.length).join(", ")}) can be any real number.`),
          vectorForm(core, sol, nm));
      } else {
        const r = sol.inconsistentRow;
        body = h("p", {}, `Row ${r + 1} of the RREF says `, h("b", {}, `0 = ${fmt(sol.rref[r].at(-1))}`), ", which is impossible, so the system is inconsistent.");
      }
      return h("div", {},
        h("div", { class: `decision ${sol.kind === "none" ? "bad" : "good"}` }, head),
        body,
        !core.policy.featureAllowed("rref") ? null : h("details", { class: "work" }, h("summary", {}, "Show the RREF of the augmented matrix"),
          matrixResult(core, sol.rref, { caption: "RREF of [A | b]", typed: `rref(${v.mode === "ab" ? `augment([${v.A}], [${v.b}])` : v.mode === "aug" ? `[${v.aug}]` : JSON.stringify(aug)})`, pivots: sol.pivots })),
        h("p", { class: "small muted" }, "Typed version: ", h("code", {}, typed)));
    } });
    f.modeSwitch("mode", [["ab", "A and b"], ["aug", "Augmented [A | b]"], ["eq", "Equations"]], "ab");
    matrixField(f, "A", "Coefficient matrix A", "A", { group: "mode:ab" });
    matrixField(f, "b", "Right-hand side b (one column)", "B", { group: "mode:ab" });
    matrixField(f, "aug", "Augmented matrix", "A", { group: "mode:aug" });
    const eqId = "eqs-" + Math.random().toString(36).slice(2);
    const eqs = h("textarea", { id: eqId, class: "paste eqs", rows: 4, spellcheck: "false", placeholder: "2x + y − z = 8\n−3x − y + 2z = −11\n−2x + y + 2z = −3", oninput: () => f.remember("eqs", eqs.value) });
    eqs.value = state.eqs ?? "2x + y − z = 8\n−3x − y + 2z = −11\n−2x + y + 2z = −3";
    f.add({ key: "eqs", type: "text", input: eqs, label: "Equations", row: h("div", { class: "field wide" }, h("label", { for: eqId }, "Equations, one per line"), eqs) }, "mode:eq");
    box.append(f.el, h("p", { class: "small muted" }, "Tip: store A and b on the Matrices page. b is a matrix with one column."));
  },
};

/** x = p + t·v₁ + s·v₂ written with column vectors. */
function vectorForm(core, sol, names) {
  const s = displaySettings(core);
  const col = (v) => h("span", { class: "mat-scroll inline", html: matrixHtml(v.map((x) => [x]), s) });
  const params = L.paramNames(sol.free.length);
  return h("div", { class: "vec-form" }, h("span", {}, `(${names.join(", ")}) = `), col(sol.particular),
    sol.directions.flatMap((d, i) => [h("span", {}, ` + ${params[i]}`), col(d)]));
}
