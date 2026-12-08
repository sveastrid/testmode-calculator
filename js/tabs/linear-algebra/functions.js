// Matrix and vector functions that can be typed anywhere, for example
// det([A]) or rref([A]) on the Scientific tab. Each also has a form on the Matrices tab.
import * as L from "../../math/linalg.js";

/** Read a matrix argument; a plain list is not accepted where a matrix is needed. */
export function mat(v, name = "The input") {
  if (Array.isArray(v) && v.length && !Array.isArray(v[0])) throw new Error(`${name} is a list. Use a matrix such as [A] or [[1, 2], [3, 4]].`);
  return L.check(v, name);
}
const whole = (x, name) => { if (typeof x !== "number" || !Number.isInteger(x)) throw new Error(`${name} must be a whole number`); return x; };
/** Vectors as columns of a matrix, like a TI-84 shows them. */
const asColumns = (vectors, n) => (vectors.length ? L.transpose(vectors) : Array.from({ length: n }, () => [0]));

export function eigenOf(core, M) {
  // math.js finds eigenvalues and vectors numerically; linalg makes fraction ones exact.
  let numeric = null;
  try {
    const r = core.engine.math.eigs(M);
    numeric = r.eigenvectors.map((e) => ({ value: plain(e.value), vector: e.vector.map(plain) }));
  } catch { numeric = null; }
  return L.eigen(M, numeric);
}
const plain = (z) => (typeof z === "number" ? z : z && typeof z === "object" && "re" in z ? (Math.abs(z.im) < 1e-12 ? z.re : { re: z.re, im: z.im }) : Number(z));

export function solutionText(sol, names = null, fmt = L.defaultFmt) {
  const n = sol.unknowns;
  const nm = names || Array.from({ length: n }, (_, i) => `x${String(i + 1).replace(/\d/g, (d) => "₀₁₂₃₄₅₆₇₈₉"[d])}`);
  if (sol.kind === "none") return `No solution: row ${sol.inconsistentRow + 1} of the RREF says 0 = ${fmt(sol.rref[sol.inconsistentRow].at(-1))}`;
  if (sol.kind === "unique") return nm.map((v, i) => `${v} = ${fmt(sol.x[i])}`).join(", ");
  return "Infinitely many: " + L.parametricLines(sol, nm, fmt).join(", ");
}

export function matrixFunctions(core) {
  const C = "Matrices";
  const toComplex = (v) => (typeof v === "number" ? v : core.engine.math.complex(v.re, v.im));
  return [
    // Building matrices
    { name: "identity", args: ["n"], help: "The n×n identity matrix.", example: "identity(3)", category: C },
    { name: "zeros", args: ["rows", "cols"], help: "A matrix of zeros.", example: "zeros(2, 3)", category: C },
    { name: "randM", args: ["rows", "cols", "low=-9", "high=9"], help: "A matrix of random whole numbers (set a seed in Settings to repeat it).", example: "randM(3, 3)", category: C,
      fn: (m, n, lo = -9, hi = 9) => {
        whole(m, "rows"); whole(n, "cols");
        if (m < 1 || n < 1 || m > 10 || n > 10) throw new Error("rows and cols must be from 1 to 10");
        return Array.from({ length: m }, () => core.random.randInt(lo, hi, n));
      } },
    { name: "augment", args: ["matrix1", "matrix2"], help: "Put two matrices side by side (they need the same number of rows).", example: "augment([A], [B])", category: C, fn: (a, b) => L.augment(mat(a, "The first matrix"), Array.isArray(b) && !Array.isArray(b[0]) ? b.map((x) => [x]) : mat(b, "The second matrix")) },
    { name: "listToMatr", args: ["list1", "list2", "…"], help: "Build a matrix whose columns are the lists. You can also type List▸matr(L1, L2).", example: "List▸matr(L1, L2)", category: C,
      fn: (...lists) => { lists.forEach((l, i) => { if (!Array.isArray(l) || Array.isArray(l[0])) throw new Error(`Input ${i + 1} must be a list`); }); return L.listsToMatrix(lists); } },
    { name: "matrToList", args: ["matrix", "column"], help: "One column of a matrix as a list. You can also type Matr▸list([A], 1). Store it with →L1.", example: "Matr▸list([A], 1)→L1", category: C, fn: (a, c) => L.matrixColumn(mat(a), whole(c, "column")) },

    // Arithmetic and properties
    { name: "transpose", args: ["matrix"], help: "Swap rows and columns. You can also type [A]ᵀ.", example: "transpose([[1,2],[3,4]])", category: C },
    { name: "det", args: ["matrix"], help: "Determinant of a square matrix.", example: "det([[1,2],[3,4]]) = -2", category: C, flag: "det" },
    { name: "inv", args: ["matrix"], help: "Inverse of a square matrix. You can also type [A]⁻¹.", example: "inv([[1,2],[3,4]])", category: C, flag: "inverse" },
    { name: "trace", args: ["matrix"], help: "Sum of the diagonal entries.", example: "trace([[1,2],[3,4]]) = 5", category: C },
    { name: "rank", args: ["matrix"], help: "Number of pivots (independent rows or columns).", example: "rank([A])", category: C, fn: (a) => L.rank(mat(a)) },
    { name: "nullspace", args: ["matrix"], help: "Basis of the null space, one vector per column (whole numbers when the entries are fractions).", example: "nullspace([A])", category: C,
      fn: (a) => { const M = mat(a); return asColumns(L.nullspace(M), M[0].length); } },
    { name: "colspace", args: ["matrix"], help: "Basis of the column space: the pivot columns of the matrix.", example: "colspace([A])", category: C,
      fn: (a) => { const M = mat(a); return asColumns(L.colspace(M), M.length); } },
    { name: "rowspace", args: ["matrix"], help: "Basis of the row space: the non-zero rows of the RREF.", example: "rowspace([A])", category: C,
      fn: (a) => { const R = L.rowspace(mat(a)); return R.length ? R : [Array(a[0].length).fill(0)]; } },

    // Row reduction
    { name: "ref", args: ["matrix"], help: "A row echelon form with leading 1s. Row echelon forms are not unique, so yours may differ and still be right.", example: "ref([A])", category: "Row reduce", flag: "rref", fn: (a) => L.ref(mat(a)).matrix },
    { name: "rref", args: ["matrix"], help: "Reduced row echelon form, in exact fractions when the entries are fractions.", example: "rref([[1,2,3],[4,5,6]])", category: "Row reduce", flag: "rref", fn: (a) => L.rref(mat(a)).matrix },
    { name: "rowSwap", args: ["matrix", "rowA", "rowB"], help: "Swap two rows (rows count from 1).", example: "rowSwap([A], 1, 2)", category: "Row reduce", fn: (a, i, j) => L.rowSwap(mat(a), i, j) },
    { name: "multR", args: ["k", "matrix", "row"], help: "Multiply one row by k (the TI-84's *row).", example: "multR(1/2, [A], 1)", category: "Row reduce", fn: (k, a, i) => L.multR(k, mat(a), i) },
    { name: "mRowAdd", args: ["k", "matrix", "rowA", "rowB"], help: "Add k times rowA to rowB (the TI-84's *row+).", example: "mRowAdd(-2, [A], 1, 2)", category: "Row reduce", fn: (k, a, i, j) => L.mRowAdd(k, mat(a), i, j) },

    // Systems
    { name: "linsolve", args: ["A", "b"], help: "Solve Ax = b. Give A and b, or one augmented matrix. Says whether there is one solution, infinitely many (in parametric form) or none.", example: "linsolve([A], [B])", category: "Systems", flag: "solve",
      fn: (a, b) => {
        const sol = b === undefined ? L.solveAugmented(mat(a, "The augmented matrix")) : L.solve(mat(a, "A"), b);
        return sol.kind === "unique" ? sol.x : solutionText(sol);
      } },
    { name: "lsq", args: ["A", "b"], help: "Least-squares solution of Ax ≈ b for a system with more equations than unknowns.", example: "lsq([[1,1],[1,2],[1,3]], {1,2,2})", category: "Systems", flag: "solve",
      fn: (a, b) => L.leastSquares(mat(a, "A"), Array.isArray(b?.[0]) ? b : L.toVector(b, "b")).x },

    // Eigen
    { name: "eigvals", args: ["matrix"], help: "Eigenvalues, largest first, each repeated by its multiplicity. Complex pairs show as a + bi.", example: "eigvals([[2,0],[0,3]])", category: "Eigen", flag: "eigen",
      fn: (a) => eigenOf(core, L.checkSquare(mat(a), "The matrix", "eigenvalues")).values.flatMap((e) => Array(e.multiplicity).fill(toComplex(e.value))) },
    { name: "eigvecs", args: ["matrix"], help: "Eigenvectors as the columns of a matrix, in the same order as eigvals. Fraction eigenvalues give whole-number vectors.", example: "eigvecs([[2,1],[1,2]])", category: "Eigen", flag: "eigen",
      fn: (a) => {
        const M = L.checkSquare(mat(a), "The matrix", "eigenvectors");
        const vecs = eigenOf(core, M).values.flatMap((e) => e.vectors.map((v) => v.map(toComplex)));
        return asColumns(vecs, M.length);
      } },
    { name: "charpoly", args: ["matrix"], help: "Characteristic polynomial det(λI − A). The Eigen page can graph it.", example: "charpoly([[1,2],[3,4]])", category: "Eigen", flag: "det",
      fn: (a) => L.polyText(L.charpoly(L.checkSquare(mat(a), "The matrix", "a characteristic polynomial"))) },

    // Vectors
    { name: "dot", args: ["u", "v"], help: "Dot product of two vectors.", example: "dot({1,2,3}, {4,5,6}) = 32", category: "Vectors" },
    { name: "cross", args: ["u", "v"], help: "Cross product of two 3D vectors.", example: "cross({1,0,0}, {0,1,0})", category: "Vectors" },
    { name: "norm", args: ["v"], help: "Length of a vector.", example: "norm({3, 4}) = 5", category: "Vectors" },
    { name: "unitV", args: ["v"], help: "Unit vector in the direction of v.", example: "unitV({3, 4})", category: "Vectors", fn: (v) => L.unitVector(L.toVector(v, "v")) },
    { name: "angleV", args: ["u", "v"], help: "Angle between two vectors (in degrees or radians, from the angle setting).", example: "angleV({1,0}, {1,1})", category: "Vectors",
      fn: (u, v) => { const r = L.angle(L.toVector(u, "u"), L.toVector(v, "v")); return core.state.settings.angle === "DEG" ? (r * 180) / Math.PI : r; } },
    { name: "proj", args: ["u", "v"], help: "Projection of u onto v.", example: "proj({1,2}, {3,4})", category: "Vectors", fn: (u, v) => L.proj(L.toVector(u, "u"), L.toVector(v, "v")) },
  ];
}
