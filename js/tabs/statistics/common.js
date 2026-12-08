// Shared pieces for the Statistics forms: sample input (Data or Stats mode),
// confidence level, alternative hypothesis, and result displays.
import { h } from "../../ui/dom.js";
import { resultTable, conditionsBox, miniGraph, shadeWindow, fmt } from "../../ui/form.js";
import { oneVar } from "../../math/describe.js";
import { ALT_SYMBOL } from "../../math/inference.js";

/**
 * Adds fields for one sample. In Data mode: a list (+ optional frequency list).
 * In Stats mode: x̄, s (or σ) and n.
 * suffix: "" for one sample, "1"/"2" for two samples.
 */
export function sampleFields(form, suffix = "", { sdLabel = "s", sdKey = "s", modeKey = "mode", noData = false, noSd = false } = {}) {
  const sub = suffix ? (suffix === "1" ? "₁" : "₂") : "";
  if (!noData) {
    form.list(`list${suffix}`, `List${sub ? " " + suffix : ""}`, { def: suffix === "2" ? "L2" : "L1", group: `${modeKey}:data` });
    form.list(`freq${suffix}`, `Frequency list${sub ? " " + suffix : ""} (optional)`, { optional: true, group: `${modeKey}:data` });
  }
  form.number(`xbar${suffix}`, `x̄${sub} (sample mean)`, "", { group: `${modeKey}:stats` });
  if (!noSd) form.number(`${sdKey}${suffix}`, `${sdLabel}${sub}`, "", { group: `${modeKey}:stats` });
  form.number(`n${suffix}`, `n${sub} (sample size)`, "", { group: `${modeKey}:stats` });
}

/** Read one sample's x̄, s and n from form values (computing them from a list in Data mode). */
export function readSample(core, v, suffix = "", { sdKey = "s", modeKey = "mode" } = {}) {
  if (v[modeKey] === "data") {
    const data = core.lists.numbers(v[`list${suffix}`]);
    const freq = v[`freq${suffix}`] ? core.lists.numbers(v[`freq${suffix}`]) : null;
    const st = oneVar(data, freq, core.state.settings.quartile);
    return { xbar: st.mean, sd: st.sx, n: st.n, data: freq ? null : data, fromList: v[`list${suffix}`] };
  }
  return { xbar: v[`xbar${suffix}`], sd: v[`${sdKey}${suffix}`], n: v[`n${suffix}`] };
}

export function levelField(form) { return form.number("level", "Confidence level (%)", "95", { hint: "for example 90, 95 or 99" }); }
export function alphaField(form) { return form.number("alpha", "Significance level α", "0.05"); }
export function altField(form, param = "μ", value = "μ₀") {
  return form.select("alt", "Alternative hypothesis Hₐ", [["ne", `${param} ≠ ${value}`], ["lt", `${param} < ${value}`], ["gt", `${param} > ${value}`]], "ne");
}

/** Display a confidence interval result. */
export function showInterval(core, r, extraRows = []) {
  const C = +(r.level * 100).toFixed(6);
  return h("div", {},
    resultTable(core, [
      [`${C}% confidence interval`, `(${fmt(core, r.lower)}, ${fmt(core, r.upper)})`, "key-row"],
      ["Point estimate", r.estimate],
      ["Margin of error", r.me],
      [`Critical value ${r.criticalName || ""}`, r.critical],
      ["Standard error", r.se],
      r.df !== null && r.df !== undefined ? ["Degrees of freedom", r.df] : null,
      ...extraRows,
    ], { caption: r.title }),
    conditionsBox(r.conditions, r.warn));
}

/** Display a hypothesis test result with hypotheses, statistic, p-value, decision and graph. */
export function showTest(core, r, extraRows = [], extraNodes = []) {
  const graphBox = h("div", {});
  const showGraph = () => {
    graphBox.replaceChildren(miniGraph(core, [{ id: "test-shade", type: "shade", ...r.shade, color: "#dc2626", label: r.title }], shadeWindow(r.shade)));
  };
  return h("div", {},
    h("p", { class: "hyp" }, r.h0, h("br"), r.ha),
    resultTable(core, [
      [`Test statistic ${r.statName}`, r.stat, "key-row"],
      ["p-value", r.p, "key-row"],
      r.df !== null && r.df !== undefined ? ["Degrees of freedom", r.df] : null,
      ...extraRows,
    ], { caption: r.title }),
    h("div", { class: `decision ${r.decision.reject ? "reject" : "keep"}` }, r.decision.text),
    ...extraNodes,
    conditionsBox(r.conditions, r.warn),
    r.shade ? h("div", { class: "result-actions" }, h("button", { type: "button", class: "btn small", onclick: showGraph }, "Show on graph")) : null,
    graphBox);
}

/** Pill-style sub menu inside a section. items: [{ id, label, build(box) }] */
export function subMenu(container, items, state, key = "sub") {
  const bar = h("div", { class: "sub-tabs", role: "group" });
  const body = h("div", {});
  const built = {};
  const show = (id) => {
    const it = items.find((i) => i.id === id) || items[0];
    state[key] = it.id;
    [...bar.children].forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.id === it.id)));
    for (const el of Object.values(built)) el.hidden = true;
    if (!built[it.id]) { built[it.id] = h("div", {}); it.build(built[it.id]); body.append(built[it.id]); }
    built[it.id].hidden = false;
  };
  for (const it of items) bar.append(h("button", { type: "button", "data-id": it.id, onclick: () => show(it.id) }, it.label));
  container.append(bar, body);
  show(state[key] || items[0].id);
}

export { ALT_SYMBOL };
