// Eigen: eigenvalues (with complex pairs), eigenvectors, whether the matrix is
// diagonalizable, and the characteristic polynomial with a Graph it button.
import { h, matrixField, getMatrix, record, vectorsGrid, displaySettings, toast, lockedNote } from "../ui.js";
import { Form, gridTable, resultTable } from "../../../ui/form.js";
import { formatValue } from "../../../core/format.js";
import * as L from "../../../math/linalg.js";
import { eigenOf } from "../functions.js";

export default {
  id: "eigen",
  label: "Eigen",
  title: "Eigenvalues and eigenvectors",
  flag: "eigen",
  render(box, core, state) {
    const f = new Form(core, { title: "Eigenvalues and eigenvectors", state, onSubmit: (v) => {
      const n = v.m, M = getMatrix(core, n);
      L.checkSquare(M, `[${n}]`, "eigenvalues");
      record(core, `eigvals([${n}])`);
      const e = eigenOf(core, M);
      const fmtVal = (x) => formatValue(x, displaySettings(core));
      const rows = e.values.map((ev) => [
        h("b", {}, `λ = ${fmtVal(ev.value)}`),
        String(ev.multiplicity),
        ev.vectors.length ? vectorsGrid(core, ev.vectors) : h("span", { class: "muted" }, "—"),
        ev.exact ? "exact" : "approximate",
      ]);
      const allReal = e.values.every((ev) => typeof ev.value === "number");
      const short = e.values.find((ev) => ev.vectors.length < ev.multiplicity);
      const diag = short
        ? `Not diagonalizable: λ = ${fmtVal(short.value)} appears ${short.multiplicity} times but has only ${short.vectors.length} independent eigenvector${short.vectors.length === 1 ? "" : "s"}.`
        : allReal ? "Diagonalizable: there is a full set of independent eigenvectors, so A = PDP⁻¹ with these vectors as the columns of P."
          : "Diagonalizable over the complex numbers (the eigenvalues are distinct), but not with real matrices.";
      const parts = [
        M.length > 6 ? h("div", { class: "conditions warn" }, "This matrix is larger than 6×6, so the eigenvalues are approximate.") : null,
        gridTable(core, ["Eigenvalue", "Multiplicity", "Eigenvectors (basis of the eigenspace)", ""], rows, { caption: `[${n}]` }),
        h("p", {}, diag),
        h("p", { class: "small muted" }, "Eigenvectors for fraction eigenvalues are scaled to whole numbers. Any non-zero multiple is also an eigenvector, so your answer key may show a multiple of these."),
      ];
      if (core.policy.featureAllowed("det")) {
        const cp = e.charpoly;
        const graph = () => {
          const label = core.graph.addFunction(L.polyExpr(cp));
          const reals = e.values.filter((ev) => typeof ev.value === "number").map((ev) => ev.value);
          const lo = Math.min(-1, ...reals) - 2, hi = Math.max(1, ...reals) + 2;
          let ymax = 1;
          for (let i = 0; i <= 50; i++) { const x = lo + ((hi - lo) * i) / 50; ymax = Math.max(ymax, Math.abs(cp.reduce((a, c) => a * x + c, 0))); }
          ymax = Math.min(ymax, 1e6);
          core.graph.setWindow({ xmin: lo, xmax: hi, ymin: -ymax * 1.1, ymax: ymax * 1.1, xscl: 1, yscl: niceStep(ymax) });
          toast(`Graphed as ${label}. The real eigenvalues are where it crosses the x-axis.`);
          core.showTab("graph");
        };
        parts.push(resultTable(core, [["Characteristic polynomial det(λI − A)", L.polyText(cp), "key-row"]]),
          M.length > 4 ? h("p", { class: "small muted" }, "For matrices larger than 4×4 the polynomial is shown for reference; most courses find it only up to 4×4.") : null,
          h("div", { class: "result-actions" }, h("button", { type: "button", class: "btn small", onclick: graph }, "Graph it")));
      }
      return h("div", {}, ...parts);
    } });
    matrixField(f, "m", "Square matrix", "A");
    box.append(f.el);
    if (!core.policy.featureAllowed("det")) box.append(lockedNote("The characteristic polynomial is not available during this test."));
  },
};
function niceStep(ymax) { const raw = ymax / 5, p = 10 ** Math.floor(Math.log10(raw)); return [1, 2, 5, 10].map((k) => k * p).find((s) => s >= raw) || p; }
