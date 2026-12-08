// Matrices page: the grid editor for [A]–[J], quick fills, paste, lists link,
// copy/rename/clear.
import { h, clear, toast, cellText, matLabel } from "../ui.js";
import { MATRIX_NAMES, MAX_MATRIX } from "../../../core/core.js";
import { parseTable } from "../../statistics/sections/data.js";
import * as L from "../../../math/linalg.js";

export default {
  id: "editor",
  label: "Matrices",
  title: "Matrix editor",
  render(box, core, state, tab) {
    const coarse = window.matchMedia("(pointer: coarse)").matches;
    const name = () => tab.selected || "A";
    const pick = h("select", { "aria-label": "Matrix to edit", onchange: () => { tab.selected = pick.value; drawAll(); core.emit("matrix-select", pick.value); } });
    const rowsIn = h("input", { type: "number", min: 1, max: MAX_MATRIX, "aria-label": "Rows", class: "dim-in" });
    const colsIn = h("input", { type: "number", min: 1, max: MAX_MATRIX, "aria-label": "Columns", class: "dim-in" });
    const gridWrap = h("div", { class: "mat-editor-wrap" });
    const tools = h("div", { class: "data-toolbar" });
    const extra = h("div", {});
    let lastCell = null;
    let selfEdit = false; // true while a typed cell is being saved, so the grid is not redrawn under the cursor

    // Size of the matrix being edited (an empty matrix starts as 2×2 until a cell is filled).
    const dims = () => core.matrices.dims(name()) || [state.newRows || 2, state.newCols || 2];
    const current = () => (core.matrices.has(name()) ? core.matrices.get(name()) : null);

    const drawPick = () => {
      clear(pick).append(...MATRIX_NAMES.map((n) => h("option", { value: n, selected: n === name() }, matLabel(core, n))));
      const [r, c] = dims();
      rowsIn.value = r; colsIn.value = c;
    };

    const drawGrid = () => {
      const act = gridWrap.contains(document.activeElement) ? document.activeElement : null;
      const M = current();
      const [r, c] = dims();
      const table = h("table", { class: "mat-editor" },
        h("thead", {}, h("tr", {}, h("th", {}, ""), Array.from({ length: c }, (_, j) => h("th", { scope: "col" }, String(j + 1))))),
        h("tbody", {}, Array.from({ length: r }, (_, i) => h("tr", {}, h("th", { scope: "row" }, String(i + 1)),
          Array.from({ length: c }, (_, j) => h("td", {}, h("input", {
            type: "text", inputmode: coarse ? "none" : "text", autocomplete: "off", spellcheck: "false",
            value: M ? cellText(M[i][j]) : "", placeholder: M ? "" : "0",
            "data-r": i, "data-c": j, "aria-label": `[${name()}] row ${i + 1} column ${j + 1}`,
            onfocus: (e) => { lastCell = e.target; e.target.select(); },
            onchange: (e) => setCell(i, j, e.target.value),
            onkeydown: (e) => {
              if (e.key === "Enter" || e.key === "Tab" && !e.shiftKey) {
                if (e.key === "Enter") e.preventDefault(); else return;
                e.target.dispatchEvent(new Event("change"));
                moveFrom(i, j);
              } else if (e.key === "ArrowDown" || e.key === "ArrowUp") {
                e.preventDefault();
                e.target.dispatchEvent(new Event("change"));
                focusCell(i + (e.key === "ArrowDown" ? 1 : -1), j);
              }
            },
          })))))));
      clear(gridWrap).append(table);
      if (act) table.querySelector(`input[data-r="${act.dataset.r}"][data-c="${act.dataset.c}"]`)?.focus();
    };
    const focusCell = (i, j) => setTimeout(() => gridWrap.querySelector(`input[data-r="${i}"][data-c="${j}"]`)?.focus(), 0);
    const moveFrom = (i, j) => { const [, c] = dims(); focusCell(j + 1 < c ? i : i + 1, j + 1 < c ? j + 1 : 0); };

    const setCell = (i, j, text) => {
      const t = text.trim();
      const [r, c] = dims();
      const M = current() || Array.from({ length: r }, () => Array(c).fill(0));
      let v = 0;
      if (t !== "") {
        try { v = core.engine.evaluate(t); } catch (e) { toast(e.message, "warn"); drawGrid(); return; }
        if (typeof v !== "number" || !Number.isFinite(v)) { toast("Each entry must be a real number, such as 2, −1/3 or √2", "warn"); drawGrid(); return; }
      }
      if (current() && M[i][j] === v) return;
      M[i][j] = v;
      selfEdit = true;
      try { core.matrices.set(name(), M); } finally { selfEdit = false; }
    };

    const resize = () => {
      const r = Math.round(+rowsIn.value), c = Math.round(+colsIn.value);
      const [r0, c0] = dims();
      if (r === r0 && c === c0) return;
      if (!(r >= 1 && r <= MAX_MATRIX && c >= 1 && c <= MAX_MATRIX)) { toast(`Rows and columns go from 1 to ${MAX_MATRIX}`, "warn"); drawPick(); return; }
      const M = current();
      if (!M) { state.newRows = r; state.newCols = c; drawGrid(); return; }
      core.matrices.set(name(), Array.from({ length: r }, (_, i) => Array.from({ length: c }, (_, j) => M[i]?.[j] ?? 0)));
    };
    rowsIn.addEventListener("change", resize);
    colsIn.addEventListener("change", resize);

    const fill = (kind) => {
      const [r, c] = dims();
      if (kind === "identity" && r !== c) { toast("The identity matrix is square: set rows and columns to the same number", "warn"); return; }
      let M;
      if (kind === "identity") M = L.identity(r);
      else if (kind === "zero") M = Array.from({ length: r }, () => Array(c).fill(0));
      else {
        const lo = Math.round(+(state.randLo ?? -9)), hi = Math.round(+(state.randHi ?? 9));
        try { M = Array.from({ length: r }, () => core.random.randInt(lo, hi, c)); } catch (e) { toast(e.message, "warn"); return; }
      }
      core.matrices.set(name(), M);
    };

    const showExtra = (node) => { clear(extra); if (node) extra.append(node); };
    const closeBtn = () => h("button", { type: "button", class: "btn", onclick: () => showExtra(null) }, "Close");

    const pastePanel = () => {
      const area = h("textarea", { class: "paste", placeholder: "Paste a block of cells copied from Excel or Google Sheets, or type rows like\n1 2 3\n4 5 6" });
      return h("div", { class: "stat-form" }, h("h3", {}, `Paste into [${name()}]`), area,
        h("div", { class: "form-actions" },
          h("button", { type: "button", class: "btn primary", onclick: () => {
            const rows = parseTable(area.value).map((r) => r.filter((x) => x !== ""));
            if (!rows.length) { toast("Nothing to paste", "warn"); return; }
            try {
              const M = rows.map((r) => r.map((t) => { const v = core.engine.evaluate(t); if (typeof v !== "number") throw new Error(`"${t}" is not a number`); return v; }));
              core.matrices.set(name(), M);
              showExtra(null);
              toast(`[${name()}] is now ${M.length}×${M[0].length}`);
            } catch (e) { toast(e.message, "warn"); }
          } }, `Put into [${name()}]`), closeBtn()));
    };

    const listsPanel = () => {
      const M = current();
      const colSel = h("select", { "aria-label": "Column" }, M ? M[0].map((_, j) => h("option", { value: j + 1 }, `Column ${j + 1}`)) : []);
      const listSel = h("select", { "aria-label": "List" }, core.lists.names().map((n) => h("option", { value: n }, n)));
      const fromSel = h("select", { multiple: true, size: 4, "aria-label": "Lists to use as columns" }, core.lists.names().map((n) => h("option", { value: n }, `${n} (${core.lists.get(n).length})`)));
      return h("div", { class: "stat-form" }, h("h3", {}, "Lists and matrices"),
        M ? h("div", { class: "formula-row" }, h("span", {}, `Send a column of [${name()}] to a list:`), colSel, h("span", {}, "→"), listSel,
          h("button", { type: "button", class: "btn small primary", onclick: () => {
            core.lists.set(listSel.value, L.matrixColumn(M, +colSel.value));
            toast(`Column ${colSel.value} of [${name()}] is now in ${listSel.value}`);
          } }, "Send")) : h("p", { class: "small muted" }, `[${name()}] is empty, so there is no column to send.`),
        h("p", { class: "small" }, `Build [${name()}] from lists (each list becomes a column):`), fromSel,
        h("div", { class: "form-actions" },
          h("button", { type: "button", class: "btn small primary", onclick: () => {
            const names = [...fromSel.selectedOptions].map((o) => o.value);
            if (!names.length) { toast("Choose one or more lists", "warn"); return; }
            try { core.matrices.set(name(), L.listsToMatrix(names.map((n) => core.lists.get(n)))); toast(`[${name()}] built from ${names.join(", ")}`); showExtra(null); } catch (e) { toast(e.message, "warn"); }
          } }, `Build [${name()}]`), closeBtn()),
        h("p", { class: "small muted" }, "Typed versions: List▸matr(L1, L2)→[A] and Matr▸list([A], 1)→L1."));
    };

    const copyPanel = () => {
      const to = h("select", { "aria-label": "Target matrix" }, MATRIX_NAMES.filter((n) => n !== name()).map((n) => h("option", { value: n }, matLabel(core, n))));
      return h("div", { class: "stat-form" }, h("h3", {}, `Copy or rename [${name()}]`),
        h("div", { class: "formula-row" }, h("span", {}, "Target:"), to,
          h("button", { type: "button", class: "btn small", onclick: () => {
            if (core.matrices.has(to.value) && !confirm(`Replace what is in [${to.value}]?`)) return;
            try { core.matrices.copy(name(), to.value); toast(`Copied to [${to.value}]`); showExtra(null); } catch (e) { toast(e.message, "warn"); }
          } }, "Duplicate"),
          h("button", { type: "button", class: "btn small", onclick: () => {
            try { core.matrices.rename(name(), to.value); tab.selected = to.value; toast(`Renamed to [${to.value}]`); showExtra(null); drawAll(); } catch (e) { toast(e.message, "warn"); }
          } }, "Rename")), closeBtn());
    };

    const randomPanel = () => {
      const lo = h("input", { type: "number", value: state.randLo ?? -9, class: "dim-in", "aria-label": "Lowest", onchange: (e) => { state.randLo = +e.target.value; } });
      const hi = h("input", { type: "number", value: state.randHi ?? 9, class: "dim-in", "aria-label": "Highest", onchange: (e) => { state.randHi = +e.target.value; } });
      return h("div", { class: "stat-form" }, h("h3", {}, "Random whole numbers"),
        h("div", { class: "formula-row" }, h("span", {}, "From"), lo, h("span", {}, "to"), hi,
          h("button", { type: "button", class: "btn small primary", onclick: () => fill("random") }, `Fill [${name()}]`), closeBtn()),
        h("p", { class: "small muted" }, "Set a seed in Settings ⚙ to get the same random matrix again."));
    };

    const drawTools = () => {
      const has = core.matrices.has(name());
      clear(tools).append(
        h("button", { class: "btn small", onclick: () => fill("identity") }, "Identity"),
        h("button", { class: "btn small", onclick: () => fill("zero") }, "Zero"),
        h("button", { class: "btn small", onclick: () => showExtra(randomPanel()) }, "Random…"),
        h("button", { class: "btn small", onclick: () => showExtra(pastePanel()) }, "Paste…"),
        h("button", { class: "btn small", onclick: () => showExtra(listsPanel()) }, "Lists…"),
        h("button", { class: "btn small", disabled: !has, onclick: () => showExtra(copyPanel()) }, "Copy / rename…"),
        h("button", { class: "btn small danger", disabled: !has, onclick: () => { if (confirm(`Clear [${name()}]?`)) core.matrices.remove(name()); } }, "Clear"));
    };

    // Phone keypad for cells: digits, fraction bar and minus without the phone keyboard.
    const keypad = h("div", { class: "cell-pad", hidden: !coarse }, ["7", "8", "9", "/", "4", "5", "6", "−", "1", "2", "3", ".", "0", "√", "⌫", "→"].map((k) =>
      h("button", { type: "button", class: `key ${k === "→" ? "key-enter" : /[\/−√⌫]/.test(k) ? "key-op" : ""}`, onpointerdown: (e) => e.preventDefault(), onclick: () => {
        const cell = lastCell && gridWrap.contains(lastCell) ? lastCell : gridWrap.querySelector("input");
        if (!cell) return;
        if (k === "→") { cell.dispatchEvent(new Event("change")); moveFrom(+cell.dataset.r, +cell.dataset.c); return; }
        if (k === "⌫") { const s = cell.selectionStart ?? cell.value.length, en = cell.selectionEnd ?? s; cell.setRangeText("", s === en ? Math.max(0, s - 1) : s, en, "end"); }
        else { const s = cell.selectionStart ?? cell.value.length, en = cell.selectionEnd ?? cell.value.length; cell.setRangeText(k, s, en, "end"); }
        cell.focus();
      } }, k)));

    const drawAll = () => { drawPick(); drawGrid(); drawTools(); };
    core.on("matrices", (n) => { if (n === name() && !selfEdit) drawAll(); else { drawPick(); drawTools(); } });
    core.on("matrix-select", () => { showExtra(null); drawAll(); });
    core.on("settings", drawGrid);

    box.append(
      h("p", { class: "muted small" }, "Pick a matrix, set its size, then type the entries (Enter moves to the next one). Entries can be fractions or expressions such as 1/3, −2, √2 or π/4. You can also type ", h("code", {}, "[[1,2],[3,4]]→[A]"), " on the Scientific tab."),
      h("div", { class: "mat-editor-head" },
        h("label", {}, "Matrix ", pick),
        h("label", {}, "Rows ", rowsIn), h("span", { "aria-hidden": "true" }, "×"), h("label", {}, "Columns ", colsIn)),
      tools, extra, gridWrap, keypad);
    drawAll();
  },
};
