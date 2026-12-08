// Arithmetic: A + B, A − B, A × B, k·A, Aⁿ, A⁻¹, Aᵀ, and a box for any typed matrix expression.
import { h, matrixField, getMatrix, toggleField, record, matrixResult, insertKeys, show } from "../ui.js";
import { Form } from "../../../ui/form.js";
import { MATRIX_NAMES } from "../../../core/core.js";
import { sizeText } from "../../../math/linalg.js";

const OPS = [
  ["add", "[A] + [B]"], ["sub", "[A] − [B]"], ["mul", "[A] × [B]"], ["scale", "k × [A]"],
  ["pow", "[A]ⁿ (whole-number power)"], ["inv", "[A]⁻¹ (inverse)"], ["tr", "[A]ᵀ (transpose)"],
];
const NEEDS_B = ["add", "sub", "mul"];

export default {
  id: "arithmetic",
  label: "Arithmetic",
  title: "Matrix arithmetic",
  render(box, core, state) {
    const allowedOps = () => OPS.filter(([id]) => id !== "inv" || core.policy.featureAllowed("inverse"));
    const f = new Form(core, { title: "Calculate", state: (state.op ||= {}), onChange: (k) => { if (k === "op") layout(); }, onSubmit: (v) => {
      const a = v.a, b = v.b;
      const A = getMatrix(core, a);
      let typed;
      switch (v.op) {
        case "add": case "sub": {
          const B = getMatrix(core, b);
          if (A.length !== B.length || A[0].length !== B[0].length) throw new Error(`Can't ${v.op === "add" ? "add" : "subtract"} a ${sizeText(A)} and a ${sizeText(B)} matrix: they must be the same size`);
          typed = `[${a}]${v.op === "add" ? "+" : "−"}[${b}]`; break;
        }
        case "mul": {
          const B = getMatrix(core, b);
          if (A[0].length !== B.length) throw new Error(`[${a}] is ${sizeText(A)} and [${b}] is ${sizeText(B)}: the columns of [${a}] must match the rows of [${b}]`);
          typed = `[${a}]*[${b}]`; break;
        }
        case "scale":
          if (!String(v.k).trim()) throw new Error("Number k: please enter a value");
          typed = `${paren(v.k)}*[${a}]`; break;
        case "pow": {
          if (A.length !== A[0].length) throw new Error(`[${a}] is ${sizeText(A)}, but powers need a square matrix`);
          if (!/^\s*-?\d+\s*$/.test(v.n)) throw new Error("The power must be a whole number, such as 2, 3 or −1");
          typed = `[${a}]^${paren(v.n.trim())}`; break;
        }
        case "inv":
          if (A.length !== A[0].length) throw new Error(`[${a}] is ${sizeText(A)}, but only square matrices have inverses`);
          typed = `[${a}]⁻¹`; break;
        case "tr": typed = `[${a}]ᵀ`; break;
      }
      const value = record(core, typed);
      return matrixResult(core, value, { caption: typed, typed });
    } });
    f.select("op", "Operation", allowedOps(), "mul");
    matrixField(f, "a", "[A] is", "A");
    matrixField(f, "b", "[B] is", "B");
    f.text("k", "Number k", "2", { hint: "for example 3, −1/2 or √2" });
    f.text("n", "Power n", "2");
    const layout = () => {
      const op = f.fields.find((x) => x.key === "op").input.value;
      toggleField(f, "b", NEEDS_B.includes(op));
      toggleField(f, "k", op === "scale");
      toggleField(f, "n", op === "pow");
    };
    layout();

    // Free-form expression box.
    const input = h("input", { type: "text", class: "expr-in", autocomplete: "off", spellcheck: "false", value: state.expr ?? "2[A]ᵀ − [B]", "aria-label": "Matrix expression", oninput: () => { state.expr = input.value; core.scheduleSave(); } });
    const out = h("div", { class: "result", "aria-live": "polite" });
    const run = () => {
      out.replaceChildren();
      try {
        const value = record(core, input.value);
        if (Array.isArray(value) && Array.isArray(value[0])) out.append(matrixResult(core, value, { caption: input.value.trim(), typed: input.value.trim() }));
        else out.append(h("div", { class: "key-row big" }, `${input.value.trim()} = ${show(core, value)}`));
      } catch (e) { out.append(h("div", { class: "error-box", role: "alert" }, e.message)); }
    };
    input.addEventListener("keydown", (e) => { if (e.key === "Enter") run(); });
    const exprBox = h("div", { class: "stat-form" },
      h("h3", {}, "Type an expression"),
      h("p", { class: "muted small" }, "Combine matrices the way you would on paper, for example 2[A]ᵀ − [B], [A][B]⁻¹ or det([A])·[C]. Matrices of the wrong size give a message saying why."),
      h("div", { class: "formula-row" }, input, h("button", { type: "button", class: "btn primary", onclick: run }, "Calculate")),
      insertKeys(input, [...MATRIX_NAMES.map((n) => [`[${n}]`, `[${n}]`]), ["ᵀ", "ᵀ"], ...(core.policy.featureAllowed("inverse") ? [["⁻¹", "⁻¹"]] : []), ["^", "^"], ["×", "*"], ["−", "−"], ["( )", "("]]),
      out);

    box.append(f.el, exprBox);
  },
};
const paren = (t) => { const s = String(t).trim(); return /^[−-]?[\d.]+$/.test(s) ? s : `(${s})`; };
