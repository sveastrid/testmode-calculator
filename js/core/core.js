// The shared core that sits underneath every tab: state, lists, variables,
// history, settings, the graph service and the test-mode policy.
// Tabs talk to each other only through this object.
import { Engine } from "./engine.js";
import { Policy } from "./testmode.js";
import { loadState, saveState } from "./storage.js";
import { Random } from "../math/random.js";

export const DEFAULT_SETTINGS = {
  angle: "RAD",        // "RAD" | "DEG"
  format: "float",     // "float" | "fix" | "sci"
  digits: 4,           // decimals for fix, significant digits for sci
  exact: false,        // show fractions when the answer is a simple fraction
  quartile: "ti",      // see math/describe.js QUARTILE_METHODS
  theme: "auto",       // "auto" | "light" | "dark"
};

const STANDARD_LISTS = ["L1", "L2", "L3", "L4", "L5", "L6"];
const LIST_NAME_RE = /^[A-Z][A-Z0-9_]{1,7}$/;

class Lists {
  constructor(core) { this.core = core; }
  get data() { return this.core.state.lists; }
  isStandard(name) { return STANDARD_LISTS.includes(name); }
  isListName(name) { return name in this.data; }
  has(name) { return name in this.data; }
  names() { return Object.keys(this.data); }
  get(name) {
    if (!(name in this.data)) throw new Error(`There is no list called ${name}`);
    return this.data[name].slice();
  }
  set(name, values) {
    if (!(name in this.data)) this.validateNew(name);
    this.data[name] = values.map((v) => (typeof v === "number" ? v : Number(v)));
    this.core.emit("lists", name);
  }
  validateNew(name) {
    if (!LIST_NAME_RE.test(name)) throw new Error("List names use 2–8 capital letters or digits and start with a letter, for example HEIGHT");
    if (this.core.engine?.math[name] !== undefined) throw new Error(`${name} is already a function name`);
  }
  create(name) { this.validateNew(name); if (this.has(name)) throw new Error(`${name} already exists`); this.data[name] = []; this.core.emit("lists", name); }
  rename(oldName, newName) {
    if (this.isStandard(oldName)) throw new Error("L1–L6 can't be renamed");
    this.validateNew(newName);
    if (this.has(newName)) throw new Error(`${newName} already exists`);
    const entries = Object.entries(this.data).map(([k, v]) => (k === oldName ? [newName, v] : [k, v]));
    this.core.state.lists = Object.fromEntries(entries);
    this.core.emit("lists", newName);
  }
  remove(name) {
    if (this.isStandard(name)) { this.data[name] = []; } else { delete this.data[name]; }
    this.core.emit("lists", name);
  }
  /** Get a list for a procedure; throws a clear message if it is empty. */
  numbers(name) {
    const v = this.get(name).filter((x) => x !== null && !Number.isNaN(x));
    if (!v.length) throw new Error(`${name} is empty. Enter data on the Data page first.`);
    return v;
  }
}

const MATRIX_NAMES = "ABCDEFGHIJ".split("");
const MAX_MATRIX = 10;

/** Named matrices [A]–[J], kept apart from the scalar variables A–Z. Same shape as Lists. */
class Matrices {
  constructor(core) { this.core = core; }
  get data() { return this.core.state.matrices; }
  names() { return MATRIX_NAMES.slice(); }
  isName(name) { return MATRIX_NAMES.includes(name); }
  has(name) { return Array.isArray(this.data[name]) && this.data[name].length > 0; }
  /** Size as [rows, cols], or null when empty. */
  dims(name) { return this.has(name) ? [this.data[name].length, this.data[name][0].length] : null; }
  get(name) {
    if (!this.isName(name)) throw new Error(`Matrices are named [A] to [J]`);
    if (!this.has(name)) throw new Error(`[${name}] is empty. Enter it on the Matrices page first.`);
    return this.data[name].map((r) => r.slice());
  }
  set(name, M) {
    if (!this.isName(name)) throw new Error(`Matrices are named [A] to [J]`);
    if (!Array.isArray(M) || !M.length) throw new Error("Only a matrix can be stored in [" + name + "], such as [[1, 2], [3, 4]]");
    if (!Array.isArray(M[0])) M = [M]; // a list becomes a one-row matrix, like a TI-84
    const cols = M[0].length;
    if (!cols || M.some((r) => !Array.isArray(r) || r.length !== cols)) throw new Error("Every row of a matrix needs the same number of entries");
    if (M.length > MAX_MATRIX || cols > MAX_MATRIX) throw new Error(`Matrices can be at most ${MAX_MATRIX}×${MAX_MATRIX}`);
    const out = M.map((r) => r.map((x) => {
      if (typeof x !== "number" || !Number.isFinite(x)) throw new Error("Matrix entries must be real numbers");
      return x;
    }));
    this.data[name] = out;
    this.core.emit("matrices", name);
  }
  remove(name) { delete this.data[name]; this.core.emit("matrices", name); }
  copy(from, to) { this.set(to, this.get(from)); }
  rename(from, to) {
    if (from === to) return;
    if (this.has(to)) throw new Error(`[${to}] is not empty. Clear it first.`);
    this.set(to, this.get(from));
    this.remove(from);
  }
}

class History {
  constructor(core) { this.core = core; }
  get items() { return this.core.state.history; }
  add(entry) {
    this.items.push(entry);
    if (this.items.length > 200) this.items.splice(0, this.items.length - 200);
    this.core.emit("history");
  }
  clear() { this.core.state.history = []; this.core.emit("history"); }
}

const COLORS = ["#2563eb", "#dc2626", "#16a34a", "#9333ea", "#ea580c", "#0891b2", "#be185d", "#65a30d", "#4b5563", "#ca8a04"];

/** Graph service: the shared scene drawn by the Graph tab (functions, sliders, layers). */
class GraphService {
  constructor(core) { this.core = core; }
  get scene() { return this.core.state.graph; }
  static defaultScene() {
    return {
      functions: Array.from({ length: 10 }, (_, i) => ({ expr: "", color: COLORS[i], enabled: true, style: "solid" })),
      sliders: {},
      layers: [],
      window: { xmin: -10, xmax: 10, ymin: -10, ymax: 10, xscl: 1, yscl: 1 },
    };
  }
  setFunction(index, expr, opts = {}) {
    Object.assign(this.scene.functions[index], { expr, enabled: true }, opts);
    this.core.emit("graph");
  }
  /** Put a function in the first empty slot (or slot `preferred` if given). Returns its label. */
  addFunction(expr, preferred = null) {
    const fns = this.scene.functions;
    const i = preferred ?? Math.max(0, fns.findIndex((f) => !f.expr.trim()));
    this.setFunction(i, expr);
    return `Y${i + 1}`;
  }
  /** Add or replace a layer (stat plot, shaded distribution, …) by id. */
  addLayer(layer) {
    const L = this.scene.layers;
    const i = L.findIndex((l) => l.id === layer.id);
    if (i >= 0) L[i] = { ...layer, enabled: true }; else L.push({ ...layer, enabled: true });
    this.core.emit("graph");
  }
  removeLayer(id) { this.scene.layers = this.scene.layers.filter((l) => l.id !== id); this.core.emit("graph"); }
  setWindow(w) { Object.assign(this.scene.window, w); this.core.emit("graph"); }
  sliderValue(name) { return this.scene.sliders[name]?.value; }
  setSlider(name, s) { this.scene.sliders[name] = { ...(this.scene.sliders[name] || { value: 1, min: -10, max: 10, step: 0.1 }), ...s }; this.core.emit("graph-sliders"); }
}

export function createCore() {
  const listeners = new Map();
  const core = {
    state: null,
    on(evt, fn) { if (!listeners.has(evt)) listeners.set(evt, new Set()); listeners.get(evt).add(fn); return () => listeners.get(evt).delete(fn); },
    emit(evt, data) {
      listeners.get(evt)?.forEach((fn) => { try { fn(data); } catch (e) { console.error(e); } });
      if (evt !== "save" && evt !== "tab") core.scheduleSave();
    },
    scheduleSave() {
      clearTimeout(core._saveTimer);
      core._saveTimer = setTimeout(() => core.save(), 300);
    },
    save() {
      for (const t of core.tabs || []) {
        if (t.saveState) { try { core.state.tabs[t.id] = t.saveState(); } catch (e) { console.error(e); } }
      }
      saveState(core.state);
    },
    showTab(id) { core.emit("tab", id); },
  };

  const saved = loadState();
  core.state = {
    settings: { ...DEFAULT_SETTINGS, ...(saved?.settings || {}) },
    vars: saved?.vars || {},
    userFns: saved?.userFns || {},
    lists: saved?.lists || Object.fromEntries(STANDARD_LISTS.map((n) => [n, []])),
    history: saved?.history || [],
    ans: saved?.ans ?? 0,
    graph: saved?.graph || GraphService.defaultScene(),
    matrices: saved?.matrices || {},
    tabs: saved?.tabs || {},
    seed: saved?.seed ?? null,
  };
  for (const n of STANDARD_LISTS) if (!(n in core.state.lists)) core.state.lists[n] = [];

  core.policy = new Policy(core);
  core.lists = new Lists(core);
  core.matrices = new Matrices(core);
  core.history = new History(core);
  core.graph = new GraphService(core);
  core.random = new Random(core.state.seed ?? Date.now());
  core.engine = new Engine(core);
  window.addEventListener("pagehide", () => core.save());
  return core;
}

export { COLORS, STANDARD_LISTS, MATRIX_NAMES, MAX_MATRIX };
