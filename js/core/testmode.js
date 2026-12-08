// Test-mode policy: which tabs and features are allowed during an exam.
//
// Right now everything is allowed and the policy only comes from this file.
// Later, the instructor dashboard (Firebase) will send a policy for each exam;
// call `core.policy.apply(policyFromServer)` and the whole app updates.
//
// Policy shape:
// {
//   tabs:     { scientific: true, statistics: true, graph: true },
//   features: { csvImport: true, plots: true, tests: true, ... }
// }
// A tab lists the features it can lock in its `testModeFlags` (see tabs/registry.js).

export const DEFAULT_POLICY = {
  name: "Practice (everything on)",
  tabs: {},      // missing = allowed
  features: {},  // missing = allowed
};

export class Policy {
  constructor(core) {
    this.core = core;
    this.current = { ...DEFAULT_POLICY };
  }
  /** Replace the policy (for example with one received from the instructor). */
  apply(policy) {
    this.current = { ...DEFAULT_POLICY, ...policy };
    this.core.emit("policy", this.current);
  }
  tabAllowed(tabId) { return this.current.tabs?.[tabId] !== false; }
  featureAllowed(flag) { return !flag || this.current.features?.[flag] !== false; }
  allows(tabId, flag) { return this.tabAllowed(tabId) && this.featureAllowed(flag); }
}
