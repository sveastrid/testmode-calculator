// Page-presence monitor: the hook for the future instructor dashboard.
//
// It already listens for the browser events from the architecture plan
// (visibilitychange, blur/focus, fullscreenchange, pagehide) and keeps a
// small local log, but it does NOT send anything anywhere yet.
//
// To connect Firebase later, implement a reporter with the same shape as
// `nullReporter` (send(event) and heartbeat()) and pass it to startMonitor().
// Nothing else in the app needs to change.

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

  document.addEventListener("visibilitychange", () => record(document.hidden ? "left-page" : "returned", { reason: "visibility" }));
  window.addEventListener("blur", () => record("left-page", { reason: "blur" }));
  window.addEventListener("focus", () => record("returned", { reason: "focus" }));
  document.addEventListener("fullscreenchange", () => record(document.fullscreenElement ? "fullscreen-on" : "fullscreen-off"));
  window.addEventListener("pagehide", () => record("page-closed"));

  const timer = setInterval(() => reporter.heartbeat(), heartbeatMs);
  return { log, stop: () => clearInterval(timer) };
}
