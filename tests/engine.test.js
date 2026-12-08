// The expression engine: lists keep working item by item (like a TI-84),
// while matrices use the matrix rules for *, / and ^.
import { test } from "node:test";
import assert from "node:assert/strict";
import { makeCore } from "./helpers.js";

const core = await makeCore();
const ev = (t) => core.engine.evaluate(t);
const close = (a, b) => assert.ok(Math.abs(a - b) < 1e-9, `expected ${b}, got ${a}`);
const closeM = (A, B) => { assert.equal(A.length, B.length); A.forEach((r, i) => r.forEach((x, j) => close(x, B[i][j]))); };

test("lists still work item by item", () => {
  assert.deepEqual(ev("{1,2}*{3,4}"), [3, 8]);
  assert.deepEqual(ev("{1,2,3}^2"), [1, 4, 9]);
  assert.deepEqual(ev("{2,4}/{1,2}"), [2, 2]);
  assert.deepEqual(ev("1/{1,2,4}"), [1, 0.5, 0.25]);
  assert.deepEqual(ev("2*{1,2}"), [2, 4]);
  assert.deepEqual(ev("-{1,2}"), [-1, -2]);
  assert.deepEqual(ev("{1,2}+{3,4}"), [4, 6]);
  assert.deepEqual(ev("2^{1,2,3}"), [2, 4, 8]);
  core.lists.set("L1", [1, 2, 3]);
  core.lists.set("L2", [4, 5, 6]);
  assert.deepEqual(ev("L1*L2"), [4, 10, 18]);
  assert.deepEqual(ev("L1^2"), [1, 4, 9]);
  assert.deepEqual(ev("(L1-mean(L1))/stdDev(L1)"), [-1, 0, 1]);
  assert.throws(() => ev("{1,2}+{1,2,3}"), /different lengths/);
});

test("numbers are unchanged", () => {
  assert.equal(ev("2^10"), 1024);
  assert.equal(ev("7/2"), 3.5);
  assert.equal(ev("2(3+4)"), 14);
  assert.equal(ev("2 1/2"), 2.5);
  close(ev("2π"), 2 * Math.PI);
  assert.equal(ev("5⁻¹"), 0.2);
  assert.equal(ev("3²"), 9);
  close(ev("(-8)^(1/3)").re ?? NaN, 1); // math.js gives the complex principal root
  assert.equal(ev("1/0"), Infinity);
});

test("matrices use the matrix rules", () => {
  assert.deepEqual(ev("[[1,2],[3,4]]*[[1,2],[3,4]]"), [[7, 10], [15, 22]]);
  assert.deepEqual(ev("[[1,2],[3,4]]^2"), [[7, 10], [15, 22]]);
  closeM(ev("[[1,2],[3,4]]⁻¹"), [[-2, 1], [1.5, -0.5]]);
  closeM(ev("[[1,2],[3,4]]^-1"), [[-2, 1], [1.5, -0.5]]);
  assert.deepEqual(ev("[[1,2],[3,4]]^0"), [[1, 0], [0, 1]]);
  assert.deepEqual(ev("2*[[1,2],[3,4]]"), [[2, 4], [6, 8]]);
  assert.deepEqual(ev("[[1,2],[3,4]]ᵀ"), [[1, 3], [2, 4]]);
  closeM(ev("[[1,2],[3,4]]/[[1,2],[3,4]]"), [[1, 0], [0, 1]]);
  assert.deepEqual(ev("[[1,2],[3,4]]*{1,1}"), [3, 7]);
  assert.throws(() => ev("[[1,2,3],[4,5,6]]*[[1,2,3],[4,5,6]]"), /columns of the first must match the rows of the second/);
  assert.throws(() => ev("[[1,2,3],[4,5,6]]+[[1,2],[3,4],[5,6]]"), /same size/);
  assert.throws(() => ev("[[1,2],[2,4]]⁻¹"), /no inverse: its determinant is 0/);
  assert.throws(() => ev("[[1,2,3],[4,5,6]]^2"), /square/);
});

test("named matrices [A]–[J]", () => {
  core.engine.run("[[2,1],[1,3]]→[A]");
  assert.deepEqual(core.matrices.get("A"), [[2, 1], [1, 3]]);
  core.matrices.set("B", [[1], [2]]);
  assert.deepEqual(ev("[A]*[B]"), [[4], [7]]);
  assert.deepEqual(ev("[A]ᵀ"), [[2, 1], [1, 3]]);
  closeM(ev("[A]⁻¹*[A]"), [[1, 0], [0, 1]]);
  assert.throws(() => ev("[C]"), /\[C\] is empty/);
  // Scalar A is separate from matrix [A].
  core.engine.run("5→A");
  assert.equal(ev("A"), 5);
  assert.deepEqual(core.matrices.get("A"), [[2, 1], [1, 3]]);
  const entry = core.engine.run("[A]*2");
  assert.match(entry.outHtml, /class="mat"/);
  assert.equal(core.engine.run("det([A])").value, 5);
});

test("matrix functions typed anywhere", () => {
  core.matrices.set("A", [[1, 2, 3], [2, 4, 6], [1, 1, 1]]);
  assert.deepEqual(ev("rref([A])"), [[1, 0, -1], [0, 1, 2], [0, 0, 0]]);
  assert.equal(ev("rank([A])"), 2);
  assert.deepEqual(ev("nullspace([A])"), [[1], [-2], [1]]);
  assert.deepEqual(ev("rowSwap([[1,2],[3,4]], 1, 2)"), [[3, 4], [1, 2]]);
  assert.deepEqual(ev("mRowAdd(-3, [[1,2],[3,4]], 1, 2)"), [[1, 2], [0, -2]]);
  assert.deepEqual(ev("multR(1/2, [[2,4],[3,4]], 1)"), [[1, 2], [3, 4]]);
  assert.deepEqual(ev("augment([[1],[2]], [[3],[4]])"), [[1, 3], [2, 4]]);
  core.lists.set("L1", [1, 2]); core.lists.set("L2", [3, 4]);
  assert.deepEqual(ev("List▸matr(L1, L2)"), [[1, 3], [2, 4]]);
  assert.deepEqual(ev("Matr▸list([[1,3],[2,4]], 2)"), [3, 4]);
  assert.deepEqual(ev("eigvals([[2,0],[0,3]])"), [3, 2]);
  assert.equal(ev("charpoly([[1,2],[3,4]])"), "λ² − 5λ − 2");
  assert.equal(ev("dot({1,2,3},{4,5,6})"), 32);
  assert.deepEqual(ev("cross({1,0,0},{0,1,0})"), [0, 0, 1]);
  assert.deepEqual(ev("proj({1,2},{3,4})").map((x) => +x.toFixed(10)), [1.32, 1.76]);
  assert.deepEqual(ev("identity(2)"), [[1, 0], [0, 1]]);
});

test("test mode locks matrix features", () => {
  core.matrices.set("A", [[1, 2], [3, 4]]);
  core.policy.apply({ features: { inverse: false, rref: false, det: false } });
  assert.throws(() => ev("[A]⁻¹"), /turned off/);
  assert.throws(() => ev("inv([A])"), /turned off/);
  assert.throws(() => ev("rref([A])"), /turned off/);
  assert.throws(() => ev("det([A])"), /turned off/);
  // Single row operations stay on when RREF is locked.
  assert.deepEqual(ev("rowSwap([A], 1, 2)"), [[3, 4], [1, 2]]);
  assert.deepEqual(ev("[A]^2"), [[7, 10], [15, 22]]);
  core.policy.apply({ tabs: { "linear-algebra": false } });
  assert.throws(() => ev("rank([A])"), /turned off/);
  core.policy.apply({});
  assert.equal(ev("rank([A])"), 2);
});
