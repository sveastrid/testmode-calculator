// Checks database.rules.json against the Firebase emulator (not part of npm test).
// Needs Java. From the repository folder:
//   npm i --no-save firebase firebase-tools @firebase/rules-unit-testing --legacy-peer-deps
//   npx firebase emulators:exec --only database --project testmode-calculator "node tools/rules.test.mjs"
import { initializeTestEnvironment, assertFails, assertSucceeds } from "@firebase/rules-unit-testing";
import { ref, set, update, get, push, query, orderByChild, equalTo, serverTimestamp, increment, remove } from "firebase/database";
import { readFileSync } from "node:fs";
const env = await initializeTestEnvironment({
  projectId: "testmode-calculator",
  database: { host: "127.0.0.1", port: 9000, rules: readFileSync(new URL("../database.rules.json", import.meta.url), "utf8") },
});
const google = (uid) => env.authenticatedContext(uid, { firebase: { sign_in_provider: "google.com" } }).database();
const anon = (uid) => env.authenticatedContext(uid, { firebase: { sign_in_provider: "anonymous" } }).database();
const T1 = google("t1"), T2 = google("t2"), S1 = anon("s1"), S2 = anon("s2"), NOBODY = env.unauthenticatedContext().database();
let n = 0, bad = 0;
const ok = async (name, p) => { n++; try { await assertSucceeds(p); } catch (e) { bad++; console.log("FAIL (should work):", name, e.message); } };
const no = async (name, p) => { n++; try { await assertFails(p); } catch (e) { bad++; console.log("FAIL (should be refused):", name, e.message); } };
const cls = { owner: "t1", name: "Period 3", createdAt: 1 };
await ok("teacher creates class", set(ref(T1, "classes/ABC234"), cls));
await no("bad code format", set(ref(T1, "classes/abc0O1"), cls));
await no("teacher sets someone else as owner", set(ref(T1, "classes/XYZ234"), { ...cls, owner: "t2" }));
await no("other teacher overwrites class", set(ref(T2, "classes/ABC234"), { ...cls, owner: "t2" }));
await no("student creates class (anonymous)", set(ref(S1, "classes/QQQ234"), { ...cls, owner: "s1" }));
await no("extra field on class", set(ref(T1, "classes/QQQ234"), { ...cls, junk: 1 }));
await ok("teacher sets policy", set(ref(T1, "classes/ABC234/policy/tabs/graph"), false));
await ok("teacher sets feature", set(ref(T1, "classes/ABC234/policy/features/rref"), false));
await no("policy non-boolean", set(ref(T1, "classes/ABC234/policy/tabs/graph"), "no"));
await no("other teacher edits policy", set(ref(T2, "classes/ABC234/policy/tabs/graph"), true));
await no("student edits policy", set(ref(S1, "classes/ABC234/policy/tabs/graph"), true));
await ok("teacher lists own classes", get(query(ref(T1, "classes"), orderByChild("owner"), equalTo("t1"))));
await no("teacher lists someone else's classes", get(query(ref(T1, "classes"), orderByChild("owner"), equalTo("t2"))));
await no("teacher reads all classes", get(ref(T1, "classes")));
await ok("teacher reads own class", get(ref(T1, "classes/ABC234")));
await no("other teacher reads class", get(ref(T2, "classes/ABC234")));
await no("student reads class", get(ref(S1, "classes/ABC234")));
await no("student reads class name", get(ref(S1, "classes/ABC234/name")));
await ok("student reads policy", get(ref(S1, "classes/ABC234/policy")));
await no("signed-out reads policy", get(ref(NOBODY, "classes/ABC234/policy")));
const rec = { name: "Ann", state: "on", reason: "joined", device: "laptop", since: serverTimestamp(), lastSeen: serverTimestamp(), joinedAt: serverTimestamp(), connected: true, fullscreen: false };
await ok("student joins", update(ref(S1, "students/ABC234/s1"), rec));
await no("student joins missing class", update(ref(S1, "students/NOPE23/s1"), rec));
await no("student writes as someone else", update(ref(S1, "students/ABC234/s2"), rec));
await ok("student goes away", update(ref(S1, "students/ABC234/s1"), { state: "away", reason: "blur", since: serverTimestamp(), lastSeen: serverTimestamp(), leftCount: increment(1) }));
await ok("student returns", update(ref(S1, "students/ABC234/s1"), { state: "on", awayMs: increment(1234) }));
await ok("heartbeat", update(ref(S1, "students/ABC234/s1"), { lastSeen: serverTimestamp() }));
await ok("student reports screen kept on", update(ref(S1, "students/ABC234/s1"), { awake: false }));
await no("screen kept on must be true/false", update(ref(S1, "students/ABC234/s1"), { awake: "yes" }));
await no("bad state", update(ref(S1, "students/ABC234/s1"), { state: "hacked" }));
await no("future timestamp", update(ref(S1, "students/ABC234/s1"), { lastSeen: Date.now() + 1e9 }));
await no("extra student field", update(ref(S1, "students/ABC234/s1"), { junk: 1 }));
await no("heartbeat after removal (no name) refused", update(ref(S2, "students/ABC234/s2"), { lastSeen: serverTimestamp() }));
await no("student reads own record", get(ref(S1, "students/ABC234/s1")));
await no("student reads class roster", get(ref(S1, "students/ABC234")));
await no("other teacher reads roster", get(ref(T2, "students/ABC234")));
await ok("teacher reads roster", get(ref(T1, "students/ABC234")));
await ok("student logs event", push(ref(S1, "events/ABC234/s1"), { type: "left-page", reason: "blur", time: serverTimestamp() }));
await no("student logs event for another", push(ref(S1, "events/ABC234/s2"), { type: "left-page", time: serverTimestamp() }));
await no("student reads events", get(ref(S1, "events/ABC234/s1")));
await ok("teacher reads events", get(ref(T1, "events/ABC234")));
const evs = (await get(ref(T1, "events/ABC234/s1"))).val(); const id = Object.keys(evs)[0];
await no("student edits old event", set(ref(S1, `events/ABC234/s1/${id}`), { type: "returned", time: 1 }));
await no("other teacher clears roster", remove(ref(T2, "students/ABC234")));
await ok("teacher clears roster", update(ref(T1), { "students/ABC234": null, "events/ABC234": null }));
await ok("teacher deletes class", update(ref(T1), { "classes/ABC234": null, "students/ABC234": null, "events/ABC234": null }));
await no("student writes after class deleted", update(ref(S1, "students/ABC234/s1"), rec));
await no("signed-out reads root", get(ref(NOBODY, "/")));
console.log(`${n - bad}/${n} rule checks passed`);
await env.cleanup(); process.exit(bad ? 1 : 0);
