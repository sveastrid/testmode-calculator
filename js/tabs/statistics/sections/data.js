// Data: spreadsheet-style list editor, paste/CSV import, sorting and column formulas.
import { h, clear, toast } from "../../../ui/dom.js";

/** Split pasted text (from Excel, Google Sheets or a CSV file) into rows of cells. */
export function parseTable(text) {
  const lines = text.replace(/\r/g, "").split("\n").filter((l) => l.trim() !== "");
  const sep = lines.some((l) => l.includes("\t")) ? "\t" : lines.some((l) => l.includes(",")) ? "," : lines.some((l) => l.includes(";")) ? ";" : /\s+/;
  return lines.map((l) => l.split(sep).map((c) => c.trim().replace(/^"(.*)"$/, "$1")));
}

const isNum = (s) => s !== "" && !Number.isNaN(Number(s));

export default {
  id: "data",
  label: "Data",
  title: "Data lists",
  render(box, core, state) {
    state.selected ||= "L1";
    const sheetWrap = h("div", { class: "sheet-wrap" });
    const toolbar = h("div", { class: "data-toolbar" });
    const formula = h("input", { type: "text", placeholder: "e.g. L3 = L1 − L2   or   L2 = log(L1)   or   L1 = randNorm(100, 15, 30)", "aria-label": "Column formula", value: state.formula || "" });
    const pasteBox = h("div", { class: "stat-form", hidden: true });

    const sel = () => (core.lists.has(state.selected) ? state.selected : (state.selected = "L1"));

    const drawToolbar = () => {
      clear(toolbar).append(
        h("strong", {}, `Selected: ${sel()}`),
        h("button", { class: "btn small", onclick: newList }, "+ New list"),
        h("button", { class: "btn small", onclick: renameList, disabled: core.lists.isStandard(sel()) }, "Rename"),
        h("button", { class: "btn small", onclick: () => sortList(1) }, "Sort ↑"),
        h("button", { class: "btn small", onclick: () => sortList(-1) }, "Sort ↓"),
        h("button", { class: "btn small", onclick: clearList }, core.lists.isStandard(sel()) ? "Clear" : "Delete"),
        h("button", { class: "btn small", onclick: () => { pasteBox.hidden = !pasteBox.hidden; } }, "Paste data"),
        core.policy.featureAllowed("csvImport") ? h("label", { class: "btn small" }, "Import CSV",
          h("input", { type: "file", accept: ".csv,.txt,text/csv", hidden: true, onchange: (e) => importFile(e.target.files[0]) })) : null,
        h("button", { class: "btn small", onclick: clearAll }, "Clear all"),
      );
    };

    const drawSheet = () => {
      const names = core.lists.names();
      const cols = names.map((n) => core.lists.get(n));
      const rows = Math.max(10, ...cols.map((c) => c.length + 1));
      const table = h("table", { class: "sheet" },
        h("thead", {}, h("tr", {}, h("th", {}, ""), names.map((n) =>
          h("th", { class: n === sel() ? "sel" : "", scope: "col" }, h("button", { title: `Select ${n}`, onclick: () => { state.selected = n; drawAll(); } }, n))))),
        h("tbody", {}, Array.from({ length: rows }, (_, r) => h("tr", {},
          h("td", { class: "idx" }, String(r + 1)),
          names.map((n, c) => h("td", {}, h("input", {
            type: "text", inputmode: "decimal", enterkeyhint: "next", value: cols[c][r] ?? "", "data-row": r, "data-col": c, "aria-label": `${n} row ${r + 1}`,
            onfocus: () => { if (state.selected !== n) { state.selected = n; drawToolbar(); markSel(); } },
            onchange: (e) => { if (!e.target.dataset.committed) setCell(n, r, e.target.value); },
            onkeydown: (e) => {
              if (e.isComposing) return;
              const enter = e.key === "Enter" || e.keyCode === 13;
              if (!enter && e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
              e.preventDefault();
              const step = e.key === "ArrowUp" || (enter && e.shiftKey) ? -1 : 1;
              // Save the value now. Mark the box as saved so the browser's own "change"
              // (fired when the old box is replaced) doesn't save it a second time.
              e.target.dataset.committed = "1";
              const ok = setCell(n, r, e.target.value);
              // The table was redrawn, so look the next box up in the new table.
              // Focusing right away (not later) keeps phone keyboards open.
              focusCell(ok ? Math.max(0, r + step) : r, c);
            },
          })))))));
      clear(sheetWrap).append(table);
    };
    const focusCell = (row, col) => sheetWrap.querySelector(`input[data-row="${row}"][data-col="${col}"]`)?.focus();
    const markSel = () => sheetWrap.querySelectorAll("th").forEach((th) => th.classList.toggle("sel", th.textContent === sel()));
    const drawAll = () => { drawToolbar(); drawSheet(); };

    const setCell = (name, row, text) => {
      const list = core.lists.get(name);
      const t = text.trim();
      if (t === "") {
        if (row < list.length) { list.splice(row, 1); }
      } else {
        let v;
        try { v = core.engine.evaluate(t); } catch (e) { toast(e.message, "warn"); drawSheet(); return false; }
        if (typeof v !== "number") { toast("Each cell must be a number", "warn"); drawSheet(); return false; }
        while (list.length < row) list.push(0);
        list[row] = v;
      }
      core.lists.set(name, list);
      drawSheet();
      return true;
    };

    const newList = () => {
      const n = prompt("Name for the new list (2–8 capital letters or digits, e.g. HEIGHT)");
      if (!n) return;
      try { core.lists.create(n.trim().toUpperCase()); state.selected = n.trim().toUpperCase(); drawAll(); } catch (e) { toast(e.message, "warn"); }
    };
    const renameList = () => {
      const n = prompt(`New name for ${sel()}`, sel());
      if (!n || n === sel()) return;
      try { core.lists.rename(sel(), n.trim().toUpperCase()); state.selected = n.trim().toUpperCase(); drawAll(); } catch (e) { toast(e.message, "warn"); }
    };
    const sortList = (dir) => { core.lists.set(sel(), core.lists.get(sel()).sort((a, b) => dir * (a - b))); drawSheet(); };
    const clearList = () => {
      const n = sel();
      if (!confirm(core.lists.isStandard(n) ? `Clear all values in ${n}?` : `Delete the list ${n}?`)) return;
      core.lists.remove(n); if (!core.lists.has(n)) state.selected = "L1"; drawAll();
    };
    const clearAll = () => {
      if (!confirm("Clear L1–L6 and delete all your own lists?")) return;
      for (const n of core.lists.names()) core.lists.remove(n);
      state.selected = "L1"; drawAll();
    };

    const runFormula = () => {
      const text = formula.value.trim();
      state.formula = text;
      const m = text.match(/^([A-Za-z][A-Za-z0-9_]*)\s*=\s*(.+)$/s);
      if (!m) { toast("Write it as LIST = formula, for example L3 = L1 − L2", "warn"); return; }
      const name = m[1].toUpperCase();
      try {
        if (!core.policy.featureAllowed("random") && /rand/i.test(m[2])) throw new Error("Random numbers are turned off for this test");
        let v = core.engine.evaluate(m[2]);
        if (typeof v === "number") throw new Error("The formula gives one number, not a list. Use a list in it, for example L1 * 2.");
        if (!Array.isArray(v)) throw new Error("The formula must give a list");
        v = v.flat(Infinity);
        if (!v.every((x) => typeof x === "number")) throw new Error("The result has items that are not numbers");
        if (!core.lists.has(name)) core.lists.create(name);
        core.lists.set(name, v);
        state.selected = name;
        drawAll();
        toast(`${name} now has ${v.length} values`);
      } catch (e) { toast(e.message, "warn"); }
    };

    // Paste / import
    const pasteArea = h("textarea", { class: "paste", placeholder: "Paste cells copied from Excel or Google Sheets here. One column per list. A first row of names (like HEIGHT) creates lists with those names." });
    const fillFrom = (text) => {
      const rows = parseTable(text);
      if (!rows.length) { toast("Nothing to paste", "warn"); return; }
      const header = rows[0].some((c) => c && !isNum(c)) ? rows.shift() : null;
      const ncol = Math.max(...rows.map((r) => r.length));
      const startIdx = Math.max(0, core.lists.names().indexOf(sel()));
      const made = [];
      for (let c = 0; c < ncol; c++) {
        const vals = rows.map((r) => r[c]).filter((x) => x !== undefined && x !== "").map(Number);
        if (vals.some(Number.isNaN)) { toast(`Column ${c + 1} has text that isn't a number; it was skipped`, "warn"); continue; }
        let name = header?.[c] ? header[c].toUpperCase().replace(/[^A-Z0-9_]/g, "").slice(0, 8) : null;
        if (!name || !/^[A-Z][A-Z0-9_]{1,7}$/.test(name)) name = core.lists.names()[startIdx + c] || `L${Math.min(6, c + 1)}`;
        try { if (!core.lists.has(name)) core.lists.create(name); core.lists.set(name, vals); made.push(`${name} (${vals.length})`); } catch (e) { toast(e.message, "warn"); }
      }
      if (made.length) toast(`Filled ${made.join(", ")}`);
      drawAll();
    };
    pasteBox.append(h("h3", {}, "Paste data"), pasteArea,
      h("p", { class: "small muted" }, "Columns fill lists starting at the selected list, unless the first row has names."),
      h("div", { class: "form-actions" }, h("button", { class: "btn primary", onclick: () => { fillFrom(pasteArea.value); pasteArea.value = ""; pasteBox.hidden = true; } }, "Put into lists"),
        h("button", { class: "btn", onclick: () => { pasteBox.hidden = true; } }, "Cancel")));
    const importFile = (file) => {
      if (!file) return;
      if (!core.policy.featureAllowed("csvImport")) { toast("CSV import is turned off for this test", "warn"); return; }
      file.text().then(fillFrom);
    };

    const quick = (label, text) => h("button", { class: "btn small", type: "button", onclick: () => { formula.value = text; formula.focus(); } }, label);
    box.append(
      h("p", { class: "muted small" }, "Type numbers into the columns (Enter moves down, Shift+Enter moves up). Tap a list name to select it. Lists are shared with every tab, so mean(L1) works on the Scientific tab too."),
      toolbar, pasteBox, sheetWrap,
      h("div", { class: "stat-form" },
        h("h3", {}, "Column formula"),
        h("p", { class: "small muted" }, "Fill a list from a formula. Lists work item by item."),
        h("div", { class: "formula-row" }, formula, h("button", { class: "btn primary", onclick: runFormula }, "Apply")),
        h("div", { class: "data-toolbar" }, h("span", { class: "small muted" }, "Examples:"),
          quick("Differences", "L3 = L1 − L2"), quick("log", "L2 = log(L1)"), quick("z-scores", "L2 = (L1 − mean(L1)) / stdDev(L1)"),
          quick("1 to 20", "L1 = seq(k, k, 1, 20)"), quick("Random normal", "L1 = randNorm(100, 15, 30)"), quick("Dice", "L1 = randInt(1, 6, 50)"), quick("Binomial", "L1 = randBin(10, 0.5, 25)"),
          h("span", { class: "small muted" }, "Set a seed in Settings ⚙ to repeat random results."))));
    formula.addEventListener("keydown", (e) => { if (e.key === "Enter") runFormula(); });
    core.on("lists", () => { if (!box.contains(document.activeElement) || document.activeElement === formula) drawAll(); });
    drawAll();
  },
};
