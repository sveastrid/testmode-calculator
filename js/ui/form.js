// Building blocks for the Statistics forms: fields, Data/Stats mode switch,
// a results table and the "Show on graph" mini graph.
import { h, clear } from "./dom.js";
import { GraphView, fitWindow } from "../graph/view.js";
import { DISTRIBUTIONS } from "../math/distributions.js";

let uid = 0;
const nextId = (p) => `${p}-${++uid}`;

/**
 * A simple form. Fields are added with helper methods and read back with values().
 * Number fields accept expressions such as 1/3, -∞ or sqrt(2).
 */
export class Form {
  constructor(core, { title, note, onSubmit, submitLabel = "Calculate", state = {}, onChange } = {}) {
    this.core = core;
    this.fields = [];
    this.state = state; // persisted field values (by key)
    this.onSubmit = onSubmit;
    this.onChange = onChange;
    this.groups = {};
    this.body = h("div", { class: "form-fields" });
    this.result = h("div", { class: "result", "aria-live": "polite" });
    this.submit = h("button", { class: "btn primary", type: "submit" }, submitLabel);
    this.el = h("form", { class: "stat-form", novalidate: true, onsubmit: (e) => { e.preventDefault(); this.run(); } },
      title ? h("h3", {}, title) : null,
      note ? h("p", { class: "muted small" }, note) : null,
      this.body,
      h("div", { class: "form-actions" }, this.submit),
      this.result);
  }

  add(field, group) {
    this.fields.push({ ...field, group });
    (group ? this.group(group) : this.body).append(field.row);
    return this;
  }

  /** Container for fields shown only in one mode (e.g. "data" or "stats"). */
  group(name) {
    if (!this.groups[name]) { this.groups[name] = h("div", { class: "field-group", "data-group": name }); this.body.append(this.groups[name]); }
    return this.groups[name];
  }

  showGroup(prefix, name) {
    for (const [g, el] of Object.entries(this.groups)) if (g.startsWith(prefix + ":")) el.hidden = g !== `${prefix}:${name}`;
  }

  remember(key, value) { this.state[key] = value; this.core.scheduleSave(); }

  number(key, label, def = "", { hint, group, placeholder } = {}) {
    const id = nextId("f");
    const input = h("input", { id, type: "text", inputmode: "decimal", autocomplete: "off", spellcheck: "false", value: this.state[key] ?? def, placeholder: placeholder ?? "", oninput: () => this.remember(key, input.value) });
    const row = h("div", { class: "field" }, h("label", { for: id }, label), input, hint ? h("span", { class: "hint" }, hint) : null);
    return this.add({ key, type: "number", input, row, label }, group);
  }

  text(key, label, def = "", { hint, group, placeholder } = {}) {
    const id = nextId("f");
    const input = h("input", { id, type: "text", autocomplete: "off", value: this.state[key] ?? def, placeholder: placeholder ?? "", oninput: () => this.remember(key, input.value) });
    const row = h("div", { class: "field" }, h("label", { for: id }, label), input, hint ? h("span", { class: "hint" }, hint) : null);
    return this.add({ key, type: "text", input, row, label }, group);
  }

  /** Comma/space separated numbers, e.g. "1, 2, 3". */
  numbers(key, label, def = "", opts = {}) {
    this.text(key, label, def, opts);
    this.fields[this.fields.length - 1].type = "numbers";
    return this;
  }

  list(key, label, { optional = false, def = "L1", group, multiple = false } = {}) {
    const id = nextId("f");
    const select = h("select", { id, multiple: multiple || null, onchange: () => this.remember(key, multiple ? [...select.selectedOptions].map((o) => o.value) : select.value) });
    const fill = () => {
      const cur = this.state[key] ?? (optional ? "" : def);
      clear(select);
      if (optional) select.append(h("option", { value: "" }, "(none)"));
      for (const n of this.core.lists.names()) {
        const len = this.core.lists.get(n).length;
        const opt = h("option", { value: n }, `${n}${len ? `  (${len})` : "  (empty)"}`);
        if (multiple ? (cur || []).includes(n) : n === cur) opt.selected = true;
        select.append(opt);
      }
    };
    fill();
    this.core.on("lists", fill);
    const row = h("div", { class: "field" }, h("label", { for: id }, label), select,
      multiple ? h("span", { class: "hint" }, "Hold Ctrl/⌘ (or tap on a phone) to choose several lists") : null);
    return this.add({ key, type: multiple ? "lists" : "list", input: select, row, label, optional }, group);
  }

  select(key, label, options, def, { group } = {}) {
    const id = nextId("f");
    const cur = this.state[key] ?? def ?? options[0][0];
    const select = h("select", { id, onchange: () => { this.remember(key, select.value); this.onChange?.(key, select.value); } },
      options.map(([v, t]) => h("option", { value: v, selected: v === cur }, t)));
    const row = h("div", { class: "field" }, h("label", { for: id }, label), select);
    return this.add({ key, type: "select", input: select, row, label }, group);
  }

  checkbox(key, label, def = false, { group } = {}) {
    const id = nextId("f");
    const input = h("input", { id, type: "checkbox", checked: this.state[key] ?? def, onchange: () => { this.remember(key, input.checked); this.onChange?.(key, input.checked); } });
    const row = h("div", { class: "field check" }, input, h("label", { for: id }, label));
    return this.add({ key, type: "checkbox", input, row, label }, group);
  }

  /** Segmented switch, e.g. Data | Stats. Shows field group `${key}:${value}`. */
  modeSwitch(key, options, def) {
    const cur = this.state[key] ?? def ?? options[0][0];
    const btns = options.map(([v, t]) => h("button", { type: "button", class: "seg-btn", "aria-pressed": String(v === cur), onclick: () => set(v) }, t));
    const set = (v) => {
      this.remember(key, v);
      btns.forEach((b, i) => b.setAttribute("aria-pressed", String(options[i][0] === v)));
      this.showGroup(key, v);
      this.onChange?.(key, v);
    };
    const row = h("div", { class: "field" }, h("div", { class: "seg", role: "group" }, btns));
    this.fields.push({ key, type: "mode", row, get value() { return this.state?.[key]; } });
    this.body.append(row);
    this._modes = this._modes || [];
    this._modes.push([key, () => this.state[key] ?? cur]);
    queueMicrotask(() => this.showGroup(key, this.state[key] ?? cur));
    return this;
  }

  modeValue(key) { const m = (this._modes || []).find(([k]) => k === key); return m ? m[1]() : undefined; }

  /** Read all visible fields; throws an Error naming the bad field. */
  values() {
    const out = {};
    for (const f of this.fields) {
      if (f.type === "mode") { out[f.key] = this.modeValue(f.key); continue; }
      if (f.row.closest("[hidden]")) continue;
      f.row.classList.remove("bad");
      try {
        out[f.key] = this.read(f);
      } catch (e) {
        f.row.classList.add("bad");
        f.input?.focus();
        throw new Error(`${f.label}: ${e.message}`);
      }
    }
    return out;
  }

  read(f) {
    const v = f.input.value;
    switch (f.type) {
      case "number": {
        if (!String(v).trim()) throw new Error("please enter a value");
        const x = this.core.engine.evaluate(v);
        if (typeof x !== "number" || Number.isNaN(x)) throw new Error("must be a number");
        return x;
      }
      case "numbers": {
        if (!String(v).trim()) throw new Error("please enter some numbers");
        return v.split(/[\s,;]+/).filter(Boolean).map((t) => {
          const x = this.core.engine.evaluate(t);
          if (typeof x !== "number") throw new Error(`"${t}" is not a number`);
          return x;
        });
      }
      case "list": return v || null;
      case "lists": return [...f.input.selectedOptions].map((o) => o.value);
      case "checkbox": return f.input.checked;
      default: return v;
    }
  }

  run() {
    clear(this.result);
    try {
      const v = this.values();
      const out = this.onSubmit(v, this);
      if (out instanceof Node) this.result.append(out);
    } catch (e) {
      this.result.append(h("div", { class: "error-box", role: "alert" }, e.message));
    }
  }
}

/** Format a number for results (respects settings). */
export function fmt(core, v, digits) {
  if (v === null || v === undefined) return "—";
  if (typeof v === "string") return v;
  if (Array.isArray(v)) return v.map((x) => fmt(core, x, digits)).join(", ");
  if (digits !== undefined && typeof v === "number" && Number.isFinite(v)) return String(+v.toFixed(digits));
  return core.engine.format(v);
}

/** Results table from [[label, value], …]. Values may be numbers, strings or nodes. */
export function resultTable(core, rows, { caption } = {}) {
  return h("table", { class: "result-table" },
    caption ? h("caption", {}, caption) : null,
    h("tbody", {}, rows.filter(Boolean).map(([k, v, cls]) =>
      h("tr", { class: cls || "" }, h("th", { scope: "row" }, k), h("td", {}, v instanceof Node ? v : fmt(core, v))))));
}

/** Grid table with headers. */
export function gridTable(core, headers, rows, { caption } = {}) {
  return h("div", { class: "table-scroll" }, h("table", { class: "grid-table" },
    caption ? h("caption", {}, caption) : null,
    h("thead", {}, h("tr", {}, headers.map((t) => h("th", { scope: "col" }, t)))),
    h("tbody", {}, rows.map((r) => h("tr", {}, r.map((c) => h("td", {}, c instanceof Node ? c : fmt(core, c))))))));
}

export function conditionsBox(conditions, warn) {
  if (!conditions || !conditions.length) return null;
  return h("div", { class: `conditions ${warn ? "warn" : ""}` },
    h("strong", {}, warn ? "⚠ Check the conditions" : "Conditions to check"),
    h("ul", {}, conditions.map((c) => h("li", {}, c))),
    h("span", { class: "small muted" }, "These are reminders only. The result is still shown."));
}

/** A small graph inside a result, plus a button to send the same layers to the Graph tab. */
export function miniGraph(core, layers, window, { height = "220px", sendLabel = "Open in Graph tab", onSend } = {}) {
  const scene = { functions: [], layers, window: { ...window }, sliders: {} };
  const view = new GraphView(core, { scene, height, label: "Result graph" });
  view.compile();
  const wrap = h("div", { class: "mini-graph" }, view.el,
    h("div", { class: "mini-graph-actions" },
      h("button", { type: "button", class: "btn small", onclick: () => view.zoom(0.8) }, "Zoom in"),
      h("button", { type: "button", class: "btn small", onclick: () => view.zoom(1.25) }, "Zoom out"),
      h("button", { type: "button", class: "btn small", onclick: () => {
        if (onSend) onSend(); else for (const l of layers) core.graph.addLayer(l);
        core.graph.setWindow({ ...view.win });
        core.showTab("graph");
      } }, sendLabel)));
  requestAnimationFrame(() => view.draw());
  return wrap;
}

/** Window suited to a shaded distribution layer. */
export function shadeWindow(shade) {
  const d = DISTRIBUTIONS[shade.dist];
  let xmin, xmax;
  if (d.discrete) { const [a, b] = d.support(shade.params); xmin = a - 1; xmax = b + 1; }
  else {
    [xmin, xmax] = d.range(shade.params);
    for (const [lo, hi] of shade.regions || []) {
      for (const v of [lo, hi]) if (Number.isFinite(v)) { xmin = Math.min(xmin, v - 0.5); xmax = Math.max(xmax, v + 0.5); }
    }
  }
  let ymax = 0;
  const n = 200;
  for (let i = 0; i <= n; i++) {
    const x = d.discrete ? Math.round(xmin + ((xmax - xmin) * i) / n) : xmin + ((xmax - xmin) * i) / n;
    const y = d.density(x, shade.params);
    if (Number.isFinite(y)) ymax = Math.max(ymax, y);
  }
  ymax = Math.min(ymax, 5) || 1;
  return { xmin, xmax, ymin: -ymax * 0.12, ymax: ymax * 1.15, xscl: 1, yscl: 1 };
}

export { fitWindow };
