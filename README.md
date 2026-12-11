# Test-mode calculator

A student calculator for classroom tests, with **Scientific**, **Statistics**, **Graph** and **Matrices** tabs. It is a plain static web page, so it can be hosted for free on GitHub Pages and works on phones and laptops. Nothing needs to be installed or built.

An **instructor page** (at `/instructor/`) shows live whether each student is still on the calculator during a test, and lets the instructor turn off tabs or features for a class. It uses Firebase (see *Classroom monitoring*).

## Using it

- **Scientific:** type or tap keys, then press ⏎. Implicit multiplication works (`2π`, `3(x+1)`). `2nd` swaps in inverse functions and **More ▾** holds the less common ones. `5→A` stores a value, `f(x)=x^2+1` defines a function and `Ans` is the last answer. Tap anything in the history to reuse it.
- **Statistics:** a sub-menu (sidebar on a laptop, dropdown on a phone) with Data, Describe, Probability, Distributions, Intervals, Tests, Regression and Plots. Each procedure is a form. Most accept either a list (**Data**) or typed summary values (**Stats**: x̄, s, n). Every statistics function can also be typed, for example `normalcdf(-1.96, 1.96)` or `mean(L1)`.
- **Graph:** Y1–Y10, inequalities (`y < 2x + 1`), points from lists (`(L1, L2)`), piecewise functions (`x < 0 ? -x : x^2`), automatic sliders for extra letters (`a*sin(x)`), zoom/pan/pinch, trace, a table of values and zero/min/max/intersection tools. Statistics results can be sent here with **Open in Graph tab**.
- **Matrices:** named matrices [A]–[J] (like a TI-84) with a grid editor up to 10×10, and pages for Arithmetic, Row reduce (REF, RREF and single row operations), Systems (solve Ax = b, including typed equations such as `2x + y = 5`), Properties (det, rank, inverse, null/column/row space), Eigen (eigenvalues, eigenvectors, characteristic polynomial) and Vectors. Answers are exact fractions when the entries are fractions. Every function can also be typed, for example `rref([A])`, `[A]*[B]` or `[A]⁻¹`. On every tab, `*`, `/` and `^` use the matrix rules for matrices and still work item by item for lists `{…}`.
- **?** opens the help, which lists every function with an example. **⚙** has the settings: angle mode, number format, fractions, quartile method, theme and random seed. **⏱** shows the history.
- Work is saved in the browser on that device, so a reload during a test doesn't lose lists or history.

## Putting it online with GitHub Pages

1. On GitHub, open the repository's **Settings → Pages**.
2. Under **Build and deployment**, choose **Deploy from a branch**, then branch **main** and folder **/ (root)**, and click **Save**.
3. After a minute the page is live at `https://<your-user-name>.github.io/testmode-calculator/`.

## For developers

```
index.html              page shell (loads vendor/math.js, then js/boot.js)
css/app.css             all styles (phone and laptop layouts, light/dark)
vendor/math.js          math.js 15.3.0 (Apache-2.0), the expression parser
js/main.js              start-up: top bar, tabs, Settings/History/Help panels
js/core/                shared core used by every tab
  core.js               state, lists, history, graph service, events, saving
  engine.js             expression engine (calculator syntax → math.js)
  format.js, pretty.js  number formatting and textbook-style display
  storage.js            saves to localStorage
  testmode.js           test-mode policy (which tabs/features are allowed)
  monitor.js            page-presence events, sent to the instructor page once a student joins a class
js/math/                pure math, no screen code (tested); linalg.js is the matrix math
js/graph/view.js        canvas graph engine (used by Graph and Statistics)
js/tabs/registry.js     the list of tabs
js/tabs/<tab>/index.js  one folder per tab
tests/                  automated checks of the math
```

Run the tests with `npm test` (Node 20 or newer, no packages needed). They compare results with values from R, the TI-84 and textbook examples, and check the expression engine (lists item by item, matrices with the matrix rules).

To try the app locally, serve the folder with any static file server, for example `python3 -m http.server`, and open `http://localhost:8000`.

### Adding a tab

Create `js/tabs/<name>/index.js` that exports an object with this shape, then add one line to `js/tabs/registry.js`:

```js
export default {
  id: "linear-algebra",
  label: "Matrices",
  icon: "▦",
  functions: [ /* { name, args, help, example, category, fn } added to the shared engine */ ],
  testModeFlags: ["rref"],        // features an instructor can lock
  render(container, core) { /* build the UI; use core.lists, core.engine, core.graph, core.history */ },
  onShow() {},                    // optional: called when the tab is shown
  saveState() { return {}; },     // optional: saved with the rest of the app state
  loadState(state) {},
};
```

Tabs never reach into each other. They talk through `core`. For example, Regression calls `core.graph.addFunction(...)` to put ŷ on the Graph tab.

## Classroom monitoring (instructor page)

- **Instructor page:** `https://<your-user-name>.github.io/testmode-calculator/instructor/`. Any teacher signs in with their own Google account, makes a class code (one per class or per test), and sees a tile for each student: **green** = on the calculator, **red** = left it (switched apps or tabs, clicked outside the window, or closed it), **yellow** = lost contact (Wi-Fi or the device went to sleep), **purple** = screen off (the phone or computer was locked; this does not count as leaving), **gray** = left the class. While a student is in a class, the calculator keeps their screen from turning off by itself (Safari on iPhone and iPad with iOS 16.4 or newer, Chrome, Edge, Samsung Internet and Firefox 126 or newer; it costs a little battery). A phone where that did not work shows a **screen can sleep** badge, so a red tile there may just be the screen timing out. Tap a tile for that student's timeline. Browsers report switching apps and turning the screen off the same way, so **Screen off** only appears where the browser can say the screen locked: Chrome and Edge (Android, Chromebook, Windows, Mac) and Samsung Internet, after the student allows "know when you're actively using this device" when they join. On iPhone, iPad, Safari and Firefox a screen that turns off still shows red; if the student had not tapped for 15 seconds and the keep-the-screen-on lock was not working, the tile says "Left, or screen timed out" instead of "Left the calculator". **Calculator settings** turns tabs and features off for everyone in the class. **Show code on screen** shows the code large for a projector.
- **Students:** tap **Join class** at the top of the calculator and type the code and their name, or open the student link (`…/testmode-calculator/?class=CODE`). A reload keeps them in the class. On a laptop the page asks for full screen when they join, and the instructor sees "not full screen" on the tile if they leave it.
- **Who sees what:** there is no list of allowed teachers. Each teacher sees only the classes they made. Students can only write their own status and read their class's calculator settings; they cannot see the class, its name or other students, even if they open the instructor page. Calculations are never sent.

### Firebase setup (once)

The page uses the Firebase project in `js/firebase/config.js` (those values are public by design; the security rules protect the data).

1. In the [Firebase console](https://console.firebase.google.com/), open the project, then **Build → Authentication → Sign-in method**. Make sure **Google** is enabled, then click **Add new provider → Anonymous → Enable → Save** (students sign in anonymously, behind the scenes).
2. Still in Authentication, open **Settings → Authorized domains** and check that `<your-user-name>.github.io` is listed.
3. Open **Build → Realtime Database → Rules**, replace everything in the editor with the contents of [`database.rules.json`](database.rules.json), and click **Publish**.

### For developers: how monitoring works

```
js/firebase/config.js     Firebase settings, join-code format, timings
js/firebase/student.js    Join class button and panel, the reporter for js/core/monitor.js, class policy
instructor/               the instructor page (index.html, instructor.js, instructor.css)
vendor/firebase.js        Firebase JS SDK (app, auth, database) bundled from tools/firebase-entry.js
database.rules.json       Realtime Database security rules
tools/rules.test.mjs      checks the rules against the Firebase emulator
```

Database layout: `classes/{code}` = `{ owner, name, createdAt, policy: { tabs, features } }`; `students/{code}/{uid}` = one student's current status (state `on`/`away`/`closed`; `away` with reason `screen off` means the screen locked and is not counted as leaving, `lastSeen` heartbeat every 5 s, `leftCount`, `awayMs`, `fullscreen`, `connected`, `awake` = the screen is kept on); `events/{code}/{uid}/{id}` = that student's timeline. Firebase is only loaded when a student joins a class, so the calculator still starts offline.

The policy a teacher sets is applied with `core.policy.apply(...)`. Locking a tab hides it; the Matrices tab (id `linear-algebra`) adds the features `rref`, `solve`, `inverse`, `det` and `eigen` (single row operations stay on when `rref` is locked). Typed functions from a locked tab or feature refuse to run.

To try everything locally with the Firebase emulators (needs Java): run `npx firebase emulators:start --only auth,database`, serve the folder, and open `http://localhost:8000/?emulator` and `http://localhost:8000/instructor/?emulator`. Rules checks: see the comment at the top of `tools/rules.test.mjs`.
