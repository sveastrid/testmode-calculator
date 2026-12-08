// Tiny DOM helpers so the UI code stays short and readable.

/**
 * h("div", { class: "x", onclick: fn }, "text", child, [more children])
 * Attributes starting with "on" become event listeners. `style` may be an object.
 */
export function h(tag, attrs = {}, ...children) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v === undefined || v === null || v === false) continue;
    if (k.startsWith("on") && typeof v === "function") el.addEventListener(k.slice(2).toLowerCase(), v);
    else if (k === "style" && typeof v === "object") Object.assign(el.style, v);
    else if (k === "html") el.innerHTML = v;
    else if (k === "value") el.value = v;
    else if (k === "checked") el.checked = !!v;
    else if (v === true) el.setAttribute(k, "");
    else el.setAttribute(k, v);
  }
  append(el, children);
  return el;
}

function append(el, children) {
  for (const c of children.flat(Infinity)) {
    if (c === null || c === undefined || c === false) continue;
    el.append(c instanceof Node ? c : document.createTextNode(String(c)));
  }
}

export function clear(el) { while (el.firstChild) el.removeChild(el.firstChild); return el; }

export function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}

/** Show a short message at the bottom of the screen. */
export function toast(message, kind = "info") {
  let box = document.getElementById("toasts");
  if (!box) { box = h("div", { id: "toasts", "aria-live": "polite" }); document.body.append(box); }
  const t = h("div", { class: `toast ${kind}` }, message);
  box.append(t);
  setTimeout(() => t.classList.add("hide"), 2600);
  setTimeout(() => t.remove(), 3200);
}

/** A slide-over panel (used for settings, history, help). Returns { open, close, body }. */
export function panel(title, { onOpen } = {}) {
  const body = h("div", { class: "panel-body" });
  const closeBtn = h("button", { class: "icon-btn", "aria-label": "Close", onclick: () => close() }, "✕");
  const el = h("div", { class: "panel", role: "dialog", "aria-label": title, hidden: true },
    h("div", { class: "panel-head" }, h("h2", {}, title), closeBtn), body);
  const backdrop = h("div", { class: "backdrop", hidden: true, onclick: () => close() });
  document.body.append(backdrop, el);
  function open() { onOpen?.(body); el.hidden = false; backdrop.hidden = false; closeBtn.focus(); }
  function close() { el.hidden = true; backdrop.hidden = true; }
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && !el.hidden) close(); });
  return { open, close, body, el };
}
