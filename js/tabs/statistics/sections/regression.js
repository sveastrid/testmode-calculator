// Regression: linear and other models, residuals, prediction, and sending ŷ to the Graph tab.
import { h, toast } from "../../../ui/dom.js";
import { Form, resultTable, fmt, miniGraph, fitWindow } from "../../../ui/form.js";
import { regression } from "../../../math/regression.js";

const MODELS = [["linear", "Linear ŷ = a + bx"], ["quadratic", "Quadratic"], ["cubic", "Cubic"], ["exponential", "Exponential ŷ = a·bˣ"], ["power", "Power ŷ = a·xᵇ"], ["logarithmic", "Logarithmic ŷ = a + b·ln x"]];

export default {
  id: "regression",
  label: "Regression",
  flag: "regression",
  render(box, core, state) {
    const f = new Form(core, { title: "Regression", state, onSubmit: (v) => {
      const xs = core.lists.numbers(v.x), ys = core.lists.numbers(v.y);
      if (xs.length !== ys.length) throw new Error(`${v.x} has ${xs.length} values but ${v.y} has ${ys.length}`);
      const r = regression(xs, ys, v.model);
      if (v.resid) { if (!core.lists.has("RESID")) core.lists.create("RESID"); core.lists.set("RESID", r.residuals); }
      const rows = [["Equation", r.equation, "key-row"]];
      if (r.model === "linear") rows.push(["a (intercept)", r.a], ["b (slope)", r.b], ["r (correlation)", r.r], ["r²", r.r2, "key-row"], ["s (residual standard error)", r.s]);
      else if (r.coef) { r.coef.forEach((c, k) => rows.push([`coefficient of x${["⁰", "¹", "²", "³"][k]}`, c])); rows.push(["R²", r.r2, "key-row"]); }
      else rows.push(["a", r.a], ["b", r.b], ["r (of the straightened data)", r.r], ["r²", r.r2, "key-row"]);
      if (v.predict !== undefined) rows.push([`Predicted ŷ at x = ${fmt(core, v.predict)}`, r.predict(v.predict), "key-row sep"]);
      const send = () => {
        const label = core.graph.addFunction(r.expression, Number(v.slot));
        core.graph.addLayer({ id: "reg-scatter", type: "points", xs, ys, color: "#111827", label: `Scatterplot ${v.x}, ${v.y}` });
        core.graph.setWindow(fitWindow(xs, ys));
        toast(`Stored ŷ as ${label} with the scatterplot`);
        core.showTab("graph");
      };
      const wx = fitWindow(xs, ys);
      const resWin = fitWindow(xs, r.residuals.concat([0]));
      return h("div", {},
        resultTable(core, rows, { caption: `${MODELS.find((m) => m[0] === v.model)[1]} on ${v.x}, ${v.y} (n = ${r.n})` }),
        r.model !== "linear" && r.model !== "quadratic" && r.model !== "cubic" ? h("p", { class: "small muted" }, "Fitted by straightening the data with logarithms, the same way the TI-84 does.") : null,
        v.resid ? h("p", { class: "small muted" }, "Residuals were saved in the list RESID.") : null,
        h("div", { class: "result-actions" }, h("button", { type: "button", class: "btn", onclick: send }, `Store ŷ to Graph as Y${Number(v.slot) + 1}`)),
        h("h4", {}, "Scatterplot with fitted curve"),
        miniGraph(core, [{ id: "reg-pts", type: "points", xs, ys, color: "#2563eb" }, { id: "reg-line", type: "line", expression: r.expression, color: "#dc2626" }], wx, { onSend: send, sendLabel: "Open in Graph tab" }),
        h("h4", {}, "Residual plot"),
        miniGraph(core, [{ id: "res-pts", type: "points", xs, ys: r.residuals, color: "#9333ea" }, { id: "res-zero", type: "hline", y: 0, color: "#6b7280" }], resWin, { onSend: () => {
          core.graph.addLayer({ id: "resid-plot", type: "points", xs, ys: r.residuals, color: "#9333ea", label: "Residual plot" });
          core.graph.addLayer({ id: "resid-zero", type: "hline", y: 0, color: "#6b7280", label: "Residual = 0 line" });
        } }));
    } });
    f.list("x", "x list (explanatory)", { def: "L1" }).list("y", "y list (response)", { def: "L2" })
      .select("model", "Model", MODELS, "linear")
      .number("predict", "Predict ŷ at x (optional)", "", { placeholder: "leave blank to skip" })
      .select("slot", "Store ŷ in", Array.from({ length: 10 }, (_, i) => [String(i), `Y${i + 1}`]), "0")
      .checkbox("resid", "Save residuals to list RESID", true);
    // The prediction field is optional.
    const pf = f.fields.find((x) => x.key === "predict");
    const origRead = f.read.bind(f);
    f.read = (field) => (field === pf && !String(field.input.value).trim() ? undefined : origRead(field));
    box.append(f.el, h("p", { class: "small muted" }, "Tip: enter x values in L1 and y values in L2 on the Data page."));
  },
};
