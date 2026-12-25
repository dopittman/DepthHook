## Engineering ownership

The main Codex thread owns the current milestone. Establish the observable acceptance criteria and use the repository's build and test instructions. Work through implementation, integration and verification within the user's scope. Handle small, single-owner changes directly.

Delegate to subagents when a specialist can answer a bounded question or complete a distinct change while another owner makes progress. Use the built-in explorer for discovery and worker for general implementation. Use ui_engineer, firmware_engineer, gameplay_engineer or verifier when their expertise fits. Only the main thread assigns new agents. Start with one specialist and use a second when the work can proceed independently.

Give each specialist the goal, relevant paths or symbols, write ownership, constraints and a check that demonstrates completion. Start a fresh context with this brief when supported. Establish shared interfaces before parallel edits. Assign one writer per file, including shared build definitions and generated files. Keep an unresolved dependency with its owner and continue other work.

Choose reasoning effort for the assignment using levels supported by the selected model. Use low for targeted lookups, medium for routine implementation and high for ambiguous failures, timing or concurrency analysis, or decisions expensive to reverse. If an attempt fails, narrow the unanswered question with the evidence already collected before assigning higher effort. Reuse the existing specialist thread for follow-ups at the same effort. End completed assignments.

Specialists may send each other focused questions when peer messaging is available. Include the main thread on answers that change an interface, scope or acceptance criterion. Otherwise relay the exchange through the main thread. Check the repo and existing decisions before asking the user. The main thread settles reversible engineering choices and asks the user about consequential product tradeoffs or missing facts only they can supply. Give the options, recommendation and what can continue while waiting. Route their answer back to every affected specialist.

Return a short handoff with the result, changed paths or evidence, checks actually run and remaining blockers. The main thread verifies the combined change against the acceptance criteria. For work spanning sessions, update the existing project issue or local milestone note with accepted decisions, current owner, next action and outstanding checks. Use only destinations authorized for updates.

## Current design and assignments

Use `Docs/GRAVEHOOK_Game_Design_Document_v1.1.md` and `Docs/GRAVEHOOK_Development_Plan_v1.1.md`. The code audit is in `Docs/Mechanics_Migration.md`. Log autonomous project choices in `AgentDecisions.md` and proceed. The primary owns these shared records and milestone gates. Gameplay owns deterministic steering, obstacles and chain geometry. UI/renderer owners consume world-space snapshots and emit tick-stamped commands. Verify independently at 30 and 60 fps and on portrait input. Keep human playtest evidence separate from automated checks.

## Build and verification

Use the repository root with package.json. Install Node.js 22+, run `npm ci` and `npx playwright install chromium` on a fresh checkout.

- `npm start` builds and serves the Phaser cavern dive at http://127.0.0.1:4173/.
- `npm run build` compiles TypeScript, checks replay fixtures and packages the site in dist/.
- `npm test` runs the domain and profile tests. `npm run replay` checks the steering recordings at 30 and 60 fps.
- `npm run check` verifies the integrated browser dive, checkpoint store and banked workshop journey. Chromium and local loopback are required.
- `npm run check:cast` runs the historical cast practice and renderer comparison. The shared-map survey is at `/` and rewardless dive practice is at `/?mode=practice`. Use Git tag `p2.4-cast-and-reel` to reproduce the exact migration baseline. Preserve the two P2.4 saves under `Docs/Fixtures/` as S5 migration fixtures.

The current engine pins Phaser 4.3.0 and Rapier 2D 0.21.0. Package both locally for the browser; Node replay loads the same Rapier package. Keep movement at the domain’s 30 Hz step, send renderer-only water/chain motion through the reduced-motion path, and dispatch trace playback by its recorded version.

## Historical cast checkpoints

The first contact checkpoint is fixture verge-first-cast v1, seed 42, cast on tick 1 toward (180, 500). Both scene and replay must latch wisp-shallow at tick 12 and return identical terminal snapshots. src/domain.ts owns contact selection. src/run.ts consumes elapsed time at 30 simulation ticks/second. src/scene.ts reads snapshots and emits world-space commands. The development plan records the milestone, outstanding checks and next owner.

P0.2 adds a renderer selector and direct routes `/?renderer=pixi` and `/?renderer=phaser`. Phaser 3.90.0 is the default for the next iteration. The full check covers both engines, input cancellation, manual casts, rendered contact and resize. After building, run `node scripts/measure.mjs` for the desktop load comparison. The P0.2 handoff in the development plan records the accepted iPhone results.

For P0.3 the build validates the versioned replay registry in `src/fixture.ts`. The headless CLI replays every recording at 30 and 60 fps. `npm run check` also drives the real Phaser replay control on both synthetic browser schedules. For UI work, use the `Snapshot` type from `src/domain.ts` and each recording’s `expectedEvents` as examples of the event history returned by `createRun().events()`.

The P1.1 reel recording is `verge-first-reel`. Use Replay reel or hold the reel control after a latch. The browser gate compares full snapshots for every rendered frame at 30 and 60 fps, then replays live keyboard and touch-cancel input headlessly.

The P1 practice gate also drives Chain-Eater through break and haul, checks Shardback armor and compares exported traces to headless playback. `npm run check` includes this gate. Set `GRAVEHOOK_TRACE_DIR` to keep its JSON downloads. For a same-Wi-Fi phone session, set `GRAVEHOOK_HOST` to the Mac's Wi-Fi IP before starting the server. The development plan records the human P1.4 gate.

P2.1 runs at `/?mode=contract` and shares the existing shaft and controls. Contract saves are local to the current browser origin. `npm run check` includes the real IndexedDB recovery and end-to-end contract gates, using isolated browser contexts.

## Campaign candidate

Use `npm run economy` for reproducible seeded cohorts. `npm run check` now also runs the workshop, field kit, regional campaign, endgame and short-demo gates. Run `node scripts/current-trial.mjs` for the isolated current experiment and `node scripts/performance-check.mjs` for the desktop/portrait budget. Use `npm run package:mac` for the offline WKWebView host and per-build archive. The demo is at `/demo.html` and uses its own save. Current build and recovery instructions are in `Docs/Release_candidate.md`. Physical playtest and tuning are deferred by the developer.
