// Instructor page: sign in with Google, make class codes, and watch whether
// each student is still on the calculator.
//
// Any teacher can use this page with their own Google account. The database
// rules (database.rules.json) only let a teacher read the classes they made,
// so teachers never see each other's students, and a student who opens this
// page sees nothing except an empty list of their own classes.
import { h, clear, panel, toast } from "../js/ui/dom.js";
import { CODE_ALPHABET, STALE_MS, startFirebase } from "../js/firebase/config.js";

const VENDOR = new URL("../vendor/firebase.js", import.meta.url).href;
const STUDENT_URL = new URL("../", import.meta.url);
const PREFS = "tmc-instructor-v1";

// Tabs and features a teacher can turn off. Ids match js/tabs/*/index.js.
const TABS = [
  { id: "scientific", label: "Scientific" },
  { id: "statistics", label: "Statistics", features: [
    ["csvImport", "Paste or import data (CSV)"], ["random", "Random numbers and samples"], ["distributions", "Distributions"],
    ["intervals", "Confidence intervals"], ["tests", "Hypothesis tests"], ["regression", "Regression"], ["plots", "Plots"]] },
  { id: "graph", label: "Graph", features: [["sliders", "Sliders"], ["table", "Table of values"], ["analysis", "Zero, min, max and intersection tools"]] },
  { id: "linear-algebra", label: "Matrices", features: [
    ["rref", "Row reduce (ref, rref)"], ["solve", "Solve systems"], ["inverse", "Inverse"], ["det", "Determinant"], ["eigen", "Eigenvalues and eigenvectors"]] },
];

const prefs = (() => { try { return JSON.parse(localStorage.getItem(PREFS)) || {}; } catch { return {}; } })();
const savePrefs = () => localStorage.setItem(PREFS, JSON.stringify(prefs));

// ---------- theme (same rule as the calculator) ----------
document.documentElement.dataset.theme = matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";

const app = document.getElementById("app");
let fb, auth, db;
let user = null;
let classes = {};          // code -> { name, owner, createdAt, policy }
let current = null;        // selected class code
let students = {};         // uid -> student record for the selected class
let lastState = {};        // uid -> last status, to spot new alerts
let flashUntil = {};       // uid -> time until which the tile pulses
let serverOffset = 0;
let stopClasses = null, stopStudents = null;
let firstLoad = true;

const serverNow = () => Date.now() + serverOffset;

start().catch((err) => {
  console.error(err);
  clear(app).append(h("div", { class: "fatal" }, h("h1", {}, "The instructor page could not start"), h("p", {}, "Please reload the page."), h("pre", {}, String(err?.message || err))));
});

async function start() {
  ({ fb, auth, db } = await startFirebase("instructor", VENDOR));
  fb.onValue(fb.ref(db, ".info/serverTimeOffset"), (snap) => { serverOffset = snap.val() || 0; });
  fb.onAuthStateChanged(auth, (u) => {
    stopClasses?.(); stopStudents?.();
    stopClasses = stopStudents = null;
    classes = {}; students = {}; current = null;
    user = u && !u.isAnonymous ? u : null;
    if (!user) return renderSignedOut();
    renderShell();
    stopClasses = fb.onValue(fb.query(fb.ref(db, "classes"), fb.orderByChild("owner"), fb.equalTo(user.uid)), (snap) => {
      classes = snap.val() || {};
      if (!current || !classes[current]) selectClass(classes[prefs.current] ? prefs.current : Object.keys(classes).sort(byCreated)[0] || null);
      else renderClassHeader();
      renderClassList();
      redrawSettings();
    }, (err) => showError(err));
  });
  setInterval(tick, 1000);
}

const byCreated = (a, b) => (classes[b].createdAt || 0) - (classes[a].createdAt || 0);

// ---------- signed out ----------
function renderSignedOut() {
  clear(app).append(
    topbar(),
    h("main", { class: "ins-signin" },
      h("div", { class: "ins-card" },
        h("h1", {}, "Instructor page"),
        h("p", {}, "Make a class code, give it to your students, and see on this page when a student leaves the calculator during a test."),
        h("p", { class: "muted small" }, "Sign in with your own Google account. You will only see the classes you make, and other teachers only see theirs."),
        h("button", { class: "btn primary big", onclick: signIn }, "Sign in with Google"))));
}

async function signIn() {
  try {
    await fb.signInWithPopup(auth, new fb.GoogleAuthProvider());
  } catch (err) {
    if (err.code === "auth/popup-closed-by-user" || err.code === "auth/cancelled-popup-request") return;
    if (err.code === "auth/popup-blocked") return toast("Your browser blocked the sign-in window. Allow pop-ups for this site and try again.", "warn");
    if (err.code === "auth/unauthorized-domain") return toast("This web address is not on the Firebase list of authorized domains.", "warn");
    showError(err);
  }
}

function topbar() {
  return h("header", { class: "topbar" },
    h("div", { class: "brand" }, "Calculator · Instructor"),
    h("div", { class: "ins-spacer" }),
    user ? h("div", { class: "ins-user" },
      h("span", { class: "ins-email" }, user.email || user.displayName || ""),
      h("button", { class: "btn small ins-signout", onclick: () => fb.signOut(auth) }, "Sign out")) : null);
}

// ---------- signed in: layout ----------
let els = {};
function renderShell() {
  els = {
    classList: h("ul", { class: "ins-classes" }),
    header: h("div", { class: "ins-class-head" }),
    summary: h("div", { class: "ins-summary", "aria-live": "polite" }),
    grid: h("div", { class: "ins-grid" }),
  };
  const nameInput = h("input", { type: "text", maxlength: 60, placeholder: "e.g. Stats period 3", "aria-label": "Class name" });
  clear(app).append(
    topbar(),
    h("div", { class: "ins-body" },
      h("aside", { class: "ins-side" },
        h("h2", {}, "Your classes"),
        els.classList,
        h("form", { class: "ins-new", onsubmit: (e) => { e.preventDefault(); createClass(nameInput.value).then(() => { nameInput.value = ""; }); } },
          h("label", { class: "small muted" }, "New class"), nameInput, h("button", { class: "btn primary", type: "submit" }, "Make class code"))),
      h("main", { class: "ins-main" }, els.header, els.summary, els.grid)));
  renderClassList();
  renderClassHeader();
  renderGrid();
}

function renderClassList() {
  if (!els.classList) return;
  const codes = Object.keys(classes).sort(byCreated);
  clear(els.classList).append(...(codes.length ? codes.map((code) => h("li", {},
    h("button", { class: `ins-class-btn${code === current ? " active" : ""}`, onclick: () => selectClass(code) },
      h("span", {}, classes[code].name), h("code", {}, code)))) : [h("li", { class: "muted small" }, "No classes yet. Make one below.")]));
}

function randomCode() {
  const bytes = crypto.getRandomValues(new Uint32Array(6));
  return Array.from(bytes, (b) => CODE_ALPHABET[b % CODE_ALPHABET.length]).join("");
}

async function createClass(rawName) {
  const name = String(rawName || "").trim().slice(0, 60) || `Class ${new Date().toLocaleDateString()}`;
  let code = randomCode();
  while (classes[code]) code = randomCode();
  try {
    await fb.set(fb.ref(db, `classes/${code}`), { owner: user.uid, name, createdAt: fb.serverTimestamp() });
    selectClass(code);
    toast(`Class code ${code} is ready`);
  } catch (err) { showError(err); }
}

function selectClass(code) {
  stopStudents?.();
  stopStudents = null;
  current = code;
  students = {}; lastState = {}; flashUntil = {}; firstLoad = true;
  prefs.current = code; savePrefs();
  renderClassList(); renderClassHeader(); renderGrid();
  if (!code) return;
  stopStudents = fb.onValue(fb.ref(db, `students/${code}`), (snap) => {
    if (current !== code) return;
    students = snap.val() || {};
    renderGrid();
    firstLoad = false;
  }, (err) => showError(err));
}

// ---------- the selected class ----------
function studentLink(code) { const u = new URL(STUDENT_URL); u.searchParams.set("class", code); return u.href; }

function renderClassHeader() {
  if (!els.header) return;
  clear(els.header);
  const c = current && classes[current];
  if (!c) {
    els.header.append(h("div", { class: "ins-empty" }, h("h1", {}, "Make your first class"),
      h("p", {}, "Type a name under “New class” and press “Make class code”. Students join on the calculator with the code, or with a link that has the code in it.")));
    return;
  }
  const off = countOff(c.policy);
  els.header.append(
    h("div", { class: "ins-title" },
      h("h1", {}, c.name),
      h("div", { class: "ins-code-row" },
        h("span", { class: "muted" }, "Join code"),
        h("button", { class: "ins-code", title: "Show the code large for the projector", onclick: () => showCode(current) }, current),
        h("button", { class: "btn small", onclick: () => copy(studentLink(current)) }, "Copy student link"))),
    h("div", { class: "ins-actions" },
      h("button", { class: "btn small", onclick: () => showCode(current) }, "Show code on screen"),
      h("button", { class: "btn small", onclick: () => settingsPanel.open() }, off ? `Calculator settings (${off} off)` : "Calculator settings"),
      h("button", { class: `btn small${prefs.sound ? " on" : ""}`, "aria-pressed": String(!!prefs.sound), onclick: () => { prefs.sound = !prefs.sound; savePrefs(); if (prefs.sound) beep(); renderClassHeader(); } }, prefs.sound ? "🔔 Sound on" : "🔕 Sound off"),
      h("button", { class: "btn small", onclick: clearStudents }, "Clear students"),
      h("button", { class: "btn small danger", onclick: deleteClass }, "Delete class")));
}

function countOff(policy) {
  return Object.values(policy?.tabs || {}).filter((v) => v === false).length + Object.values(policy?.features || {}).filter((v) => v === false).length;
}

async function clearStudents() {
  if (!confirm("Remove every student from this class? Students who still have the calculator open will show up again within a few seconds.")) return;
  try { await fb.update(fb.ref(db), { [`students/${current}`]: null, [`events/${current}`]: null }); toast("Students cleared"); } catch (err) { showError(err); }
}

async function deleteClass() {
  const c = classes[current];
  if (!confirm(`Delete “${c.name}” (${current})? The code stops working and its student list is erased.`)) return;
  const code = current;
  try { await fb.update(fb.ref(db), { [`classes/${code}`]: null, [`students/${code}`]: null, [`events/${code}`]: null }); toast("Class deleted"); } catch (err) { showError(err); }
}

// ---------- student tiles ----------
function statusOf(s, now) {
  if (s.state === "closed" && s.reason === "left class") return { key: "gone", label: "Left the class" };
  const stale = s.connected === false || now - (s.lastSeen || 0) > STALE_MS;
  // The calculator stores a screen that turned off as "away" with reason
  // "screen off" (see js/firebase/student.js); it does not count as leaving.
  if (s.state === "away" && s.reason === "screen off") return { key: "asleep", label: "Screen off" };
  if (s.state === "away" && s.reason === "screen off?") return { key: "away", label: "Left, or screen timed out" };
  if (s.state === "away") return { key: "away", label: "Left the calculator" };
  if (s.state === "closed") return { key: "away", label: "Closed the calculator" };
  if (stale) return { key: "lost", label: "Lost contact" };
  return { key: "on", label: "On the calculator" };
}

function duration(ms) {
  const t = Math.max(0, Math.round(ms / 1000));
  const hrs = Math.floor(t / 3600), m = Math.floor((t % 3600) / 60), sec = t % 60;
  return hrs ? `${hrs}:${String(m).padStart(2, "0")}:${String(sec).padStart(2, "0")}` : `${m}:${String(sec).padStart(2, "0")}`;
}

const ORDER = { away: 0, lost: 1, asleep: 2, on: 3, gone: 4 };
function renderGrid() {
  if (!els.grid) return;
  clear(els.grid); clear(els.summary);
  if (!current) return;
  const now = serverNow();
  const list = Object.entries(students).map(([uid, s]) => ({ uid, s, st: statusOf(s, now) }));
  const counts = { on: 0, away: 0, lost: 0, asleep: 0, gone: 0 };
  list.forEach((x) => counts[x.st.key]++);

  // New alerts: a student who just went red (not on first load).
  let fresh = false;
  for (const x of list) {
    if (!firstLoad && x.st.key === "away" && lastState[x.uid] && lastState[x.uid] !== "away") { fresh = true; flashUntil[x.uid] = Date.now() + 5000; }
    if (x.st.key !== "away") delete flashUntil[x.uid];
    x.fresh = flashUntil[x.uid] > Date.now();
    lastState[x.uid] = x.st.key;
  }
  if (fresh && prefs.sound) beep();

  const problems = counts.away + counts.lost;
  document.title = problems ? `(${problems}) Instructor · Calculator` : "Instructor · Calculator";

  els.summary.append(...(list.length
    ? [chip("on", counts.on, "on the calculator"), chip("away", counts.away, "left"), chip("lost", counts.lost, "lost contact"), counts.asleep ? chip("asleep", counts.asleep, "screen off") : null, counts.gone ? chip("gone", counts.gone, "left the class") : null,
      h("label", { class: "ins-sort small" }, h("input", { type: "checkbox", checked: !!prefs.problemsFirst, onchange: (e) => { prefs.problemsFirst = e.target.checked; savePrefs(); renderGrid(); } }), " Problems first")].filter(Boolean)
    : [h("p", { class: "muted" }, "No students yet. Students tap “Join class” at the top of the calculator and type the code ", h("b", {}, current), ", or open the student link.")]));

  list.sort((a, b) => (prefs.problemsFirst ? ORDER[a.st.key] - ORDER[b.st.key] : 0) || a.s.name.localeCompare(b.s.name, undefined, { sensitivity: "base" }));
  for (const x of list) els.grid.append(tile(x, now));
}

function chip(key, n, text) { return h("span", { class: `ins-count ${key}` }, h("b", {}, String(n)), " ", text); }

function tile({ uid, s, st, fresh }, now) {
  const awayTotal = (s.awayMs || 0) + (st.key === "away" && s.since ? Math.max(0, now - s.since) : 0);
  const sinceText = s.since ? duration(now - s.since) : "";
  const lines = [];
  if (st.key === "on") lines.push(s.leftCount ? `Left ${s.leftCount}× · ${duration(awayTotal)} away in all` : "Has not left");
  else if (st.key === "away") lines.push(`Away ${sinceText} · left ${s.leftCount || 1}× in all`);
  else if (st.key === "asleep") lines.push(`For ${sinceText}`, s.leftCount ? `Left ${s.leftCount}× in all` : "Has not left");
  else if (st.key === "lost") lines.push(`No signal for ${duration(now - (s.lastSeen || now))}`);
  const badges = [];
  if (s.device) badges.push(s.device);
  if (s.device === "laptop" && !s.fullscreen && st.key === "on") badges.push("not full screen");
  // The calculator keeps phone screens on during class. If that did not work
  // on this phone, its screen can still time out and show up as red.
  if (s.device !== "laptop" && s.awake === false && st.key === "on") badges.push("screen can sleep");
  return h("button", { class: `ins-tile ${st.key}${fresh ? " flash" : ""}`, "data-uid": uid, onclick: () => openStudent(uid) },
    h("span", { class: "ins-name" }, s.name),
    h("span", { class: "ins-status" }, st.label),
    lines.map((l) => h("span", { class: "ins-line small" }, l)),
    badges.length ? h("span", { class: "ins-badges" }, badges.map((b) => h("span", { class: `ins-badge${b === "not full screen" || b === "screen can sleep" ? " warn" : ""}`, title: b === "screen can sleep" ? "This phone's browser could not keep the screen on, so it may turn off by itself and show as red." : undefined }, b))) : null);
}

function tick() { if (current && Object.keys(students).length) renderGrid(); }

// ---------- one student's timeline ----------
const studentPanel = panel("Student");
let stopEvents = null;
function openStudent(uid) {
  stopEvents?.();
  const code = current;
  const body = studentPanel.body;
  const draw = (events) => {
    const s = students[uid];
    if (!s) { clear(body).append(h("p", { class: "muted" }, "This student was removed.")); return; }
    const rows = Object.values(events || {}).sort((a, b) => a.time - b.time);
    clear(body).append(
      h("h3", {}, s.name),
      h("p", { class: "small muted" }, `Device: ${s.device || "unknown"}. Left ${s.leftCount || 0}× · ${duration(s.awayMs || 0)} away in all (not counting now).`),
      rows.length ? h("ol", { class: "ins-events" }, rows.map((e) => h("li", { class: eventClass(e.type) },
        h("time", {}, new Date(e.time).toLocaleTimeString()), " ", eventText(e)))) : h("p", { class: "muted" }, "No events yet."),
      h("button", { class: "btn small danger", onclick: async () => {
        if (!confirm(`Remove ${s.name} from the list? If they still have the calculator open, they show up again.`)) return;
        try { await fb.update(fb.ref(db), { [`students/${code}/${uid}`]: null, [`events/${code}/${uid}`]: null }); studentPanel.close(); } catch (err) { showError(err); }
      } }, "Remove from list"));
  };
  draw({});
  stopEvents = fb.onValue(fb.ref(db, `events/${code}/${uid}`), (snap) => draw(snap.val()), (err) => showError(err));
  studentPanel.open();
  // Stop listening once the panel closes.
  const watch = new MutationObserver(() => { if (studentPanel.el.hidden) { stopEvents?.(); stopEvents = null; watch.disconnect(); } });
  watch.observe(studentPanel.el, { attributes: true, attributeFilter: ["hidden"] });
}

const EVENT_TEXT = {
  joined: "Joined the class", "left-class": "Left the class", returned: "Came back to the calculator",
  "page-closed": "Closed or reloaded the calculator", "screen-off": "Screen turned off (phone or computer locked)", "fullscreen-on": "Turned on full screen", "fullscreen-off": "Left full screen",
};
const REASONS = {
  visibility: "switched apps or tabs, or turned the screen off",
  blur: "clicked outside the calculator window",
  "screen off?": "no taps for a while before, so the screen may have timed out",
  "after unlocking": "unlocked the phone into another app",
};
function eventText(e) {
  if (e.type === "screen-off" && e.reason === "after leaving") return "Screen turned off (after leaving the calculator)";
  if (e.type === "left-page") return `Left the calculator (${REASONS[e.reason] || e.reason || "unknown"})`;
  return EVENT_TEXT[e.type] || e.type;
}
function eventClass(type) { return type === "left-page" || type === "page-closed" || type === "fullscreen-off" ? "bad" : type === "returned" ? "good" : ""; }

// ---------- calculator settings for the class ----------
const settingsPanel = panel("Calculator settings", { onOpen: renderSettings });
function renderSettings(body) {
  clear(body);
  const code = current;
  const policy = classes[code]?.policy || {};
  const setFlag = (kind, id, on) => fb.set(fb.ref(db, `classes/${code}/policy/${kind}/${id}`), on ? null : false).catch(showError);
  body.append(h("p", { class: "small muted" }, "Turn off the parts of the calculator students may not use in this class. Students in the class see the change right away."));
  for (const tab of TABS) {
    const tabOn = policy.tabs?.[tab.id] !== false;
    body.append(h("fieldset", { class: "setting" },
      h("legend", {}, tab.label),
      h("label", { class: "radio" }, h("input", { type: "checkbox", checked: tabOn, onchange: (e) => setFlag("tabs", tab.id, e.target.checked) }), ` ${tab.label} tab`),
      (tab.features || []).map(([id, label]) => h("label", { class: "radio ins-feature" },
        h("input", { type: "checkbox", checked: policy.features?.[id] !== false, disabled: !tabOn, onchange: (e) => setFlag("features", id, e.target.checked) }), ` ${label}`))));
  }
  body.append(h("button", { class: "btn small", onclick: () => fb.set(fb.ref(db, `classes/${code}/policy`), null).catch(showError) }, "Turn everything back on"));
}
// Redraw the settings panel when the policy changes while it is open.
function redrawSettings() { if (!settingsPanel.el.hidden) renderSettings(settingsPanel.body); }

// ---------- show the join code large ----------
function showCode(code) {
  const link = studentLink(code);
  const overlay = h("div", { class: "ins-overlay", role: "dialog", "aria-label": "Join code", onclick: () => close() },
    h("p", {}, "Open the calculator, tap ", h("b", {}, "Join class"), " and type"),
    h("div", { class: "ins-big-code" }, code),
    h("p", { class: "ins-big-link" }, link.replace(/^https?:\/\//, "")),
    h("p", { class: "small" }, "Click anywhere to close"));
  const close = () => { overlay.remove(); document.removeEventListener("keydown", onKey); };
  const onKey = (e) => { if (e.key === "Escape") close(); };
  document.addEventListener("keydown", onKey);
  document.body.append(overlay);
}

// ---------- small helpers ----------
async function copy(text) {
  try { await navigator.clipboard.writeText(text); toast("Link copied"); } catch { prompt("Copy this link:", text); }
}

let audio = null;
function beep() {
  try {
    audio ||= new AudioContext();
    const o = audio.createOscillator(), g = audio.createGain();
    o.frequency.value = 880; g.gain.setValueAtTime(0.15, audio.currentTime); g.gain.exponentialRampToValueAtTime(0.001, audio.currentTime + 0.35);
    o.connect(g).connect(audio.destination); o.start(); o.stop(audio.currentTime + 0.35);
  } catch { /* sound not available */ }
}

function showError(err) {
  console.error(err);
  const msg = /permission/i.test(err?.message || "") ? "Firebase refused that. Check that the database rules from the setup steps are published." : (err?.message || String(err));
  toast(msg, "warn");
}
