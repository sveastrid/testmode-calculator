// App start-up: builds the top bar, the tabs and the Settings / History / Help panels.
import { createCore } from "./core/core.js";
import { tabs } from "./tabs/registry.js";
import { h, clear, panel, toast } from "./ui/dom.js";
import { QUARTILE_METHODS } from "./math/describe.js";
import { clearState } from "./core/storage.js";
import { startMonitor } from "./core/monitor.js";
import { createClassroom } from "./firebase/student.js";

const core = createCore();
core.tabs = tabs;
window.calculator = core; // handy for debugging in the browser console

// 1. Every tab registers its functions in the shared engine.
for (const tab of tabs) {
  core.engine.register((typeof tab.functions === "function" ? tab.functions(core) : tab.functions) || [], tab.id);
  tab.loadState?.(core.state.tabs[tab.id]);
}
core.engine.restoreUserFunctions();

// 2. Theme
const applyTheme = () => {
  const t = core.state.settings.theme;
  document.documentElement.dataset.theme = t === "auto" ? (matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light") : t;
};
applyTheme();
core.on("settings", applyTheme);

// 3. Top bar and tab panes
const app = document.getElementById("app");
clear(app);
const tabBar = h("nav", { class: "tabs", role: "tablist", "aria-label": "Calculator sections" });
const panes = h("main", { class: "panes" });
const rendered = new Set();
const buttons = {};
const paneEls = {};

for (const tab of tabs) {
  buttons[tab.id] = h("button", { class: "tab", role: "tab", id: `tab-${tab.id}`, "aria-label": tab.label, "aria-controls": `pane-${tab.id}`, onclick: () => show(tab.id) },
    h("span", { class: "tab-icon", "aria-hidden": "true" }, tab.icon || ""), h("span", { class: "tab-label" }, tab.label),
    tab.shortLabel ? h("span", { class: "tab-label-short", "aria-hidden": "true" }, tab.shortLabel) : null);
  paneEls[tab.id] = h("section", { class: "pane", id: `pane-${tab.id}`, role: "tabpanel", "aria-labelledby": `tab-${tab.id}`, hidden: true });
  tabBar.append(buttons[tab.id]);
  panes.append(paneEls[tab.id]);
}

let current = null;
function show(id) {
  if (!core.policy.tabAllowed(id)) { toast("That tab is turned off for this test", "warn"); return; }
  const tab = tabs.find((t) => t.id === id) || tabs[0];
  if (!rendered.has(tab.id)) { tab.render(paneEls[tab.id], core); rendered.add(tab.id); }
  for (const t of tabs) {
    paneEls[t.id].hidden = t.id !== tab.id;
    buttons[t.id].setAttribute("aria-selected", String(t.id === tab.id));
  }
  current = tab.id;
  if (location.hash !== `#${tab.id}`) history.replaceState(null, "", `#${tab.id}`);
  tab.onShow?.();
}
core.on("tab", show);

const applyPolicy = () => {
  for (const t of tabs) buttons[t.id].hidden = !core.policy.tabAllowed(t.id);
  if (current && !core.policy.tabAllowed(current)) show(tabs.find((t) => core.policy.tabAllowed(t.id))?.id);
};
core.on("policy", applyPolicy);

// 4. Panels: History, Settings, Help
const historyPanel = panel("History", { onOpen: renderHistoryPanel });
const settingsPanel = panel("Settings", { onOpen: renderSettings });
const helpPanel = panel("Help and function list", { onOpen: renderHelp });
core.openHelp = (query) => { helpPanel.open(); if (query) { const q = helpPanel.body.querySelector("input"); q.value = query; q.dispatchEvent(new Event("input")); } };

const header = h("header", { class: "topbar" },
  h("div", { class: "brand" }, "Calculator"),
  tabBar,
  h("div", { class: "top-actions" },
    (core.classroom = createClassroom(core)).button,
    h("button", { class: "icon-btn", title: "History", "aria-label": "History", onclick: () => historyPanel.open() }, "⏱"),
    h("button", { class: "icon-btn", title: "Help and functions", "aria-label": "Help", onclick: () => helpPanel.open() }, "?"),
    h("button", { class: "icon-btn", title: "Settings", "aria-label": "Settings", onclick: () => settingsPanel.open() }, "⚙")));
app.append(header, panes);

function renderHistoryPanel(body) {
  clear(body);
  const items = core.history.items.slice().reverse();
  body.append(
    h("p", { class: "muted small" }, "Tap an entry to copy it to the Scientific tab. Ans = ", h("b", {}, core.engine.format(core.state.ans))),
    items.length ? h("ol", { class: "history-list" }, items.map((it) => h("li", {},
      h("button", { class: "hist-row", onclick: () => { show("scientific"); const inp = document.querySelector(".sci-input"); inp.value = it.input; inp.dispatchEvent(new Event("input")); historyPanel.close(); } },
        it.html ? h("span", { class: "pretty", html: it.html }) : h("span", {}, it.input),
        it.outHtml ? h("span", { class: "out mat-scroll", html: it.outHtml }) : h("span", { class: it.error ? "err" : "out" }, it.output))))) : h("p", { class: "muted" }, "No calculations yet."),
    h("button", { class: "btn", onclick: () => { core.history.clear(); renderHistoryPanel(body); } }, "Clear history"));
}

function renderSettings(body) {
  clear(body);
  const s = core.state.settings;
  const set = (k, v) => { s[k] = v; core.emit("settings"); };
  const radio = (key, label, options) => h("fieldset", { class: "setting" }, h("legend", {}, label),
    options.map(([v, t]) => h("label", { class: "radio" }, h("input", { type: "radio", name: key, value: v, checked: s[key] === v, onchange: () => set(key, v) }), t)));
  body.append(
    radio("angle", "Angle mode", [["RAD", "Radians"], ["DEG", "Degrees"]]),
    radio("format", "Number format", [["float", "Float (up to 10 digits)"], ["fix", "Fixed decimals"], ["sci", "Scientific"]]),
    h("label", { class: "setting" }, "Decimal places for Fixed / Scientific ",
      h("input", { type: "number", min: 0, max: 12, value: s.digits, onchange: (e) => set("digits", Math.max(0, Math.min(12, +e.target.value || 0))) })),
    radio("exact", "Answers", [[false, "Decimals (0.75)"], [true, "Fractions when exact (3/4)"]].map(([v, t]) => [v, t])),
    radio("quartile", "Quartile method (use the one your textbook uses)", Object.entries(QUARTILE_METHODS)),
    radio("theme", "Appearance", [["auto", "Match device"], ["light", "Light"], ["dark", "Dark"]]),
    h("fieldset", { class: "setting" }, h("legend", {}, "Random numbers"),
      h("p", { class: "small muted" }, "Set a seed to get the same random numbers again (for example so a whole class gets the same sample)."),
      h("button", { class: "btn small", onclick: () => { const v = prompt("Seed (any whole number)"); if (v !== null && v.trim()) { core.state.seed = Math.floor(+v); core.random.seed(core.state.seed); core.scheduleSave(); toast(`Seed set to ${core.state.seed}`); } } }, "Set seed")),
    h("fieldset", { class: "setting" }, h("legend", {}, "Saved work"),
      h("p", { class: "small muted" }, "Lists, matrices, variables, history and graphs are saved on this device only, so they survive a page reload."),
      h("button", { class: "btn danger small", onclick: () => { if (confirm("Erase all lists, matrices, variables, history and graphs on this device?")) { clearState(); location.reload(); } } }, "Erase everything")),
    h("p", { class: "small muted" }, `Test mode: ${core.policy.current.name}.`));
  // The "exact" radio stores booleans.
  body.querySelectorAll('input[name="exact"]').forEach((el) => { el.checked = String(s.exact) === el.value; el.onchange = () => set("exact", el.value === "true"); });
}

function renderHelp(body) {
  clear(body);
  const q = h("input", { type: "search", class: "help-search", placeholder: "Search functions, e.g. normal, mean, sin", "aria-label": "Search functions" });
  const list = h("div", { class: "help-list" });
  const draw = () => {
    clear(list);
    const term = q.value.trim().toLowerCase();
    const items = [...core.engine.catalog.values()].filter((f) => !term || `${f.name} ${f.help} ${f.category}`.toLowerCase().includes(term));
    const byCat = new Map();
    items.forEach((f) => { const c = f.category || "Other"; if (!byCat.has(c)) byCat.set(c, []); byCat.get(c).push(f); });
    for (const [cat, fs] of byCat) {
      list.append(h("h3", {}, cat), ...fs.map((f) => h("div", { class: "help-card" },
        h("div", { class: "help-sig" }, h("code", {}, `${f.name}(${(f.args || []).join(", ")})`),
          h("button", { class: "btn small", onclick: () => { show("scientific"); const inp = document.querySelector(".sci-input"); inp.setRangeText(`${f.name}(`, inp.selectionStart ?? inp.value.length, inp.selectionEnd ?? inp.value.length, "end"); inp.dispatchEvent(new Event("input")); helpPanel.close(); } }, "Insert")),
        h("p", {}, f.help),
        f.args?.length ? h("p", { class: "small muted" }, "Inputs: ", f.args.join(", "), ". Inputs written like σ=1 are optional and use that default.") : null,
        f.example ? h("p", { class: "small" }, "Example: ", h("code", {}, f.example)) : null)));
    }
    if (!items.length) list.append(h("p", { class: "muted" }, "No function matches."));
  };
  q.addEventListener("input", draw);
  body.append(
    h("details", { class: "help-tips" }, h("summary", {}, "Typing tips"),
      h("ul", {},
        h("li", {}, "Implicit multiplication works: 2π, 3(x+1), 2sin(30)."),
        h("li", {}, "Store with → (STO→): 5→A, {1,2,3}→L1. Define functions: f(x)=x^2+1."),
        h("li", {}, "Lists use braces {1, 2, 3}. Lists L1–L6 and your own named lists work in every function, for example mean(L1)."),
        h("li", {}, "Use ∞ or Infinity for no bound: normalcdf(1.5, ∞)."),
        h("li", {}, "Fractions: 3/4 ▸Frac. Mixed numbers: 2 1/3 means 2⅓."),
        h("li", {}, "Ans is the last answer. On an empty line, pressing an operator starts from Ans."),
        h("li", {}, "Matrices: [A] to [J] (enter them on the Matrices tab, or type [[1,2],[3,4]]→[A]). [A]*[B] is the matrix product, [A]⁻¹ the inverse and [A]ᵀ the transpose. Lists {…} still work item by item."))),
    q, list);
  draw();
  setTimeout(() => q.focus(), 50);
}

// 5. Start on the tab in the address bar (so a reload keeps your place).
show((location.hash || "").slice(1) || tabs[0].id);
applyPolicy();
window.addEventListener("hashchange", () => { const id = location.hash.slice(1); if (id && id !== current && buttons[id]) show(id); });

// 6. Presence monitor: reports to the instructor's page once the student joins a class.
core.monitor = startMonitor(core, core.classroom.reporter);
