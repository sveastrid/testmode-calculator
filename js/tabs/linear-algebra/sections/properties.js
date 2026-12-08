// Properties: determinant, trace, rank, inverse, yes/no checks, and bases for
// the null space, column space and row space.
import { h, matrixField, getMatrix, record, matrixResult, vectorsGrid, show } from "../ui.js";
import { Form, resultTable } from "../../../ui/form.js";
import * as L from "../../../math/linalg.js";

export default {
  id: "properties",
  label: "Properties",
  title: "Properties of a matrix",
  render(box, core, state) {
    const f = new Form(core, { title: "Describe a matrix", state, onSubmit: (v) => {
      const n = v.m, M = getMatrix(core, n);
      const allow = (flag) => core.policy.featureAllowed(flag);
      const square = L.isSquare(M);
      const yes = (b) => (b ? "yes" : "no");
      const r = L.rank(M);
      let d = null;
      if (square && allow("det")) d = L.det(M);
      record(core, square && allow("det") ? `det([${n}])` : `rank([${n}])`);
      const invertible = square && r === M.length;
      const rows = [
        ["Size", `${L.sizeText(M)} (${M.length} row${M.length > 1 ? "s" : ""}, ${M[0].length} column${M[0].length > 1 ? "s" : ""})`],
        square && allow("det") ? ["Determinant det", show(core, d), "key-row"] : null,
        square ? ["Trace (sum of the diagonal)", show(core, L.trace(M))] : null,
        ["Rank", r, "key-row"],
        ["Nullity (free variables)", M[0].length - r],
        ["Invertible", square ? (invertible ? "yes" : `no: ${allow("det") ? "its determinant is 0" : "its rank is less than its size"}`) : "no: only square matrices have inverses", "sep"],
        ["Symmetric (Aᵀ = A)", yes(L.isSymmetric(M))],
        ["Orthogonal (AᵀA = I)", yes(L.isOrthogonal(M))],
        ["Diagonal", yes(L.isDiagonal(M))],
        ["Upper triangular", yes(L.isUpperTriangular(M))],
        ["Lower triangular", yes(L.isLowerTriangular(M))],
      ];
      const parts = [resultTable(core, rows, { caption: `[${n}]` })];
      if (invertible && allow("inverse")) {
        parts.push(h("h4", {}, "Inverse"), matrixResult(core, L.inverse(M, `[${n}]`), { caption: `[${n}]⁻¹`, typed: `[${n}]⁻¹` }));
      }
      parts.push(
        h("h4", {}, "Bases"),
        resultTable(core, [
          ["Null space", vectorsGrid(core, L.nullspace(M))],
          ["Column space (pivot columns of the matrix)", vectorsGrid(core, L.colspace(M))],
          allow("rref") ? ["Row space (non-zero rows of the RREF)", vectorsGrid(core, L.rowspace(M))] : null,
        ]),
        h("p", { class: "small muted" }, "Basis vectors are shown as columns. Null space vectors are scaled to whole numbers when the entries are fractions."));
      return h("div", {}, ...parts);
    } });
    matrixField(f, "m", "Matrix", "A");
    box.append(f.el);
  },
};
