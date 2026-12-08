// Checks of js/math/linalg.js against textbook examples (worked by hand,
// and agreeing with R / TI-84 output).
import { test } from "node:test";
import assert from "node:assert/strict";
import * as L from "../js/math/linalg.js";

const near = (a, b, tol = 1e-9) => assert.ok(Math.abs(a - b) <= tol * Math.max(1, Math.abs(b)), `expected ${b}, got ${a}`);

test("RREF is exact with fractions", () => {
  let r = L.rref([[1, 2, 1, 4], [2, 4, 0, 6], [1, 2, 2, 5]]);
  assert.deepEqual(r.matrix, [[1, 2, 0, 3], [0, 0, 1, 1], [0, 0, 0, 0]]);
  assert.deepEqual(r.pivots, [0, 2]);
  assert.equal(r.exact, true);
  r = L.rref([[3, 1, 1], [1, 2, 0]]);
  assert.deepEqual(r.matrix, [[1, 0, 2 / 5], [0, 1, -1 / 5]]); // 2/5 and −1/5, not 0.4000000001
  r = L.rref([[0.5, 1], [0.25, 0.5]]);
  assert.deepEqual(r.matrix, [[1, 2], [0, 0]]);
  // Irrational entries fall back to ordinary numbers.
  r = L.rref([[Math.SQRT2, 1], [1, Math.SQRT1_2]]);
  assert.equal(r.exact, false);
  assert.deepEqual(r.pivots, [0]);
});

test("REF has leading 1s and zeros below", () => {
  const r = L.ref([[2, 4, -2], [4, 9, -3], [-2, -3, 7]]);
  assert.deepEqual(r.matrix, [[1, 2, -1], [0, 1, 1], [0, 0, 1]]);
});

test("rank, null space, column space, row space", () => {
  const A = [[1, 2, 3], [2, 4, 6], [1, 1, 1]];
  assert.equal(L.rank(A), 2);
  assert.deepEqual(L.nullspace(A), [[1, -2, 1]]);
  assert.deepEqual(L.colspace(A), [[1, 2, 1], [2, 4, 1]]);
  assert.deepEqual(L.rowspace(A), [[1, 0, -1], [0, 1, 2]]);
  assert.deepEqual(L.nullspace([[1, 2, 3], [2, 4, 6]]), [[2, -1, 0], [3, 0, -1]]);
  assert.deepEqual(L.nullspace([[1, 0], [0, 1]]), []);
  // A basis vector with fractions is scaled to whole numbers.
  assert.deepEqual(L.nullspace([[2, 3]]), [[3, -2]]);
});

test("row operations (rows count from 1)", () => {
  assert.deepEqual(L.rowSwap([[1, 2], [3, 4]], 1, 2), [[3, 4], [1, 2]]);
  assert.deepEqual(L.multR(1 / 3, [[3, 1], [1, 1]], 1), [[1, 1 / 3], [1, 1]]);
  assert.deepEqual(L.mRowAdd(-1 / 3, [[3, 1], [1, 1]], 1, 2), [[3, 1], [0, 2 / 3]]);
  assert.throws(() => L.rowSwap([[1, 2]], 1, 2), /from 1 to 1/);
  assert.throws(() => L.multR(0, [[1, 2]], 1), /not a valid row operation/);
});

test("determinant and inverse", () => {
  assert.equal(L.det([[1, 2], [3, 4]]), -2);
  assert.equal(L.det([[2, 1, -1], [1 / 2, 3, 0], [0, 4, 5]]), 51 / 2);
  assert.equal(L.det([[6, 1, 1], [4, -2, 5], [2, 8, 7]]), -306);
  assert.equal(L.det([[1, 2], [2, 4]]), 0);
  assert.deepEqual(L.inverse([[1, 2], [3, 4]]), [[-2, 1], [3 / 2, -1 / 2]]);
  assert.deepEqual(L.inverse([[2, 0, 0], [0, 3, 0], [0, 0, 4]]), [[1 / 2, 0, 0], [0, 1 / 3, 0], [0, 0, 1 / 4]]);
  assert.throws(() => L.inverse([[1, 2], [2, 4]], "[A]"), /\[A\] has no inverse: its determinant is 0/);
  assert.throws(() => L.det([[1, 2, 3]]), /is 1×3, but det needs a square matrix/);
});

test("solving Ax = b: one, infinitely many or no solutions", () => {
  let s = L.solve([[2, 1, -1], [-3, -1, 2], [-2, 1, 2]], [8, -11, -3]);
  assert.equal(s.kind, "unique");
  assert.deepEqual(s.x, [2, 3, -1]);
  s = L.solveAugmented([[1, 1, 2], [2, 2, 4]]);
  assert.equal(s.kind, "infinite");
  assert.deepEqual(L.parametricLines(s, ["x₁", "x₂"]), ["x₁ = 2 − t", "x₂ = t"]);
  s = L.solveAugmented([[1, 2, 0, 1, 3], [0, 0, 1, 2, 4]]);
  assert.deepEqual(L.parametricLines(s, ["x", "y", "z", "w"]), ["x = 3 − 2t − s", "y = t", "z = 4 − 2s", "w = s"]);
  s = L.solveAugmented([[1, 1, 2], [1, 1, 3]]);
  assert.equal(s.kind, "none");
  assert.equal(s.inconsistentRow, 1);
  const ls = L.leastSquares([[1, 1], [1, 2], [1, 3]], [1, 2, 2]);
  near(ls.x[0], 2 / 3); near(ls.x[1], 1 / 2);
});

test("characteristic polynomial", () => {
  assert.deepEqual(L.charpoly([[1, 2], [3, 4]]), [1, -5, -2]);
  assert.equal(L.polyText([1, -5, -2]), "λ² − 5λ − 2");
  assert.deepEqual(L.charpoly([[2, 0, 0], [0, 3, 4], [0, 4, 9]]), [1, -14, 35, -22]);
  assert.equal(L.polyExpr([1, -14, 35, -22]), "x^3-14*x^2+35*x-22");
  assert.equal(L.polyExpr([1, -1 / 2, 0, -1]), "x^3-(1/2)*x^2-1");
});

test("eigenvalues and eigenvectors", () => {
  let e = L.eigen([[4, 1], [2, 3]]);
  assert.deepEqual(e.values.map((v) => [v.value, v.multiplicity, v.vectors]), [[5, 1, [[1, 1]]], [2, 1, [[1, -2]]]]);
  e = L.eigen([[2, 0, 0], [0, 3, 4], [0, 4, 9]]);
  assert.deepEqual(e.values.map((v) => [v.value, v.vectors]), [[11, [[0, 1, 2]]], [2, [[1, 0, 0]]], [1, [[0, 2, -1]]]]);
  // Repeated eigenvalue with only one eigenvector (not diagonalizable).
  e = L.eigen([[1, 1], [0, 1]]);
  assert.deepEqual(e.values.map((v) => [v.value, v.multiplicity, v.vectors]), [[1, 2, [[1, 0]]]]);
  // Repeated eigenvalue with a two-dimensional eigenspace.
  e = L.eigen([[2, 0, 0], [0, 2, 0], [0, 0, 5]]);
  assert.deepEqual(e.values.map((v) => [v.value, v.multiplicity, v.vectors.length]), [[5, 1, 1], [2, 2, 2]]);
  // Rotation by 90°: ±i.
  e = L.eigen([[0, -1], [1, 0]]);
  assert.deepEqual(e.values.map((v) => v.value), [{ re: 0, im: 1 }, { re: 0, im: -1 }]);
  // Irrational eigenvalues are approximate.
  e = L.eigen([[1, 2], [3, 4]]);
  near(e.values[0].value, (5 + Math.sqrt(33)) / 2, 1e-9);
  assert.equal(e.values[0].exact, false);
});

test("vectors", () => {
  assert.equal(L.dot([1, 2, 3], [4, 5, 6]), 32);
  assert.deepEqual(L.cross([1, 2, 3], [4, 5, 6]), [-3, 6, -3]);
  assert.equal(L.norm([3, 4]), 5);
  assert.deepEqual(L.unitVector([3, 4]), [0.6, 0.8]);
  near(L.angle([1, 0], [1, 1]), Math.PI / 4);
  assert.deepEqual(L.proj([2, 3], [1, 0]), [2, 0]);
  assert.deepEqual(L.toVector([[1], [2]]), [1, 2]);
  let r = L.independence([[1, 2, 3], [2, 4, 6], [0, 1, 0]]);
  assert.equal(r.independent, false);
  assert.deepEqual(r.dependency, [2, -1, 0]); // 2v₁ − v₂ = 0
  r = L.independence([[1, 0, 0], [0, 1, 0]]);
  assert.equal(r.independent, true);
});

test("matrix checks", () => {
  assert.equal(L.isSymmetric([[1, 2], [2, 1]]), true);
  assert.equal(L.isOrthogonal([[0, -1], [1, 0]]), true);
  assert.equal(L.isOrthogonal([[1, 1], [0, 1]]), false);
  assert.equal(L.isUpperTriangular([[1, 1], [0, 1]]), true);
  assert.equal(L.isLowerTriangular([[1, 1], [0, 1]]), false);
  assert.equal(L.isDiagonal([[3, 0], [0, 1]]), true);
  assert.equal(L.isInvertible([[1, 2], [2, 4]]), false);
});
