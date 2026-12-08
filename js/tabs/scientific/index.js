// Scientific tab: typed input with a TI-style keypad.
import { h, clear, toast } from "../../ui/dom.js";
import { nCr, nPr } from "../../math/distributions.js";
import { toHtml } from "../../core/pretty.js";

const num = (v, name) => { if (typeof v !== "number") throw new Error(`${name} must be a number`); return v; };

// Functions this tab adds to the shared engine (math.js already has the rest).
const functions = [
  { name: "nCr", args: ["n", "r"], help: "Combinations: ways to choose r items from n when order doesn't matter.", example: "nCr(10, 3) = 120", category: "Counting", fn: (n, r) => nCr(num(n, "n"), num(r, "r")) },
  { name: "nPr", args: ["n", "r"], help: "Permutations: ways to arrange r items chosen from n when order matters.", example: "nPr(10, 3) = 720", category: "Counting", fn: (n, r) => nPr(num(n, "n"), num(r, "r")) },
  { name: "ipart", args: ["x"], help: "Integer part (drops the decimals, toward 0).", example: "ipart(-3.7) = -3", category: "Number", fn: (x) => Math.trunc(x) },
  { name: "fpart", args: ["x"], help: "Fraction part: x − ipart(x).", example: "fpart(3.75) = 0.75", category: "Number", fn: (x) => x - Math.trunc(x) },
  { name: "root", args: ["x", "n"], help: "n-th root of x. Odd roots of negative numbers are allowed.", example: "root(32, 5) = 2", category: "Powers", fn: (x, n) => (x < 0 && n % 2 === 1 ? -Math.pow(-x, 1 / n) : Math.pow(x, 1 / n)) },
  { name: "toRad", args: ["degrees"], help: "Convert degrees to radians.", example: "toRad(180) = 3.14159…", category: "Angles", fn: (d) => (d * Math.PI) / 180 },
  { name: "toDeg", args: ["radians"], help: "Convert radians to degrees.", example: "toDeg(pi) = 180", category: "Angles", fn: (r) => (r * 180) / Math.PI },
  { name: "logb", args: ["x", "b"], help: "Logarithm of x in base b (same as log(x, b)).", example: "logb(8, 2) = 3", category: "Logs", fn: (x, b) => Math.log(x) / Math.log(b) },
  // Built into math.js or the engine; listed for the help catalog.
  { name: "sin", args: ["x"], help: "Sine. Uses the DEG/RAD setting.", example: "sin(30) = 0.5 in DEG", category: "Trig" },
  { name: "cos", args: ["x"], help: "Cosine. Uses the DEG/RAD setting.", example: "cos(pi) = -1 in RAD", category: "Trig" },
  { name: "tan", args: ["x"], help: "Tangent. Uses the DEG/RAD setting.", example: "tan(45) = 1 in DEG", category: "Trig" },
  { name: "asin", args: ["x"], help: "Inverse sine sin⁻¹. Answer in degrees or radians depending on the setting.", example: "asin(0.5) = 30 in DEG", category: "Trig" },
  { name: "acos", args: ["x"], help: "Inverse cosine cos⁻¹.", example: "acos(0) = 90 in DEG", category: "Trig" },
  { name: "atan", args: ["x"], help: "Inverse tangent tan⁻¹.", example: "atan(1) = 45 in DEG", category: "Trig" },
  { name: "sinh", args: ["x"], help: "Hyperbolic sine. Also cosh, tanh, asinh, acosh, atanh.", example: "sinh(0) = 0", category: "Hyperbolic" },
  { name: "ln", args: ["x"], help: "Natural logarithm (base e).", example: "ln(e) = 1", category: "Logs" },
  { name: "log", args: ["x", "base=10"], help: "Logarithm. Base 10 unless you give a base.", example: "log(1000) = 3, log(8, 2) = 3", category: "Logs" },
  { name: "exp", args: ["x"], help: "e to the power x.", example: "exp(1) = 2.71828…", category: "Logs" },
  { name: "sqrt", args: ["x"], help: "Square root (√).", example: "sqrt(16) = 4", category: "Powers" },
  { name: "cbrt", args: ["x"], help: "Cube root (∛).", example: "cbrt(-27) = -3", category: "Powers" },
  { name: "abs", args: ["x"], help: "Absolute value.", example: "abs(-5) = 5", category: "Number" },
  { name: "round", args: ["x", "n=0"], help: "Round x to n decimal places.", example: "round(3.14159, 2) = 3.14", category: "Number" },
  { name: "floor", args: ["x"], help: "Round down to a whole number.", example: "floor(-2.5) = -3", category: "Number" },
  { name: "ceil", args: ["x"], help: "Round up to a whole number.", example: "ceil(2.1) = 3", category: "Number" },
  { name: "mod", args: ["a", "b"], help: "Remainder of a ÷ b. You can also type a mod b.", example: "mod(17, 5) = 2", category: "Number" },
  { name: "gcd", args: ["a", "b", "…"], help: "Greatest common divisor.", example: "gcd(12, 18) = 6", category: "Number" },
  { name: "lcm", args: ["a", "b", "…"], help: "Least common multiple.", example: "lcm(4, 6) = 12", category: "Number" },
  { name: "factorial", args: ["n"], help: "n! (you can also type 5!).", example: "5! = 120", category: "Counting" },
];

// Keypad definitions. Each key: [label, insert, 2nd label, 2nd insert, class]
const FN_KEYS = [
  [["sin", "sin(", "sin⁻¹", "sin⁻¹("], ["cos", "cos(", "cos⁻¹", "cos⁻¹("], ["tan", "tan(", "tan⁻¹", "tan⁻¹("], ["ln", "ln(", "eˣ", "e^("], ["log", "log(", "10ˣ", "10^("]],
  [["x²", "²", "x³", "³"], ["xʸ", "^", "ˣ√y", "root("], ["√", "√(", "∛", "∛("], ["x⁻¹", "⁻¹", "|x|", "abs("], ["π", "π", "e", "e"]],
  [["(", "("], [")", ")"], [",", ","], ["n!", "!", "nPr", "nPr("], ["nCr", "nCr(", "mod", " mod "]],
  [["a/b", "/", "▸Frac", "▸Frac"], ["▸Dec", "▸Dec", "%", "%"], ["STO→", "→", "RCL", "@rcl"], ["{ }", "{", "}", "}"], ["x", "x", "y", "y"]],
];
const NUM_KEYS = [
  [["AC", "@clear", null, null, "key-danger"], ["⌫", "@back", null, null, "key-op"], ["◀", "@left", null, null, "key-op"], ["▶", "@right", null, null, "key-op"]],
  [["7", "7"], ["8", "8"], ["9", "9"], ["÷", "÷", null, null, "key-op"]],
  [["4", "4"], ["5", "5"], ["6", "6"], ["×", "×", null, null, "key-op"]],
  [["1", "1"], ["2", "2"], ["3", "3"], ["−", "−", null, null, "key-op"]],
  [["0", "0"], [".", "."], ["(−)", "−"], ["+", "+", null, null, "key-op"]],
  [["Ans", "Ans"], ["EE", "ᴇ"], ["⏎", "@enter", null, null, "key-enter wide"]],
];
const MORE = [
  ["Hyperbolic", [["sinh", "sinh("], ["cosh", "cosh("], ["tanh", "tanh("], ["sinh⁻¹", "asinh("], ["cosh⁻¹", "acosh("], ["tanh⁻¹", "atanh("]]],
  ["Numbers", [["round", "round("], ["floor", "floor("], ["ceil", "ceil("], ["ipart", "ipart("], ["fpart", "fpart("], ["abs", "abs("], ["mod", "mod("], ["gcd", "gcd("], ["lcm", "lcm("]]],
  ["Logs & roots", [["log_b", "log(", "log(x, b)"], ["ˣ√y", "root(", "root(x, n)"], ["∛", "∛("], ["exp", "exp("]]],
  ["Angles", [["→rad", "toRad("], ["→deg", "toDeg("]]],
  ["Counting", [["n!", "!"], ["nPr", "nPr("], ["nCr", "nCr("]]],
  ["Fractions", [["a/b", "/"], ["mixed", " ", "type 2 1/3 for 2⅓"], ["▸Frac", "▸Frac"], ["▸Dec", "▸Dec"]]],
  ["Matrices", [["[A]", "[A]"], ["[B]", "[B]"], ["[C]", "[C]"], ["[D]", "[D]"], ["[E]", "[E]"], ["Aᵀ", "ᵀ", "transpose"], ["A⁻¹", "⁻¹", "inverse"], ["det", "det("], ["rref", "rref("], ["→[A]", "→[A]", "store in [A]"]]],
  ["Compare", [["<", "<"], [">", ">"], ["≤", "≤"], ["≥", "≥"], ["=", "=="], ["≠", "≠"]]],
];

export default {
  id: "scientific",
  label: "Scientific",
  shortLabel: "Sci",   // shown on narrow phones so all four tabs fit
  icon: "∑",
  functions,
  testModeFlags: ["storeVariables", "userFunctions"],

  render(container, core) {
    this.core = core;
    const st = (core.state.tabs.scientific ||= { draft: "" });
    let second = false;
    let histIndex = null;

    const historyEl = h("div", { class: "sci-history", role: "log", "aria-label": "Past calculations" });
    const input = h("input", {
      class: "sci-input", type: "text", "aria-label": "Expression", autocomplete: "off", autocapitalize: "off", spellcheck: "false",
      value: st.draft || "", placeholder: "Type or tap keys",
    });
    // On touch screens use our keypad instead of the phone keyboard.
    const coarse = window.matchMedia("(pointer: coarse)").matches;
    if (coarse) input.setAttribute("inputmode", "none");
    const kbToggle = h("button", { class: "icon-btn small kb-toggle", title: "Phone keyboard on/off", "aria-label": "Phone keyboard on/off", hidden: !coarse,
      onclick: () => { const on = input.getAttribute("inputmode") === "none"; input.setAttribute("inputmode", on ? "text" : "none"); input.blur(); input.focus(); } }, "⌨");
    const preview = h("div", { class: "sci-preview", "aria-live": "polite" });
    const status = h("div", { class: "sci-status" });

    const renderStatus = () => {
      const s = core.state.settings;
      clear(status).append(
        h("button", { class: "chip", title: "Angle mode", onclick: () => { s.angle = s.angle === "DEG" ? "RAD" : "DEG"; core.emit("settings"); } }, s.angle),
        h("button", { class: "chip", title: "Answers as fractions or decimals", onclick: () => { s.exact = !s.exact; core.emit("settings"); } }, s.exact ? "a/b" : "0.5"),
        h("button", { class: "chip", title: "Number format", onclick: () => { s.format = s.format === "float" ? "fix" : s.format === "fix" ? "sci" : "float"; core.emit("settings"); } },
          s.format === "float" ? "Float" : s.format === "fix" ? `Fix ${s.digits}` : `Sci ${s.digits}`),
        ...(second ? [h("span", { class: "chip on" }, "2nd")] : []),
      );
    };

    const renderHistory = () => {
      clear(historyEl);
      const items = core.history.items;
      if (!items.length) historyEl.append(h("div", { class: "muted empty" }, "Your calculations appear here. Tap one to use it again."));
      items.forEach((it) => {
        historyEl.append(h("div", { class: "hist-item" },
          h("button", { class: "hist-in", title: "Use this expression", onclick: () => insert(it.input, true) },
            it.html ? h("span", { class: "pretty", html: it.html }) : it.input),
          h("button", { class: `hist-out ${it.error ? "err" : ""}`, title: "Use this answer", onclick: () => !it.error && insert(it.output.split("  →")[0].split("  =")[0].replace(/−/g, "-").replace(/ᴇ/g, "ᴇ")) },
            it.outHtml ? h("span", { class: "mat-scroll", html: it.outHtml }) : it.output)));
      });
      historyEl.scrollTop = historyEl.scrollHeight;
    };

    const updatePreview = () => {
      st.draft = input.value;
      core.scheduleSave();
      const t = input.value.trim().replace(/\s*▸\s*(Frac|Dec)\s*$/i, "").replace(/(→|->)\s*\w*\s*$/, "");
      clear(preview);
      if (!t) return;
      try {
        const node = core.engine.parse(t);
        preview.append(h("span", { class: "pretty", html: toHtml(node) }));
        // Live answer when it is cheap and safe (no assignment).
        if (!/=|rand|seq/.test(t)) {
          const v = core.engine.evaluate(t);
          if (typeof v === "number" || Array.isArray(v)) preview.append(h("span", { class: "live" }, " = " + core.engine.format(v)));
        }
      } catch { /* incomplete input: no preview */ }
    };

    const insert = (text, replace = false) => {
      if (replace) input.value = "";
      const start = input.selectionStart ?? input.value.length, end = input.selectionEnd ?? input.value.length;
      // Like a TI-84: an operator on an empty line starts from Ans.
      let t = text;
      if (!input.value && /^(\+|−|×|÷|\^|²|³|⁻¹|!|→|%| mod )/.test(t)) t = "Ans" + t;
      input.setRangeText(t, start, end, "end");
      if (!coarse) input.focus();
      updatePreview();
    };

    const enter = () => {
      const text = input.value;
      if (!text.trim()) {
        // Empty ⏎ repeats the last entry, like a TI-84.
        const last = core.history.items.at(-1);
        if (last && !last.error) input.value = last.input; else return;
      }
      try {
        core.engine.run(input.value);
        input.value = "";
        histIndex = null;
      } catch (e) {
        core.history.add({ input: input.value, html: null, output: e.message, error: true, time: Date.now() });
      }
      updatePreview();
    };

    const action = (code) => {
      const pos = input.selectionStart ?? input.value.length;
      switch (code) {
        case "@clear": input.value = ""; break;
        case "@back": {
          const s = input.selectionStart, e = input.selectionEnd;
          if (s !== e) input.setRangeText("", s, e, "end");
          else if (s > 0) {
            // Delete a whole function name like "sin(" at once.
            const before = input.value.slice(0, s);
            const m = before.match(/(?:[a-zA-Z]+⁻¹?\(|▸(Frac|Dec)|Ans)$/);
            const n = m ? m[0].length : 1;
            input.setRangeText("", s - n, s, "end");
          }
          break;
        }
        case "@left": input.setSelectionRange(Math.max(pos - 1, 0), Math.max(pos - 1, 0)); break;
        case "@right": input.setSelectionRange(pos + 1, pos + 1); break;
        case "@enter": enter(); return;
        case "@rcl": openRecall(); return;
        case "@more": moreMenu.hidden = !moreMenu.hidden; return;
      }
      if (!coarse) input.focus();
      updatePreview();
    };

    const keyBtn = ([label, ins, label2, ins2, cls]) => {
      const b = h("button", { class: `key ${cls || ""}`, type: "button" });
      const paint = () => {
        const use2 = second && label2;
        b.textContent = use2 ? label2 : label;
        b.classList.toggle("shifted", !!use2);
        if (label2) b.title = `${label}   (2nd: ${label2})`;
      };
      b.addEventListener("click", () => {
        const val = second && ins2 ? ins2 : ins;
        if (second) { second = false; repaint(); }
        if (val.startsWith("@")) action(val); else insert(val);
      });
      b._paint = paint; paint();
      return b;
    };

    const secondBtn = h("button", { class: "key key-2nd", type: "button", "aria-pressed": "false", onclick: () => { second = !second; repaint(); } }, "2nd");
    const moreBtn = h("button", { class: "key key-more", type: "button", onclick: () => action("@more") }, "More ▾");
    const fnGrid = h("div", { class: "keys fn-keys" }, secondBtn, moreBtn,
      h("button", { class: "key", type: "button", onclick: () => insert("%") }, "%"),
      h("button", { class: "key", type: "button", title: "Help and all functions", onclick: () => core.openHelp?.() }, "Catalog"),
      h("button", { class: "key", type: "button", title: "Store to a variable", onclick: () => openVars() }, "A–Z"),
      FN_KEYS.flat().map(keyBtn));
    const numGrid = h("div", { class: "keys num-keys" }, NUM_KEYS.flat().map(keyBtn));
    const allKeys = () => [...fnGrid.querySelectorAll(".key"), ...numGrid.querySelectorAll(".key")];
    const repaint = () => { allKeys().forEach((k) => k._paint?.()); secondBtn.setAttribute("aria-pressed", String(second)); renderStatus(); };

    const moreMenu = h("div", { class: "more-menu", hidden: true },
      h("div", { class: "more-head" }, h("strong", {}, "More functions"), h("button", { class: "icon-btn small", "aria-label": "Close", onclick: () => (moreMenu.hidden = true) }, "✕")),
      MORE.map(([title, keys]) => h("div", { class: "more-group" }, h("div", { class: "more-title" }, title),
        h("div", { class: "more-keys" }, keys.map(([l, ins, tip]) => h("button", { class: "key small", type: "button", title: tip || "", onclick: () => { insert(ins); moreMenu.hidden = true; } }, l))))));

    // Variables picker (A–Z): store or insert.
    const varsMenu = h("div", { class: "more-menu", hidden: true });
    const openVars = () => {
      clear(varsMenu);
      varsMenu.append(h("div", { class: "more-head" }, h("strong", {}, "Variables A–Z"), h("button", { class: "icon-btn small", "aria-label": "Close", onclick: () => (varsMenu.hidden = true) }, "✕")),
        h("p", { class: "small muted" }, "Tap a letter to insert it. To store, type a value then STO→ and a letter, for example 5→A."),
        h("div", { class: "more-keys vars" }, "ABCDEFGHIJKLMNOPQRSTUVWXYZ".split("").map((L) => {
          const v = core.state.vars[L];
          return h("button", { class: "key small", type: "button", onclick: () => { insert(L); varsMenu.hidden = true; } }, h("b", {}, L), v !== undefined ? h("span", { class: "var-val" }, core.engine.format(v)) : null);
        })),
        Object.keys(core.state.userFns).length ? h("div", { class: "more-group" }, h("div", { class: "more-title" }, "Your functions"),
          h("div", { class: "more-keys" }, Object.entries(core.state.userFns).map(([n, t]) => h("button", { class: "key small", type: "button", title: t, onclick: () => { insert(n + "("); varsMenu.hidden = true; } }, n + "( )")))) : null,
        h("div", { class: "more-group" }, h("div", { class: "more-title" }, "Lists"),
          h("div", { class: "more-keys" }, core.lists.names().map((n) => h("button", { class: "key small", type: "button", onclick: () => { insert(n); varsMenu.hidden = true; } }, n)))));
      varsMenu.hidden = false;
    };
    const openRecall = () => openVars();

    input.addEventListener("input", updatePreview);
    input.addEventListener("keydown", (e) => {
      if (e.key === "Enter") { e.preventDefault(); enter(); }
      else if (e.key === "ArrowUp" || e.key === "ArrowDown") {
        const items = core.history.items.filter((x) => !x.error);
        if (!items.length) return;
        e.preventDefault();
        histIndex = histIndex === null ? items.length : histIndex;
        histIndex = Math.max(0, Math.min(items.length, histIndex + (e.key === "ArrowUp" ? -1 : 1)));
        input.value = histIndex === items.length ? "" : items[histIndex].input;
        updatePreview();
      } else if (e.key === "Escape") { input.value = ""; updatePreview(); }
    });

    core.on("history", renderHistory);
    core.on("settings", () => { renderStatus(); renderHistory(); updatePreview(); });

    container.append(h("div", { class: "sci" },
      h("div", { class: "sci-display" }, historyEl,
        h("div", { class: "sci-entry" }, h("div", { class: "sci-line" }, input, kbToggle), h("div", { class: "sci-sub" }, preview, status))),
      h("div", { class: "sci-pad" }, fnGrid, numGrid, moreMenu, varsMenu)));
    renderHistory(); renderStatus(); updatePreview();
    this.input = input;
  },

  onShow() { if (!window.matchMedia("(pointer: coarse)").matches) this.input?.focus(); },
  saveState() { return this.core?.state.tabs.scientific; },
  loadState() {},
};
