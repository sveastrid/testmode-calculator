// Firebase settings for the classroom monitor (project "testmode-calculator").
// These values are meant to be public: every web app that uses Firebase ships
// them to the browser. What protects the data is the set of security rules in
// database.rules.json, which must be pasted into the Firebase console.
export const firebaseConfig = {
  apiKey: "AIzaSyDfKzioBqc5fdSVNuzxUDXkJMmwd_24kSE",
  authDomain: "testmode-calculator.firebaseapp.com",
  databaseURL: "https://testmode-calculator-default-rtdb.firebaseio.com",
  projectId: "testmode-calculator",
  storageBucket: "testmode-calculator.firebasestorage.app",
  messagingSenderId: "729956014533",
  appId: "1:729956014533:web:720a1ff3e9642064c1d3ac",
};

// Join codes: 6 characters, no look-alikes (no 0/O, 1/I/L).
export const CODE_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
export const CODE_PATTERN = /^[ABCDEFGHJKMNPQRSTUVWXYZ23456789]{6}$/;
export function normalizeCode(text) {
  return String(text || "").toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 6);
}

// A student counts as "lost contact" when no heartbeat arrived for this long.
export const HEARTBEAT_MS = 5000;
export const STALE_MS = 15000;

/**
 * Starts Firebase under its own app name. The student page and the instructor
 * page use different names, so a teacher who opens both in one browser keeps
 * the Google sign-in and the student sign-in apart.
 *
 * For local testing against the Firebase emulators, open the page on
 * localhost with ?emulator in the address.
 */
export async function startFirebase(appName, vendorUrl) {
  const fb = await import(vendorUrl);
  const app = fb.initializeApp(firebaseConfig, appName);
  const auth = fb.getAuth(app);
  const db = fb.getDatabase(app);
  const local = ["localhost", "127.0.0.1"].includes(location.hostname);
  if (local && new URLSearchParams(location.search).has("emulator")) {
    fb.connectAuthEmulator(auth, "http://127.0.0.1:9099", { disableWarnings: true });
    fb.connectDatabaseEmulator(db, "127.0.0.1", 9000);
    window.firebaseTest = { fb, auth, db }; // lets automated tests sign in without the Google pop-up
  }
  return { fb, app, auth, db };
}
