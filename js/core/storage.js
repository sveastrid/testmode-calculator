// Saves work in the browser so lists, history and settings survive a reload.
// Everything stays on this device. Nothing is sent anywhere.
const KEY = "testmode-calculator/v1";

export function loadState() {
  try {
    const raw = localStorage.getItem(KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function saveState(state) {
  try {
    localStorage.setItem(KEY, JSON.stringify(state, (k, v) => (typeof v === "function" ? undefined : v)));
  } catch (e) {
    console.warn("Could not save calculator state", e);
  }
}

export function clearState() {
  try { localStorage.removeItem(KEY); } catch { /* ignore */ }
}
