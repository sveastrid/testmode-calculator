// Statistics tab: a sub-menu (left sidebar on laptops, dropdown on phones)
// with Data, Describe, Probability, Distributions, Intervals, Tests, Regression and Plots.
import { h, clear } from "../../ui/dom.js";
import { statFunctions } from "./functions.js";
import data from "./sections/data.js";
import describe from "./sections/describe.js";
import probability from "./sections/probability.js";
import distributions from "./sections/distributions.js";
import intervals from "./sections/intervals.js";
import tests from "./sections/tests.js";
import regression from "./sections/regression.js";
import plots from "./sections/plots.js";

const SECTIONS = [data, describe, probability, distributions, intervals, tests, regression, plots];

export default {
  id: "statistics",
  label: "Statistics",
  shortLabel: "Stats",
  icon: "📊",
  functions: (core) => statFunctions(core),
  sections: SECTIONS.map((s) => ({ id: s.id, label: s.label, flag: s.flag })),
  // Features an instructor can lock for a test.
  testModeFlags: ["csvImport", "distributions", "intervals", "tests", "regression", "plots", "random"],

  render(container, core) {
    this.core = core;
    const st = (core.state.tabs.statistics ||= { section: "data", forms: {} });
    st.forms ||= {};
    const nav = h("nav", { class: "stats-nav", "aria-label": "Statistics menu" });
    const select = h("select", { "aria-label": "Statistics menu", onchange: () => open(select.value) });
    const main = h("div", { class: "stats-main" });
    const rendered = {};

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
        s.render(box, core, st.forms[s.id]);
        rendered[s.id] = box;
        main.append(box);
      }
      rendered[s.id].hidden = false;
      drawNav();
      main.scrollTop = 0;
      core.scheduleSave();
    };

    core.on("policy", () => open(st.section));
    container.append(h("div", { class: "stats" }, nav, h("div", { class: "stats-select" }, select), main));
    open(st.section);
  },

  saveState() { return this.core?.state.tabs.statistics; },
  loadState() {},
};
