// Vectors: dot and cross products, length, unit vector, angle, projection,
// and a linear independence check.
import { h, record, vectorsGrid, show } from "../ui.js";
import { Form, resultTable } from "../../../ui/form.js";
import * as L from "../../../math/linalg.js";

const sub = (k) => String(k).replace(/\d/g, (d) => "₀₁₂₃₄₅₆₇₈₉"[d]);

export default {
  id: "vectors",
  label: "Vectors",
  title: "Vectors",
  render(box, core, state) {
    const readVec = (text, label) => {
      if (!String(text).trim()) throw new Error(`${label}: please enter a vector, such as {1, 2, 3}`);
      return L.toVector(core.engine.evaluate(text), label);
    };
    const deg = () => core.state.settings.angle === "DEG";

    const f = new Form(core, { title: "Two vectors", note: "Type a list such as {1, 2, 3}, or a one-column matrix such as [B].", state: (state.two ||= {}), onSubmit: (v) => {
      const u = readVec(v.u, "u"), w = readVec(v.v, "v");
      if (u.length !== w.length) throw new Error(`u has ${u.length} entries but v has ${w.length}: they must be the same length`);
      const typedU = v.u.trim(), typedV = v.v.trim();
      record(core, `dot(${typedU}, ${typedV})`);
      const col = (x) => vectorsGrid(core, [x]);
      const rows = [
        ["u · v (dot product)", show(core, L.dot(u, w)), "key-row"],
        u.length === 3 ? ["u × v (cross product)", col(L.cross(u, w)), "key-row"] : null,
        ["‖u‖ (length of u)", show(core, L.norm(u))],
        ["‖v‖ (length of v)", show(core, L.norm(w))],
      ];
      try { rows.push(["Unit vector u/‖u‖", col(L.unitVector(u))]); } catch { /* zero vector */ }
      try {
        const a = L.angle(u, w);
        rows.push([`Angle between u and v (${deg() ? "degrees" : "radians"})`, show(core, deg() ? (a * 180) / Math.PI : a), "key-row"]);
        if (Math.abs(L.dot(u, w)) < 1e-10) rows.push(["Orthogonal?", "yes: u · v = 0"]);
      } catch (e) { rows.push(["Angle", e.message]); }
      try { rows.push(["proj of u onto v", col(L.proj(u, w)), "sep"]); } catch (e) { rows.push(["proj of u onto v", e.message, "sep"]); }
      return h("div", {}, resultTable(core, rows),
        h("p", { class: "small muted" }, `Typed versions: dot(u, v), cross(u, v), norm(u), unitV(u), angleV(u, v), proj(u, v). The angle follows the ${deg() ? "DEG" : "RAD"} setting.`));
    } });
    f.text("u", "u", "{1, 2, 3}").text("v", "v", "{4, 5, 6}");

    const ind = new Form(core, { title: "Linear independence", note: "One vector per line, for example {1, 2, 3} or [B].", state: (state.ind ||= {}), onSubmit: (v) => {
      const lines = v.list.split(/\n+/).map((t) => t.trim()).filter(Boolean);
      if (lines.length < 1) throw new Error("Enter at least one vector");
      const vecs = lines.map((t, i) => readVec(t, `Vector ${i + 1}`));
      const r = L.independence(vecs);
      const names = vecs.map((_, i) => `v${sub(i + 1)}`);
      let text;
      if (r.independent) text = `Independent: the only way to get c₁v₁ + … = 0 is with every c = 0 (rank ${r.rank}).`;
      else {
        const terms = r.dependency.map((c, i) => [c, names[i]]).filter(([c]) => Math.abs(c) > 1e-12)
          .map(([c, nm], k) => { const a = Math.abs(c), s = c < 0 ? "−" : "+"; const body = `${Math.abs(a - 1) < 1e-12 ? "" : show(core, a)}${nm}`; return k === 0 ? (c < 0 ? `−${body}` : body) : ` ${s} ${body}`; }).join("");
        text = `Dependent (rank ${r.rank} with ${vecs.length} vectors). One dependency: ${terms} = 0`;
      }
      if (vecs.length > vecs[0].length && !r.independent) text += `. (More vectors than entries in each vector always means dependent.)`;
      return h("div", {}, h("div", { class: `decision ${r.independent ? "good" : "bad"}` }, r.independent ? "Linearly independent" : "Linearly dependent"),
        h("p", {}, text), resultTable(core, [["Vectors", vectorsGrid(core, vecs)]]));
    } });
    const listId = "vecs-" + Math.random().toString(36).slice(2);
    const area = h("textarea", { id: listId, class: "paste eqs", rows: 4, spellcheck: "false", oninput: () => ind.remember("list", area.value) });
    area.value = state.ind?.list ?? "{1, 2, 3}\n{2, 4, 6}\n{0, 1, 0}";
    ind.add({ key: "list", type: "text", input: area, label: "Vectors", row: h("div", { class: "field wide" }, h("label", { for: listId }, "Vectors, one per line"), area) });

    box.append(f.el, ind.el);
  },
};
