// The shared expression engine. Every tab registers its functions here, so a
// function such as normalcdf(…) also works when typed on the Scientific tab.
// Built on math.js (vendor/math.js), loaded as a global by index.html.
import { toHtml } from "./pretty.js";
import { formatValue, fractionText } from "./format.js";

const TRIG = ["sin", "cos", "tan", "sec", "csc", "cot"];
const INV_TRIG = ["asin", "acos", "atan"];
const NAME_RE = /^[A-Za-z][A-Za-z0-9_]*$/;

export class CalcError extends Error {}

/** Turn calculator-style typing into math.js syntax. */
export function preprocess(text) {
  let s = text;
  s = s.replace(/χ²/g, "chi2").replace(/χ2/g, "chi2");
  s = s.replace(/(sin|cos|tan)h⁻¹/g, "a$1h").replace(/(sin|cos|tan)⁻¹/g, "a$1");
  s = s.replace(/×/g, "*").replace(/÷/g, "/").replace(/[−–]/g, "-").replace(/·/g, "*");
  s = s.replace(/π/g, "pi").replace(/∞/g, "Infinity");
  s = s.replace(/≤/g, "<=").replace(/≥/g, ">=").replace(/≠/g, "!=");
  // Mixed numbers: "2 1/3" means 2 + 1/3.
  s = s.replace(/(^|[^\w.)\]])(\d+)\s+(\d+)\s*\/\s*(\d+)/g, "$1($2+$3/$4)");
  // Scientific-notation entry (EE key shows ᴇ).
  s = s.replace(/(\d*\.?\d+)ᴇ\s*(-?\d+)/g, "$1e$2").replace(/ᴇ/g, "*10^");
  s = s.replace(/√\s*(\d+(?:\.\d+)?|[A-Za-z]\w*)/g, "sqrt($1)").replace(/√/g, "sqrt");
  s = s.replace(/∛\s*(\d+(?:\.\d+)?|[A-Za-z]\w*)/g, "cbrt($1)").replace(/∛/g, "cbrt");
  s = s.replace(/⁻¹/g, "^(-1)").replace(/²/g, "^2").replace(/³/g, "^3");
  s = s.replace(/\{/g, "[").replace(/\}/g, "]");
  // Lists work element by element, like a TI-84: {1,2,3}^2 = {1,4,9}.
  s = s.replace(/(?<!\.)\^/g, ".^").replace(/(?<!\.)\*/g, ".*").replace(/(?<![.\/])\/(?!\/)/g, "./");
  return s;
}

function friendly(err) {
  const m = String(err?.message || err);
  let r;
  if ((r = m.match(/Undefined symbol (\S+)/))) return `"${r[1]}" is not defined. Store a value first (for example 5→${r[1]}) or check the spelling.`;
  if ((r = m.match(/Undefined function (\S+)/))) return `There is no function called "${r[1]}". Check the spelling, or open Help (?) to see all functions.`;
  if (/Unexpected end of expression/.test(m)) return "The expression is incomplete. Is a number or a closing parenthesis missing?";
  if (/Parenthesis \) expected/.test(m)) return "A closing parenthesis ) is missing.";
  if (/Unexpected operator/.test(m)) return "Two operators are next to each other, or one is missing a number.";
  if ((r = m.match(/Too few arguments in function (\S+)/))) return `${r[1]} needs more inputs. Open Help (?) to see what it expects.`;
  if ((r = m.match(/Too many arguments in function (\S+)/))) return `${r[1]} was given too many inputs.`;
  if (/Unexpected type of argument/.test(m)) return "One of the inputs has the wrong type (for example a list where a number is needed).";
  if (/Value expected/.test(m)) return "A number is missing.";
  return m.replace(/\(char \d+\)/, "").trim();
}

/** Layered scope: angle-mode overrides → user variables → lists → Ans. */
class CalcScope {
  constructor(engine) { this.engine = engine; this.local = null; }
  get core() { return this.engine.core; }
  get(name) {
    if (this.local && this.local.has(name)) return this.local.get(name);
    const o = this.engine.overrides[name];
    if (o) return o;
    if (name === "Ans") return this.core.state.ans;
    if (this.engine.userFns.has(name)) return this.engine.userFns.get(name).fn;
    if (name in this.core.state.vars) return this.core.state.vars[name];
    if (this.core.lists.has(name)) return this.core.lists.get(name);
    if (this.core.graph?.sliderValue(name) !== undefined) return this.core.graph.sliderValue(name);
    return undefined;
  }
  has(name) { return this.get(name) !== undefined; }
  set(name, value) {
    if (this.local && this.local.has(name)) { this.local.set(name, value); return this; }
    this.engine.store(name, value);
    return this;
  }
  delete(name) { delete this.core.state.vars[name]; }
  clear() {}
  keys() {
    return new Set([...Object.keys(this.core.state.vars), ...this.core.lists.names(), ...this.engine.userFns.keys(), "Ans"]).values();
  }
  forEach(cb) { for (const k of this.keys()) cb(this.get(k), k, this); }
  [Symbol.iterator]() { return [...this.keys()].map((k) => [k, this.get(k)])[Symbol.iterator](); }
  entries() { return this[Symbol.iterator](); }
}

/** Scope used when graphing: x (and other local variables) first, then the main scope. */
class LocalScope {
  constructor(parent, locals) { this.parent = parent; this.locals = locals; }
  get(name) { return this.locals.has(name) ? this.locals.get(name) : this.parent.get(name); }
  has(name) { return this.locals.has(name) || this.parent.has(name); }
  set(name, v) { this.locals.set(name, v); return this; }
  delete(name) { this.locals.delete(name); }
  clear() {}
  keys() { return new Set([...this.locals.keys(), ...this.parent.keys()]).values(); }
  forEach(cb) { for (const k of this.keys()) cb(this.get(k), k, this); }
  [Symbol.iterator]() { return [...this.keys()].map((k) => [k, this.get(k)])[Symbol.iterator](); }
  entries() { return this[Symbol.iterator](); }
}

export class Engine {
  constructor(core) {
    this.core = core;
    const m = window.math.create(window.math.all);
    m.config({ matrix: "Array", number: "number", precision: 64 });
    this.math = m;
    this.catalog = new Map(); // name → { name, args, help, example, category, tab, flag }
    this.userFns = new Map(); // name → { fn, text }
    this.scope = new CalcScope(this);
    this.overrides = {};
    this.buildOverrides();
    core.on("settings", () => this.buildOverrides());
  }

  /** Angle-mode-aware trig and calculator-style log/ln. */
  buildOverrides() {
    const m = this.math;
    const deg = this.core.state.settings.angle === "DEG";
    const o = {};
    const toRad = (x) => (deg ? (x * Math.PI) / 180 : x);
    const fromRad = (x) => (deg ? (x * 180) / Math.PI : x);
    const snap = (v) => (Math.abs(v) < 1e-14 ? 0 : v);
    for (const f of TRIG) {
      o[f] = (x) => {
        if (typeof x !== "number") return m[f](x);
        if (deg && (f === "tan" || f === "sec") && Math.abs(((x % 180) + 180) % 180 - 90) < 1e-12) throw new CalcError(`${f}(${x}°) is undefined`);
        if (deg && (f === "cot" || f === "csc") && Math.abs(x % 180) < 1e-12) throw new CalcError(`${f}(${x}°) is undefined`);
        return snap(m[f](toRad(x)));
      };
    }
    for (const f of INV_TRIG) {
      o[f] = (x) => {
        if (typeof x !== "number") return m[f](x);
        if (f !== "atan" && Math.abs(x) > 1) throw new CalcError(`${f === "asin" ? "sin⁻¹" : "cos⁻¹"} needs a value between −1 and 1`);
        return fromRad(m[f](x));
      };
    }
    o.atan2 = (y, x) => fromRad(Math.atan2(y, x));
    // On calculators, log is base 10 and ln is natural log.
    o.log = (x, b) => {
      if (Array.isArray(x)) return x.map((v) => o.log(v, b));
      return b === undefined ? m.log10(x) : m.log(x, b);
    };
    o.ln = (x) => (Array.isArray(x) ? x.map((v) => m.log(v)) : m.log(x));
    // One-input functions apply to each item of a list.
    for (const f of ["sqrt", "cbrt", "exp", "abs", "floor", "ceil", "fix", "sinh", "cosh", "tanh", "asinh", "acosh", "atanh", "factorial", ...TRIG, ...INV_TRIG]) {
      const base = o[f] || ((x) => m[f](x));
      o[f] = (x, ...rest) => (Array.isArray(x) ? x.map((v) => base(v, ...rest)) : base(x, ...rest));
    }
    o.round = (x, n = 0) => (Array.isArray(x) ? x.map((v) => m.round(v, n)) : m.round(x, n));
    for (const k of Object.keys(o)) o[k].syntax = k;
    this.overrides = o;
  }

  /**
   * Register functions from a tab. Each item:
   * { name, args: [...], help, example, category, fn, rawArgs?, flag? }
   */
  register(items, tabId) {
    const imports = {};
    for (const item of items) {
      this.catalog.set(item.name, { ...item, tab: tabId });
      if (!item.fn) continue; // documentation only (built into math.js)
      const policy = this.core.policy;
      const flag = item.flag || null;
      let fn = item.fn;
      if (item.rawArgs) {
        fn = (args, math, scope) => {
          if (!policy.allows(tabId, flag)) throw new CalcError(`${item.name} is turned off for this test`);
          return item.fn(args, math, scope, this);
        };
        fn.rawArgs = true;
      } else {
        fn = (...args) => {
          if (!policy.allows(tabId, flag)) throw new CalcError(`${item.name} is turned off for this test`);
          return item.fn(...args);
        };
      }
      imports[item.name] = fn;
    }
    this.math.import(imports, { override: true });
  }

  /** Store a value into a variable or list. */
  store(name, value) {
    if (!NAME_RE.test(name)) throw new CalcError(`"${name}" can't be used as a name`);
    if (typeof value === "function") return; // user functions are handled in evaluate()
    if (this.core.lists.isListName(name) || (Array.isArray(value) && name.length > 1 && name === name.toUpperCase())) {
      if (!Array.isArray(value)) throw new CalcError(`${name} is a list: store a list such as {1, 2, 3}`);
      this.core.lists.set(name, value.flat(Infinity).map(Number));
      return;
    }
    if (this.math[name] !== undefined && typeof this.math[name] === "function") throw new CalcError(`"${name}" is a built-in function name`);
    if (name === "e" || name === "pi" || name === "i") throw new CalcError(`"${name}" is a constant and can't be changed`);
    this.core.state.vars[name] = value;
    this.core.emit("vars");
  }

  /** Parse calculator text into a math.js node (throws CalcError with a friendly message). */
  parse(text) {
    try { return this.math.parse(preprocess(text)); } catch (e) { throw new CalcError(friendly(e)); }
  }

  /** Evaluate a string and return the raw value. */
  evaluate(text, locals) {
    const node = this.parse(text);
    return this.evalNode(node, locals);
  }

  evalNode(node, locals) {
    try {
      const scope = locals ? new LocalScope(this.scope, locals instanceof Map ? locals : new Map(Object.entries(locals))) : this.scope;
      if (node.type === "FunctionAssignmentNode") {
        const fn = node.compile().evaluate(new LocalScope(this.scope, new Map()));
        this.defineUserFunction(node.name, node.toString(), fn);
        return fn;
      }
      return node.compile().evaluate(scope);
    } catch (e) {
      if (e instanceof CalcError) throw e;
      throw new CalcError(friendly(e));
    }
  }

  defineUserFunction(name, text, fn) {
    if (this.math[name] !== undefined || this.overrides[name]) throw new CalcError(`"${name}" is a built-in function name`);
    if (!fn) fn = this.math.parse(text).compile().evaluate(new LocalScope(this.scope, new Map()));
    this.userFns.set(name, { fn, text });
    this.core.state.userFns[name] = text;
    this.core.emit("vars");
  }

  /** Compile an expression in one variable for fast repeated evaluation (graphing). */
  compileFunction(text, varName = "x") {
    const node = this.parse(text);
    const code = node.compile();
    const locals = new Map([[varName, 0]]);
    const scope = new LocalScope(this.scope, locals);
    const f = (x) => {
      locals.set(varName, x);
      const v = code.evaluate(scope);
      return typeof v === "number" ? v : typeof v === "boolean" ? (v ? 1 : 0) : NaN;
    };
    f.node = node;
    return f;
  }

  /** Free single-letter-ish symbols in an expression that are not yet defined (for sliders). */
  freeSymbols(text, exclude = ["x", "y"]) {
    const node = this.parse(text);
    const names = new Set();
    node.traverse((n, path, parent) => {
      if (n.type !== "SymbolNode") return;
      if (parent && parent.type === "FunctionNode" && path === "fn") return;
      if (exclude.includes(n.name)) return;
      if (this.math[n.name] !== undefined || this.overrides[n.name]) return;
      if (n.name in this.core.state.vars || this.core.lists.has(n.name) || this.userFns.has(n.name) || n.name === "Ans") return;
      names.add(n.name);
    });
    return [...names];
  }

  /**
   * Run one line from the Scientific tab: handles → (store), ▸Frac/▸Dec,
   * keeps Ans and history. Returns the history entry.
   */
  run(text) {
    let input = text.trim();
    if (!input) throw new CalcError("Type something to calculate");
    let force = null;
    const fm = input.match(/\s*▸\s*(Frac|Dec)\s*$/i);
    if (fm) { force = fm[1].toLowerCase(); input = input.slice(0, fm.index).trim(); }
    let target = null;
    const sm = input.match(/^(.*?)\s*(?:→|->)\s*([A-Za-z][A-Za-z0-9_]*)\s*$/s);
    if (sm) { input = sm[1].trim(); target = sm[2]; }
    if (!input) input = "Ans";
    const node = this.parse(input);
    const value = this.evalNode(node);
    if (target) this.store(target, value);
    if (typeof value === "number" || Array.isArray(value) || (value && typeof value === "object" && "re" in value)) {
      this.core.state.ans = value;
    }
    const settings = { ...this.core.state.settings };
    if (force === "frac") settings.exact = true;
    if (force === "dec") settings.exact = false;
    let output = formatValue(value, settings, this.math);
    if (typeof value === "function") output = `${node.name}(${node.params.join(", ")}) is defined`;
    if (force === "frac" && typeof value === "number") {
      const mixed = fractionText(value, { mixed: true });
      if (!fractionText(value)) output = formatValue(value, { ...settings, exact: false }) + "  (no simple fraction)";
      else if (mixed && mixed.includes(" ")) output += `  =  ${mixed}`;
    }
    if (target) output = `${output}  →  ${target}`;
    let html;
    try { html = toHtml(node); } catch { html = null; }
    const entry = { input: text.trim(), html, output, time: Date.now() };
    this.core.history.add(entry);
    return { ...entry, value };
  }

  /** Restore user functions saved in state. */
  restoreUserFunctions() {
    for (const [name, text] of Object.entries(this.core.state.userFns || {})) {
      try { this.defineUserFunction(name, text); } catch { delete this.core.state.userFns[name]; }
    }
  }

  format(value) { return formatValue(value, this.core.state.settings, this.math); }
}
