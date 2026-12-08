// Row reduce: REF and RREF (exact fractions, pivots highlighted, free variables
// named) and single elementary row operations, the way they are taught.
import { h, matrixField, getMatrix, toggleField, record, matrixResult, lockedNote } from "../ui.js";
import { Form } from "../../../ui/form.js";
import * as L from "../../../math/linalg.js";

const sub = (k) => String(k).replace(/\d/g, (d) => "₀₁₂₃₄₅₆₇₈₉"[d]);

export default {
  id: "rowreduce",
  label: "Row reduce",
  title: "Row reduction",
  render(box, core, state) {
    const reduceBox = h("div", {});
    const drawReduce = () => {
      reduceBox.replaceChildren();
      if (!core.policy.featureAllowed("rref")) { reduceBox.append(lockedNote("REF and RREF are not available during this test. The single row operations below still work.")); return; }
      const f = new Form(core, { title: "REF / RREF", state: (state.reduce ||= {}), onSubmit: (v) => {
        const M = getMatrix(core, v.m);
        const typed = `${v.kind}([${v.m}])`;
        const value = record(core, typed);
        const { pivots } = v.kind === "rref" ? L.rref(M) : L.ref(M);
        const nVars = v.aug ? M[0].length - 1 : M[0].length;
        const piv = pivots.filter((j) => j < nVars);
        const free = L.freeColumns(nVars, piv);
        const lines = [
          `Pivot columns: ${pivots.length ? pivots.map((j) => j + 1).join(", ") : "none"}  (rank ${pivots.length})`,
          v.aug && pivots.includes(M[0].length - 1) ? "There is a pivot in the last column, so the system has no solution." : null,
          `Free variables: ${free.length ? free.map((j) => `x${sub(j + 1)}`).join(", ") : "none"}${v.aug ? "" : "  (if the columns are the unknowns x₁, x₂, …)"}`,
        ].filter(Boolean);
        return h("div", {},
          matrixResult(core, value, { caption: typed, typed, pivots }),
          h("ul", { class: "plain-list" }, lines.map((t) => h("li", {}, t))),
          v.kind === "ref" ? h("p", { class: "small muted" }, "A row echelon form is not unique: yours can look different and still be right, as long as it has the same pivot positions. The RREF is unique.") : null);
      } });
      matrixField(f, "m", "Matrix", "A");
      f.select("kind", "Form", [["rref", "RREF (reduced row echelon form)"], ["ref", "REF (row echelon form)"]], "rref");
      f.checkbox("aug", "It is an augmented matrix (last column is the right-hand side)", false);
      reduceBox.append(f.el);
    };

    const ops = new Form(core, { title: "Row operations, one step at a time", note: "Rows count from 1. Use Put back to keep working on the same matrix.", state: (state.ops ||= {}), onChange: (k) => { if (k === "op") layout(); }, onSubmit: (v) => {
      getMatrix(core, v.m);
      const i = int(v.i, "Row i"), j = int(v.j, "Row j");
      let typed;
      if (v.op === "swap") typed = `rowSwap([${v.m}], ${i}, ${j})`;
      else if (v.op === "scale") { req(v.k, "Multiply by k"); typed = `multR(${v.k.trim()}, [${v.m}], ${i})`; }
      else { req(v.k, "Multiply by k"); typed = `mRowAdd(${v.k.trim()}, [${v.m}], ${i}, ${j})`; }
      const value = record(core, typed);
      const said = v.op === "swap" ? `R${sub(i)} ↔ R${sub(j)}` : v.op === "scale" ? `R${sub(i)} → (${v.k.trim()})·R${sub(i)}` : `R${sub(j)} → R${sub(j)} + (${v.k.trim()})·R${sub(i)}`;
      return matrixResult(core, value, { caption: `${said}    (${typed})`, typed, replace: v.m });
    } });
    matrixField(ops, "m", "Matrix", "A");
    ops.select("op", "Operation", [["swap", "Swap rows i and j"], ["scale", "Multiply row i by k"], ["add", "Add k × row i to row j"]], "add");
    ops.text("k", "k", "-2", { hint: "fractions are fine, for example −1/3" });
    ops.text("i", "Row i", "1");
    ops.text("j", "Row j", "2");
    const layout = () => {
      const op = ops.fields.find((x) => x.key === "op").input.value;
      toggleField(ops, "k", op !== "swap");
      toggleField(ops, "j", op !== "scale");
    };
    layout();

    core.on("policy", drawReduce);
    drawReduce();
    box.append(reduceBox, ops.el);
  },
};
function int(t, label) { const s = String(t ?? "").trim(); if (!/^\d+$/.test(s)) throw new Error(`${label}: enter a row number such as 1`); return +s; }
function req(t, label) { if (!String(t ?? "").trim()) throw new Error(`${label}: please enter a value`); }
