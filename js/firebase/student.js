// Student side of the classroom monitor.
//
// A student joins a class with the code their instructor gives them. From then
// on the calculator reports to the instructor's page when the student leaves
// or returns to the calculator, and applies the calculator settings the
// instructor chose for that class. The student never sees anything about the
// class or the other students: the database rules only let a student write
// their own record and read the class's calculator settings.
//
// Firebase is loaded only when a student joins, so the calculator itself still
// starts without a network connection.
import { h, clear, panel, toast } from "../ui/dom.js";
import { CODE_PATTERN, HEARTBEAT_MS, normalizeCode, startFirebase } from "./config.js";
import { createScreenWatch } from "../core/screen.js";

const SAVED = "tmc-class-v1"; // { code, name } so a reload rejoins the same class
const VENDOR = new URL("../../vendor/firebase.js", import.meta.url).href;

// Screen off. On the database a student whose screen is off has state "away"
// and reason "screen off" (so the database rules did not need to change), but
// it does not count as leaving: leftCount and awayMs leave it out.
const SCREEN_OFF = "screen off";
// A best guess, used where the browser cannot tell us the screen locked: the
// page went hidden after this long with no tap, and the "keep the screen on"
// lock was not working, so the phone's auto-lock may have turned it off. Phones
// lock after 30 s at the shortest (some Android phones 15 s). It still counts
// as leaving, because a student could also wait and then switch apps.
const MAYBE_SCREEN_OFF = "screen off?";
const QUIET_MS = 15000;
// The screen-lock signal can arrive a moment after the page goes hidden. A lock
// later than this means the student left first and the screen locked after.
const LOCK_WINDOW_MS = 3000;

const isTouch = () => matchMedia("(pointer: coarse)").matches;
const deviceType = () => (isTouch() ? (Math.min(screen.width, screen.height) >= 600 ? "tablet" : "phone") : "laptop");

/**
 * Creates the reporter handed to startMonitor() plus the "Join class" button.
 * Returns { reporter, button }.
 */
export function createClassroom(core) {
  let session = null; // { fb, db, auth, code, name, uid, refs } once joined
  let state = "on";        // on | away | asleep | closed (asleep is stored as "away" + SCREEN_OFF)
  let reason = "joined";
  let hiddenAt = null;     // when the page last went hidden or lost focus
  let awayStart = null;    // when the current counted absence began
  let unsubscribePolicy = null;
  let wakeLock = null;
  let wakeLockWorking = false; // the "keep the screen on" lock was held while the page was showing
  const screenWatch = createScreenWatch(onScreenChange);
  let unsubscribeConnected = null;

  const label = h("span", { class: "class-chip-label" }, "Join class");
  const short = h("span", { class: "class-chip-short", "aria-hidden": "true" }, "Join");
  const dot = h("span", { class: "class-dot", "aria-hidden": "true" });
  const button = h("button", { class: "class-chip", title: "Class", onclick: () => classPanel.open() }, dot, label, short);
  const classPanel = panel("Class", { onOpen: renderPanel });

  function setChip() {
    button.classList.toggle("joined", !!session);
    label.textContent = session ? session.code : "Join class";
    short.textContent = session ? session.code : "Join";
    button.title = session ? `In class ${session.code} as ${session.name}` : "Join your class";
  }

  // ---------- joining and leaving ----------
  async function join(rawCode, rawName, { quiet = false } = {}) {
    const code = normalizeCode(rawCode);
    const name = String(rawName || "").trim().replace(/\s+/g, " ").slice(0, 40);
    if (!CODE_PATTERN.test(code)) throw new Error("A class code has 6 letters and numbers.");
    if (!name) throw new Error("Type your name.");
    await leave({ forget: false });

    const { fb, auth, db } = await startFirebase("student", VENDOR);
    if (!auth.currentUser) await fb.signInAnonymously(auth);
    const uid = auth.currentUser.uid;
    const me = fb.ref(db, `students/${code}/${uid}`);
    const now = fb.serverTimestamp();
    state = document.hidden ? "away" : "on";
    reason = state === "away" ? "visibility" : "joined";
    awayStart = state === "away" ? Date.now() : null;
    const record = {
      name, state, reason: state === "away" ? "visibility" : "joined", device: deviceType(),
      since: now, lastSeen: now, joinedAt: now, connected: true, fullscreen: !!document.fullscreenElement,
    };
    try {
      // update() keeps leftCount and awayMs when a student reloads the page.
      await fb.update(me, record);
    } catch (err) {
      throw new Error(/permission/i.test(err.message) ? `There is no class with the code ${code}. Check the code with your instructor.` : err.message);
    }
    session = { fb, db, auth, code, name, uid, me };
    localStorage.setItem(SAVED, JSON.stringify({ code, name }));
    logEvent("joined");

    // When the connection drops (Wi-Fi, phone asleep), Firebase marks it for us.
    unsubscribeConnected = fb.onValue(fb.ref(db, ".info/connected"), (snap) => {
      if (!session || session.me !== me) return;
      if (snap.val() === true) {
        fb.onDisconnect(me).update({ connected: false }).catch(() => {});
        fb.update(me, { connected: true, lastSeen: fb.serverTimestamp() }).catch(recover);
      }
    });

    // Calculator settings for this class (tabs and features the instructor turned off).
    unsubscribePolicy = fb.onValue(fb.ref(db, `classes/${code}/policy`), (snap) => {
      const p = snap.val() || {};
      core.policy.apply({ name: `Class ${code}`, tabs: p.tabs || {}, features: p.features || {} });
    }, () => {});

    awakeSent = null;
    keepAwake();
    reportAwake();
    screenWatch.resume();
    setChip();
    if (!quiet) toast(`Joined class ${code}`);
    return session;
  }

  async function leave({ forget = true } = {}) {
    if (unsubscribePolicy) { unsubscribePolicy(); unsubscribePolicy = null; }
    if (unsubscribeConnected) { unsubscribeConnected(); unsubscribeConnected = null; }
    if (session) {
      const { fb, me } = session;
      try {
        fb.onDisconnect(me).cancel();
        await fb.update(me, { state: "closed", reason: "left class", since: fb.serverTimestamp(), lastSeen: fb.serverTimestamp() });
      } catch { /* the class may already be gone */ }
      logEvent("left-class");
      session = null;
      core.policy.apply({});
    }
    if (forget) localStorage.removeItem(SAVED);
    if (joining) return setChip(); // switching classes: keep the lock from the Join tap
    const lock = wakeLock;
    wakeLock = null;
    wakeLockWorking = false;
    lock?.release?.().catch(() => {});
    setChip();
  }

  // If a write fails, the instructor may have removed this student (write the
  // whole record again) or deleted the class (stop reporting).
  async function recover(err) {
    if (!session) return;
    const { fb, me, code, name } = session;
    const now = fb.serverTimestamp();
    try {
      await fb.update(me, { name, ...stored(state, "rejoined"), device: deviceType(), since: now, lastSeen: now, joinedAt: now, connected: true, fullscreen: !!document.fullscreenElement });
      awakeSent = null;
      reportAwake();
    } catch {
      if (session?.me !== me) return; // another failed write already handled this
      console.warn("Class reporting stopped:", err);
      session = null;
      localStorage.removeItem(SAVED);
      core.policy.apply({});
      setChip();
      toast(`Class ${code} has ended`, "warn");
    }
  }

  function logEvent(type, reason) {
    if (!session) return;
    const { fb, db, code, uid } = session;
    const event = { type, time: fb.serverTimestamp() };
    if (reason) event.reason = String(reason).slice(0, 30);
    fb.push(fb.ref(db, `events/${code}/${uid}`), event).catch(() => {});
  }

  // ---------- keep the screen on while in a class ----------
  // The Screen Wake Lock API (Safari on iOS 16.4+, Chrome, Edge, Samsung
  // Internet, Firefox 126+) stops the phone's auto-lock while the calculator
  // is showing. Some browsers only allow it right after a tap, so it is asked
  // for in the Join tap and again on the next tap whenever it is not on. The
  // browser always lets go of it when the page is hidden, so it is asked for
  // again when the student comes back. Where it is missing, nothing happens.
  let asking = null;
  let joining = false; // the Join tap asked for the lock before the class is joined
  function keepAwake() {
    if (!("wakeLock" in navigator) || document.hidden) return Promise.resolve();
    if (awakeNow() || asking) return asking || Promise.resolve();
    asking = navigator.wakeLock.request("screen").then((lock) => {
      asking = null;
      if (!session && !joining) { lock.release().catch(() => {}); return; } // left the class meanwhile
      wakeLock = lock;
      wakeLockWorking = true;
      // A release while the page is showing means the screen may time out again.
      lock.addEventListener?.("release", () => {
        if (wakeLock !== lock) return;
        if (!document.hidden) wakeLockWorking = false;
        reportAwake();
      });
      reportAwake();
    }, () => { asking = null; wakeLockWorking = false; reportAwake(); });
    return asking;
  }
  const awakeNow = () => !!(wakeLock && !wakeLock.released);
  window.addEventListener("pointerdown", () => { if (session && !awakeNow()) keepAwake(); }, { capture: true, passive: true });
  window.addEventListener("keydown", () => { if (session && !awakeNow()) keepAwake(); }, { capture: true });
  document.addEventListener("visibilitychange", () => { if (session && !document.hidden) keepAwake(); });

  // Tells the instructor page whether this student's screen is kept on. Sent
  // on its own and allowed to fail, so a database whose rules predate the
  // "awake" field keeps working (the instructor just sees no badge).
  let awakeSent = null;
  function reportAwake() {
    if (!session || asking || document.hidden) return; // asking: wait for the answer; hidden: the lock is always off, and that is expected
    const awake = awakeNow();
    if (awake === awakeSent) return;
    awakeSent = awake;
    const { fb, me } = session;
    fb.update(me, { awake }).catch(() => { awakeSent = null; });
  }

  // ---------- state changes ----------
  const counts = (s) => s === "away" || s === "closed"; // what the instructor sees as "left"
  const stored = (s, why) => (s === "asleep" ? { state: "away", reason: SCREEN_OFF } : { state: s, reason: why });

  function go(next, why, eventType) {
    if (!session) return;
    if (next === state && (next !== "away" || why === reason || why !== MAYBE_SCREEN_OFF)) return; // blur and visibilitychange often fire together
    const { fb, me } = session;
    const now = fb.serverTimestamp();
    const prev = state;
    const change = { ...stored(next, why), lastSeen: now };
    if (next !== prev) change.since = now;
    if (counts(next) && !counts(prev)) { change.leftCount = fb.increment(1); awayStart = Date.now(); }
    if (!counts(next) && counts(prev) && awayStart) {
      // The screen locked right after the page went hidden: that was the
      // screen turning off, not leaving, so take back the leave just counted.
      if (next === "asleep") change.leftCount = fb.increment(-1);
      else change.awayMs = fb.increment(Date.now() - awayStart);
      awayStart = null;
    }
    if (next === "on") { hiddenAt = null; keepAwake(); }
    state = next;
    reason = why;
    fb.update(me, change).catch(recover);
    logEvent(eventType, why);
  }

  function onScreenChange(screen) {
    if (!session) return;
    if (screen === "locked") {
      const justLeft = hiddenAt && Date.now() - hiddenAt <= LOCK_WINDOW_MS;
      if (state === "away" && justLeft) go("asleep", SCREEN_OFF, "screen-off");
      else if (state === "away") logEvent("screen-off", "after leaving"); // left first; still counts
    } else if (screen === "unlocked" && state === "asleep") {
      // Unlocking back into the calculator shows the page a moment after the
      // unlock. If it is still hidden a little later, the student unlocked
      // straight into another app (from a notification, for example).
      setTimeout(() => { if (state === "asleep" && document.hidden) go("away", "after unlocking", "left-page"); }, 1500);
    }
  }

  // ---------- the reporter used by js/core/monitor.js ----------
  const reporter = {
    name: "firebase",
    send(event) {
      if (!session) return;
      const { fb, me } = session;
      const now = fb.serverTimestamp();
      if (event.type === "fullscreen-on" || event.type === "fullscreen-off") {
        fb.update(me, { fullscreen: event.type === "fullscreen-on", lastSeen: now }).catch(recover);
        logEvent(event.type);
        return;
      }
      if (event.type === "returned") return go("on", event.reason || "returned", "returned");
      if (event.type === "page-closed") return go("closed", "page-closed", "page-closed");
      // event.type === "left-page"
      if (!hiddenAt || state === "on") hiddenAt = Date.now();
      if (state === "asleep") return; // the screen is off; a late blur changes nothing
      if (event.reason === "visibility" && screenWatch.locked) return go("asleep", SCREEN_OFF, "screen-off");
      if (event.reason === "visibility" && !screenWatch.active && !wakeLockWorking && event.idleMs >= QUIET_MS) return go("away", MAYBE_SCREEN_OFF, "left-page");
      go("away", event.reason || event.type, "left-page");
    },
    heartbeat() {
      if (!session) return;
      const { fb, me } = session;
      fb.update(me, { lastSeen: fb.serverTimestamp() }).catch(recover);
    },
  };

  // ---------- the Class panel ----------
  function renderPanel(body) {
    clear(body);
    if (session) {
      body.append(
        h("p", {}, "You are in class ", h("b", {}, session.code), " as ", h("b", {}, session.name), "."),
        h("p", { class: "small muted" }, "Your screen stays on while you are in the class. Your instructor can see when you leave this page or switch to another app, and for how long, and when your screen turns off. Your calculations are not sent."),
        document.fullscreenEnabled ? h("button", { class: "btn", onclick: () => { document.documentElement.requestFullscreen?.().catch(() => {}); classPanel.close(); } }, "Go full screen") : null,
        h("p", {}),
        h("button", { class: "btn danger small", onclick: async () => { if (confirm("Leave this class? Your instructor will see that you left.")) { await leave(); renderPanel(body); } } }, "Leave class"));
      return;
    }
    const params = new URLSearchParams(location.search);
    const saved = readSaved();
    const code = h("input", { class: "join-code", type: "text", inputmode: "text", autocomplete: "off", autocapitalize: "characters", spellcheck: "false", maxlength: 8, placeholder: "ABC234", "aria-label": "Class code", value: normalizeCode(params.get("class") || saved?.code || "") });
    const name = h("input", { type: "text", autocomplete: "name", maxlength: 40, placeholder: "First and last name", "aria-label": "Your name", value: saved?.name || "" });
    const msg = h("p", { class: "join-msg", role: "alert" });
    const go = h("button", { class: "btn primary", type: "submit" }, "Join");
    const form = h("form", { class: "join-form", onsubmit: async (e) => {
      e.preventDefault();
      msg.textContent = "";
      go.disabled = true; go.textContent = "Joining…";
      try {
        screenWatch.ask(); // these two must start inside the tap, before any await
        joining = true;
        keepAwake();
        await join(code.value, name.value);
        if (!isTouch()) document.documentElement.requestFullscreen?.().catch(() => {});
        classPanel.close();
      } catch (err) {
        msg.textContent = err.message || String(err);
      } finally { joining = false; if (!session) leave({ forget: false }); go.disabled = false; go.textContent = "Join"; }
    } },
      h("label", {}, "Class code", code),
      h("label", {}, "Your name", name),
      msg, go);
    body.append(
      h("p", {}, "Join the class your instructor set up for this test."),
      form,
      h("p", { class: "small muted" }, "While you are in a class, your instructor can see when you leave this page or switch to another app. Your calculations are not sent."));
    setTimeout(() => (code.value ? name : code).focus(), 50);
  }

  function readSaved() { try { return JSON.parse(localStorage.getItem(SAVED)); } catch { return null; } }

  // ---------- start-up ----------
  // A link like .../?class=ABC234 opens the join form; a saved class rejoins on reload.
  const linkCode = normalizeCode(new URLSearchParams(location.search).get("class"));
  const saved = readSaved();
  if (saved && (!linkCode || linkCode === saved.code)) {
    join(saved.code, saved.name, { quiet: true }).catch((err) => {
      console.warn(err);
      if (/no class/.test(err.message)) localStorage.removeItem(SAVED); // the class was deleted
      setChip();
    });
  } else if (linkCode) {
    setTimeout(() => classPanel.open(), 0);
  }
  setChip();

  return { reporter, button, join, leave, get session() { return session; } };
}
