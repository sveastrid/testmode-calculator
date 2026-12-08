// Loads vendor/math.js and the shared core in Node, without a browser,
// so the expression engine can be tested the same way as the math library.
import { readFileSync } from "node:fs";

export async function makeCore() {
  if (!globalThis.window) {
    const code = readFileSync(new URL("../vendor/math.js", import.meta.url), "utf8");
    const mod = { exports: {} };
    new Function("module", "exports", code)(mod, mod.exports);
    globalThis.window = { math: mod.exports, addEventListener() {} };
  }
  const { createCore } = await import("../js/core/core.js");
  const core = createCore();
  core.save = () => {};
  core.scheduleSave = () => {};
  const { statFunctions } = await import("../js/tabs/statistics/functions.js");
  const { matrixFunctions } = await import("../js/tabs/linear-algebra/functions.js");
  core.engine.register(statFunctions(core), "statistics");
  core.engine.register(matrixFunctions(core), "linear-algebra");
  return core;
}
