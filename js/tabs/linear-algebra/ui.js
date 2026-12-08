// Shared pieces for the Matrices tab: matrix pickers, the bracketed result grid
// with "Store to…" and "Copy to Scientific", and number display.
import { h, clear, toast } from "../../ui/dom.js";
import { matrixHtml, formatValue, fractionText } from "../../core/format.js";
import { MATRIX_NAMES } from "../../core/core.js";

/** Display settings for this tab: the app settings, with fractions on unless turned off here. */
export function displaySettings(core) {
  const st = core.state.tabs["linear-algebra"] || {};
  return { ...core.state.settings, exact: st.fractions !== false };
}
export const show = (core, x) => formatValue(x, displaySettings(core));
export const matLabel = (core, n) => { const d = core.matrices.dims(n); return d ? `[${n}]  ${d[0]}×${d[1]}` : `[${n}]  (empty)`; };

/** Text for one editor cell: a simple fraction when possible, else up to 10 digits. */
export function cellText(x) {
  if (x === undefined || x === null) return "";
  const f = fractionText(x);
  if (f !== null && (Number.isInteger(x) || f.split("/")[1]?.length <= 4)) return f.replace(/^-/, "−");
  return String(+x.toPrecision(10)).replace(/^-/, "−");
}

/** A dropdown of [A]–[J] that keeps its size labels up to date. */
export function matrixField(form, key, label, def = "A", { group } = {}) {
  const core = form.core;
  form.select(key, label, MATRIX_NAMES.map((n) => [n, matLabel(core, n)]), def, { group });
  const sel = form.fields.at(-1).input;
  core.on("matrices", () => { [...sel.options].forEach((o) => { o.textContent = matLabel(core, o.value); }); });
  return form;
}

/** Read a matrix by name for a form, with the plan's plain-English message when it is empty. */
export function getMatrix(core, name) {
  if (!core.matrices.has(name)) throw new Error(`[${name}] is empty. Enter it on the Matrices page first.`);
  return core.matrices.get(name);
}

/** Show or hide a form field's row. */
export function toggleField(form, key, visible) {
  const f = form.fields.find((x) => x.key === key);
  if (f) f.row.hidden = !visible;
}

/**
 * Run a typed expression through the shared engine, so the result lands in the
 * history (written the way it would be typed) and in Ans. Returns the value.
 */
export function record(core, typed) {
  return core.engine.run(typed).value;
}

/** Put text into the Scientific tab's entry line. */
export function copyToScientific(core, text) {
  core.showTab("scientific");
  const inp = document.querySelector(".sci-input");
  if (!inp) return;
  inp.value = text;
  inp.dispatchEvent(new Event("input"));
  inp.focus();
}

/** A matrix result: grid + Store to… + Copy to Scientific (+ optional Replace). */
export function matrixResult(core, M, { caption, typed, pivots, replace } = {}) {
  const target = h("select", { "aria-label": "Store to which matrix" }, MATRIX_NAMES.map((n) => h("option", { value: n, selected: n === (replace || nextEmpty(core)) }, `[${n}]`)));
  const store = (name) => {
    try { core.matrices.set(name, M); toast(`Stored in [${name}]`); } catch (e) { toast(e.message, "warn"); }
  };
  return h("div", { class: "mat-result" },
    caption ? h("div", { class: "mat-caption" }, caption) : null,
    h("div", { class: "mat-scroll", html: matrixHtml(M, displaySettings(core), { pivots }) }),
    h("div", { class: "result-actions" },
      replace ? h("button", { type: "button", class: "btn small primary", onclick: () => store(replace) }, `Put back into [${replace}]`) : null,
      h("span", { class: "store-to" }, h("button", { type: "button", class: "btn small", onclick: () => store(target.value) }, "Store to"), target),
      typed ? h("button", { type: "button", class: "btn small", title: "Open the Scientific tab with this calculation typed in", onclick: () => copyToScientific(core, typed) }, "Copy to Scientific") : null));
}
function nextEmpty(core) { return MATRIX_NAMES.find((n) => !core.matrices.has(n)) || "J"; }

/** A list of vectors written as columns in one bracketed grid, or "none". */
export function vectorsGrid(core, vectors, emptyText = "only the zero vector") {
  if (!vectors.length) return h("span", { class: "muted" }, emptyText);
  return h("span", { class: "vec-list" }, vectors.map((v) => h("span", { class: "mat-scroll inline", html: matrixHtml(v.map((x) => [x]), displaySettings(core)) })));
}

/** Small "this is turned off for the test" box. */
export const lockedNote = (sentence) => h("div", { class: "conditions warn" }, h("strong", {}, "Turned off for this test"), h("p", { class: "small" }, sentence));

/** Pill buttons that insert text into an input (used by the expression boxes). */
export function insertKeys(input, keys) {
  return h("div", { class: "insert-keys" }, keys.map(([label, text]) => h("button", { type: "button", class: "key small", onclick: () => {
    const s = input.selectionStart ?? input.value.length, e = input.selectionEnd ?? input.value.length;
    input.setRangeText(text, s, e, "end"); input.focus(); input.dispatchEvent(new Event("input"));
  } }, label)));
}

export { h, clear, toast };
