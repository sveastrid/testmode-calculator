// Entry file for vendor/firebase.js. Only the Firebase pieces this app uses
// are bundled, so the page needs no build step and no third-party CDN.
// Rebuild with:  npx esbuild tools/firebase-entry.js --bundle --format=esm --minify --outfile=vendor/firebase.js
export { initializeApp } from "firebase/app";
export {
  getAuth, onAuthStateChanged, signInAnonymously, signInWithPopup, signInWithCredential, GoogleAuthProvider, signOut, connectAuthEmulator,
} from "firebase/auth";
export {
  getDatabase, connectDatabaseEmulator, ref, child, get, set, update, remove, push, onValue, query, orderByChild, equalTo,
  serverTimestamp, increment, onDisconnect,
} from "firebase/database";
