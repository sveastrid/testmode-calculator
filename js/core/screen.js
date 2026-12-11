// Tells the classroom monitor whether the device's screen is locked.
//
// Browsers send the same "page hidden" event when a student switches apps and
// when the phone's screen turns off, so the page alone cannot tell them apart.
// The one browser feature that can is the Idle Detection API: it reports the
// screen as "locked" or "unlocked". Chrome and Edge (Android, Chromebook,
// Windows, Mac) and Samsung Internet have it; Safari, every browser on iPhone
// and iPad, and Firefox do not. It needs the student's permission, which the
// browser can only ask for right after a tap, so ask() is called from the
// "Join" button.
//
// Where the API is missing or permission is refused, `locked` stays false and
// the monitor falls back to its best guess (see js/firebase/student.js).

export function createScreenWatch(onChange = () => {}) {
  const Detector = globalThis.IdleDetector;
  let detector = null;
  let state = null; // "locked" | "unlocked" | null (unknown)

  async function start() {
    if (!Detector || detector) return;
    try {
      const d = new Detector();
      d.addEventListener("change", () => {
        const next = d.screenState;
        if (next === state) return;
        state = next;
        onChange(state);
      });
      await d.start({ threshold: 60000 }); // the smallest allowed; we only use screenState
      detector = d;
      state = d.screenState;
    } catch { /* refused, or not allowed in this frame */ }
  }

  return {
    get supported() { return !!Detector; },
    get active() { return !!detector; },
    get locked() { return state === "locked"; },
    // Call straight from a tap (before any await) so the browser may show its prompt.
    ask() {
      if (!Detector || detector) return Promise.resolve();
      let asking;
      try { asking = Detector.requestPermission(); } catch { return Promise.resolve(); }
      return Promise.resolve(asking).then((p) => (p === "granted" ? start() : null), () => {});
    },
    // Without a tap: start only if the student already said yes earlier.
    async resume() {
      if (!Detector || detector) return;
      try {
        const p = await navigator.permissions.query({ name: "idle-detection" });
        if (p.state === "granted") await start();
      } catch { /* permissions API missing */ }
    },
  };
}
