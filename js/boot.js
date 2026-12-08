// Waits for math.js (a classic script) before starting the app, and shows a
// clear message instead of a blank page if something fails to load.
function fail(err) {
  console.error(err);
  const app = document.getElementById("app");
  app.innerHTML = '<div class="fatal"><h1>The calculator could not start</h1><p>Please reload the page. If it keeps happening, tell your instructor.</p><pre></pre></div>';
  app.querySelector("pre").textContent = String(err && err.message ? err.message : err);
}
function start() {
  if (!window.math) return fail(new Error("vendor/math.js did not load"));
  import("./main.js").catch(fail);
}
if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start);
else start();
