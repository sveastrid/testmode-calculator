# Test-mode calculator

A student calculator for classroom tests, with **Scientific**, **Statistics**, **Graph** and **Matrices** tabs. It is a plain static web page, so it can be hosted for free on GitHub Pages and works on phones and laptops. Nothing needs to be installed or built.

The instructor dashboard and the "student left the page" alerts (Firebase) are **not** part of this version, but the app is ready for them (see *Adding Firebase later*).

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
  monitor.js            page-presence events, ready for the dashboard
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

### Adding Firebase later

- **Test-mode policy:** when the dashboard sends an exam policy, call `core.policy.apply({ tabs: { graph: false }, features: { csvImport: false } })`. The Matrices tab (id `linear-algebra`) adds the features `rref`, `solve`, `inverse`, `det` and `eigen`; single row operations stay on when `rref` is locked. Hidden tabs and locked features update immediately. Typed functions from a locked tab or feature refuse to run.
- **Presence alerts:** `js/core/monitor.js` already listens for `visibilitychange`, `blur`/`focus`, `fullscreenchange` and `pagehide`, and runs a 5-second heartbeat. Write a reporter object with `send(event)` and `heartbeat()` that writes to the Realtime Database, then pass it to `startMonitor(core, reporter)` in `js/main.js`.
