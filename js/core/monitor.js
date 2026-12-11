// Page-presence monitor for the instructor page.
//
// It listens for the browser events from the architecture plan
// (visibilitychange, blur/focus, fullscreenchange, pagehide), keeps a small
// local log and hands every event to a reporter. The Firebase reporter in
// js/firebase/student.js sends them only after the student joins a class.
//
// A reporter has the same shape as `nullReporter`: send(event) and heartbeat().

export const nullReporter = {
  name: "none",
  send(/* event */) {},
  heartbeat() {},
};

export function startMonitor(core, reporter = nullReporter, { heartbeatMs = 5000 } = {}) {
  const log = [];
  const record = (type, detail = {}) => {
    const event = { type, time: Date.now(), ...detail };
    log.push(event);
    if (log.length > 100) log.shift();
    core.emit("presence", event);
    reporter.send(event);
  };

  // When the student last touched or typed. A page that goes hidden after a
  // long quiet spell may just be the screen timing out (see student.js).
  let lastInput = Date.now();
  const touched = () => { lastInput = Date.now(); };
  for (const type of ["pointerdown", "keydown", "touchstart", "wheel"]) window.addEventListener(type, touched, { capture: true, passive: true });

  document.addEventListener("visibilitychange", () => record(document.hidden ? "left-page" : "returned", { reason: "visibility", idleMs: Date.now() - lastInput }));
  window.addEventListener("blur", () => record("left-page", { reason: "blur" }));
  window.addEventListener("focus", () => record("returned", { reason: "focus" }));
  document.addEventListener("fullscreenchange", () => record(document.fullscreenElement ? "fullscreen-on" : "fullscreen-off"));
  window.addEventListener("pagehide", () => record("page-closed"));

  const timer = setInterval(() => reporter.heartbeat(), heartbeatMs);
  return { log, stop: () => clearInterval(timer) };
}
