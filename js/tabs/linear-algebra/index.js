// Matrices tab (id "linear-algebra"): a matrix bar for [A]–[J] on top, and a
// sub-menu (left sidebar on laptops, dropdown on phones) with Matrices, Arithmetic,
// Row reduce, Systems, Properties, Eigen and Vectors.
import { h, clear } from "../../ui/dom.js";
import { MATRIX_NAMES } from "../../core/core.js";
import { matrixFunctions } from "./functions.js";
import editor from "./sections/editor.js";
import arithmetic from "./sections/arithmetic.js";
import rowReduce from "./sections/row-reduce.js";
import systems from "./sections/systems.js";
import properties from "./sections/properties.js";
import eigen from "./sections/eigen.js";
import vectors from "./sections/vectors.js";

const SECTIONS = [editor, arithmetic, rowReduce, systems, properties, eigen, vectors];

export default {
  id: "linear-algebra",
  label: "Matrices",
  icon: "▦",
  functions: (core) => matrixFunctions(core),
  sections: SECTIONS.map((s) => ({ id: s.id, label: s.label, flag: s.flag })),
  // Features an instructor can lock for a test. Single row operations
  // (rowSwap, multR, mRowAdd) stay on even when rref is locked.
  testModeFlags: ["rref", "solve", "inverse", "det", "eigen"],

  render(container, core) {
    this.core = core;
    const st = (core.state.tabs["linear-algebra"] ||= {});
    st.section ||= "editor";
    st.forms ||= {};
    st.selected ||= "A";
    if (st.fractions === undefined) st.fractions = true;

    const bar = h("div", { class: "mat-bar", role: "toolbar", "aria-label": "Matrices [A] to [J]" });
    const nav = h("nav", { class: "stats-nav", "aria-label": "Matrices menu" });
    const select = h("select", { "aria-label": "Matrices menu", onchange: () => open(select.value) });
    const main = h("div", { class: "stats-main" });
    const rendered = {};

    const drawBar = () => {
      clear(bar).append(
        ...MATRIX_NAMES.map((n) => {
          const d = core.matrices.dims(n);
          return h("button", { class: `mat-chip ${d ? "" : "empty"}`, "aria-pressed": String(st.section === "editor" && st.selected === n), title: d ? `Edit [${n}]` : `[${n}] is empty. Tap to enter it.`,
            onclick: () => { st.selected = n; open("editor"); core.emit("matrix-select", n); } },
          h("b", {}, `[${n}]`), h("span", {}, d ? `${d[0]}×${d[1]}` : "—"));
        }),
        h("label", { class: "chip frac-toggle", title: "Show answers as exact fractions" },
          h("input", { type: "checkbox", checked: st.fractions, onchange: (e) => { st.fractions = e.target.checked; core.emit("settings"); } }), " a/b"));
    };

    const visible = () => SECTIONS.filter((s) => core.policy.featureAllowed(s.flag));
    const drawNav = () => {
      clear(nav); clear(select);
      for (const s of visible()) {
        nav.append(h("button", { "aria-current": String(s.id === st.section), onclick: () => open(s.id) }, s.label));
        select.append(h("option", { value: s.id, selected: s.id === st.section }, s.label));
      }
    };

    const open = (id) => {
      const s = visible().find((x) => x.id === id) || visible()[0];
      st.section = s.id;
      for (const el of Object.values(rendered)) el.hidden = true;
      if (!rendered[s.id]) {
        const box = h("div", { class: "section" }, h("h2", {}, s.title || s.label));
        st.forms[s.id] ||= {};
        s.render(box, core, st.forms[s.id], st);
        rendered[s.id] = box;
        main.append(box);
      }
      rendered[s.id].hidden = false;
      drawNav(); drawBar();
      main.scrollTop = 0;
      core.scheduleSave();
    };

    core.on("matrices", drawBar);
    core.on("policy", () => open(st.section));
    container.append(h("div", { class: "matrices" }, bar, h("div", { class: "stats" }, nav, h("div", { class: "stats-select" }, select), main)));
    open(st.section);
  },

  saveState() { return this.core?.state.tabs["linear-algebra"]; },
  loadState() {},
};
