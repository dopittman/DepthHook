# Gravehook development plan

**Product baseline:** [Game Design Document v1.1](GRAVEHOOK_Game_Design_Document_v1.1.md). **Plan revised:** 2026-12-22, from the plan written against GDD v1.0. **Status:** P2.4 is tagged. The developer accepted the revised steering feel and S5–S7 connect the Verge to saved survey rewards, the Bell, chain reach and lantern light. **Current milestone:** The local base-game candidate is implemented through the Veil, including workshop progression, mastered routes, endgame modifiers and the short demo. Build 0.1.0-e2a0216c5ea0 includes the articulated underwater chain and eight-direction swimming creatures and is packaged for Apple Silicon Macs and served by the local browser build. The developer requested that human playtests and tuning follow development. S8 first-time navigation sessions remain deferred. Device-specific S4 observations and physical scrolling measurements are still open. **Owner:** primary agent, with the developer as product owner. This document can serve as the local milestone note until the project has an issue tracker.

The first investment decision came when the developer hauled a creature, understood why the chain nearly broke, and chose to cast again. P1.4 records it. The second comes at the end of phase S, when someone steers down, drags a catch home along the way they came, and chooses to dive again by a different route. The third comes when that same encounter plays differently after changing the rig. Spend on regions, monsters and the long loot chase after all three decisions. The base product is a premium, solo, offline-capable PC game with a complete progression arc. Build the first playable in a browser and use a real portrait phone throughout development. Treat a native mobile edition as a subsequent product decision.

## What changed in this revision

GDD v1.1 changes how the player reaches a target, how a catch comes home and how the player returns to deep areas. On 2026-12-22 the developer approved every item GDD v1.1 had proposed, so everything in this table is **DECIDED**. Steering comes first, before more loot or creatures, because the rest is built on it.

Decided means build it. It does not mean proven, so the gates at S4, S8 and P4 still apply. If a gate shows that a decision does not work, the primary brings the evidence to the developer, who can change it.

| DECIDED | GDD section | First built in | Completed in |
|---|---|---|---|
| Steer the hook through connected caverns | 4.1, 4.2 | S1, S3 | P5 |
| Drag the catch home along the chain's route | 4.2, 4.3 | S2 | S5 |
| Contracts happen inside the shared map | 3.1, 5.1 | S5 | P5.2 |
| Failing costs only the catch on the hook | 4.7 | S5 | S5 |
| Ride down in the Bell to moorings already reached, with the chain running from the Bell | 4.7 | S6 | P5.2 |
| Chain length and lantern light limit a dive | 4.7 | S7 | S7 |
| Each part of the rig matters on the way down, in the encounter and on the way up | 6.1, 7.4 | P3.1 | P5.3 |
| Seven encounter types | 5.2 | P3.2, four types | P5 |
| Fixed landmarks, with the caverns between them reshuffled | 4.1 | P3.2 | P5 |
| Overlapping unlock tracks and the first ten dives | 7.6, 11 | P3.4 | P5.3 |
| A town of rescued people, who can receive the catch | 2.3, 7.5 | P3.7, three people | P5 |
| Boss tools, named creatures and dead haulers' rigs | 6.5 | P3.8 | P5.3 |
| Something holds the other end of the chain | 2.4 | P5.1 | P6.1 |
| One persistent map that expansions attach to | 12.2 | P5.2, sealed passages | P9 |
| The Lantern slot replaces Bait/Lure | 6.1 | P5.3 | P5.3 |
| The Abyssal Chart is the real explored map | 9 | S3, simple map | P6.1 |

Phase and ticket numbers from the earlier plan keep their meaning, so commits, tests and handoff records still match. The new phase is called **S** and sits between P2 and P3. New slice tickets are P3.7 and P3.8.

**Still open.** When the ride unlocks, whether a short lunge finishes the latch, and the final names for the Bell, the town and its people. The table near the end of this plan says when each needs an answer.

### What happens to the work already built

This table comes from the handoff records at the end of this plan. The code was not reviewed for this revision, so P2.4 should confirm it.

| Built so far | Now | Reason |
|---|---|---|
| Fixed-step runner, recorded inputs, seeded randomness, content checks (P0.3) | Keep | Steering uses the same command stream and the same replay checks |
| Phaser default with PixiJS selectable (P0.2) | Keep Phaser. Leave PixiJS on the P2.4 baseline | The comparison used one still shaft. Drawing scrolling caverns in two engines doubles the renderer work |
| Aim, cast and miss (P1.1, P1.2) | Replace with steering | DECIDED |
| Target selector (P1.2) | Rework | It becomes the accessible option that guides the hook to a visible target |
| Tension, wear, resistance and finish rules (P1.1) | Keep and retune | Distance is now measured along the chain's route |
| Wisp, Gutfin, Shardback and Chain-Eater (P1.3) | Keep their behavior on the line | Each also needs a place in the caverns and a way to approach it |
| Six practice parts (P1.3) | Keep and retune | Reel speed and strain now apply to a longer haul with corners |
| Three hunts in a fixed order (P2.1) | Rework into a dive | The player finds targets in any order. Transactions, retries and backups stay |
| Rewards, items, equipment, workshop and reward inspector (P2.2, P2.3) | Keep | A dive replaces the hunt between these screens |
| P1.4 playtest result | Still valid for tension and release | It says nothing about steering, so S4 and S8 test that separately |

## Milestone map

| Phase | Playable result or decision | Dependency | Primary's gate evidence |
|---|---|---|---|
| P0 · Project foundation | A repeatable build with a headless domain and a visible browser scene | GDD and team starter | Fresh checkout/build, smoke test, replay fixture, device matrix |
| P1 · Extraction toy (passed) | Cast, latch, relieve strain and haul a creature with a stationary rig | P0 | Repeated voluntary play with minimal loot, input and simulation checks |
| P2 · Banked contract (baseline accepted) | Start a contract, earn a part, equip it, return stronger, close and reopen | P1 feel gate | Persistent player journey including interrupted writes, failure and repeat |
| S · Steering and travel (new) | Steer down through connected caverns, drag the catch home along the route, then ride down to a depth already reached | P2.4 baseline | Deterministic steering and chain route, developer feel check, fresh players choosing a second dive |
| P3 · Full vertical slice | A 30–60 minute Fractured Verge region with a boss, builds and a chase | S | Content inventory, 10–15 minute observed route, three viable builds |
| P4 · Validation and production decision | A tested slice, costed content plan and desktop packaging proof | P3 | Recorded playtests, measured asset throughput and go/rework/rescope decision |
| P5 · Base campaign alpha | Progress from the Verge through Hollow Depths and Ossuary on one connected map, with rides to reached depths, checkpoints and full workshop progression | P4 go | New-profile campaign playthrough and measured content batches |
| P6 · Endgame and feature completion | Mastered farming, offline claim, Abyssal Chart and Veil pinnacle | P5 systems and campaign unlocks | Frontier-to-pinnacle run, repeatable chase and interrupted-job checks |
| P7 · Content lock and beta | Complete, accessible, balanced base game on supported PC hardware | P6 | External start-to-finish testing, performance and save-upgrade evidence |
| P8 · Steam release and stabilization | Customer can install, finish, update and recover the shipped game offline | P7 + approved store/build | Launch checklist, known issues, support owner and rehearsed hotfix |
| P9 · Optional expansion and ports | A compatible update or a validated portrait edition | Stable base game and funded decision | Existing-save regression, measured new mechanic or device-specific gains |

Phases are dependency boundaries. A session can end at any verified ticket. For example, camera and rendering work in S3 can start from recorded S1 events while gameplay finishes the chain route, and clearance and real gameplay capture can start well before release. Keep one active integration milestone. Reopen its gate when a later change invalidates its evidence.

## Primary agent's operating procedure

The [team starter](../codex-team/README.md) and [ownership rules](../codex-team/AGENTS.md) live under `codex-team/`. P0 set up the game source, root agent configuration, build commands and Git repository. When this revision is adopted, point the root `AGENTS.md` at GDD v1.1 and this plan.

- **Primary** owns scope, interfaces, integration, shared files, build instructions and milestone acceptance. Use one specialist first, with a second only for independent work. The starter config caps concurrent specialists at two. Only the primary assigns work; the developer decides material changes in game identity, platform, spending or launch scope.
- **Gameplay engineer** owns simulation, encounters, progression rules and game-specific engine integration. **UI engineer** owns responsive controls, menus and feedback against an agreed command/event contract. **Worker** can take bounded storage, tooling, renderer, platform or content work. **Explorer** answers a specific discovery question. **Verifier** independently reproduces the acceptance path on the integrated build and ordinarily has read-only ownership. The firmware role has no planned assignment for this software project.
- Asset authorship, audio, editing, playtest recruitment, store ownership and customer support need explicit owners. Initially the developer directs creative work and handles account/publishing decisions; the primary organizes briefs, asset intake, builds and evidence. Record any outsourced scope, rights, budget and approval before commissioning.
- Before parallel writing, the primary publishes input/output types, fixture, file ownership and how to run the slice being touched. A shared schema, asset manifest, dependency lockfile or scene gets one writer. Specialists propose interface changes to the primary; affected owners receive the same revised contract. Integrate in dependency order and re-run the combined path.
- A ticket brief contains **ID, player-visible outcome, dependencies, GDD section, owned paths, allowed interfaces, fixture, acceptance steps and evidence to return**. A specialist who finds that a ticket depends on something still open returns it to the primary instead of choosing. A handoff names the build/revision, changes, actual checks and results, device or seed, any missing verification, and next owner. Assign failures to the owner of the failed invariant. Keep the failing input or save as a regression fixture.
- At session end record the last accepted ticket, current build, one-command run/check instructions, exact resume step, outstanding human checks and decision owners. Start the next session by reproducing that checkpoint. A screenshot establishes appearance; a seed trace establishes rules; a playtest establishes comprehension. Record which evidence each claim rests on.
- For a consequential choice, the primary sends the developer a short question with options, recommendation, evidence and the milestone it affects. When a project Dot is connected, give it the project/task reference and use it for blockers, playable builds and decision relays. Record its answer in the project before unblocking dependent work. The current project thread can carry the same messages.

## Engineering contracts

P0 to P2 settled the first version of these contracts. Phase S extends them for steering, caverns and the chain's route. Use the GDD §14 stack: deterministic TypeScript domain, React UI and a replaceable 2D renderer, with Phaser as the default since P0.2. Keep the architecture small enough to run one dive without a browser.

| Owner boundary | Contract and first proof |
|---|---|
| Domain | Logical world coordinates; fixed step in the 20–30 Hz range with interpolated render. Seeded gameplay RNG separate from cosmetic RNG. Stable tie-breaking for collisions and event ordering. Same content version, seed and tick-stamped commands produce the same terminal state at 30 and 60 render fps. From S, the domain also owns cavern shapes, hook movement and the chain's route, which is a line that bends at rock corners. The chain's origin is a value on the dive, so the same code serves a chain from the town or from the Bell at a mooring. |
| Application | Own title/profile → town → map/contracts → loadout → choose start → dive → results → town. The P2.3 workshop fills the town's place until P3.7. The dive holds steer, approach, latch and haul, and ends when the player surfaces or stops. Commands for steer, reel start/stop, swing, release, utility, pause, abort, equip and claim validate state before mutation. Commands for choosing a mooring and dimming the lantern arrive with S6 and S7. Views receive selectors and events such as latched, snagged, surge telegraphed, wear changed, mooring reached, hauled and reward committed. A paused Gear view is read-only during a latch. |
| Content | Versioned definitions with stable IDs for parts, affixes, effects, behaviors, creatures, contracts, objectives, pools and modifiers. Definitions differ from instances. From S, regions, caverns, landmarks and moorings are content too. Validate references, tag/slot compatibility, ranges, weights, phases, exclusivity and proc limits at build time, and check that every landmark can be reached. Keep reviewed effect operations in code and compose them through data. |
| Presentation | Transform pointer locations into playfield coordinates once; reject out-of-field input. The camera follows the hook, and the way home always stays readable. Scene draws the caverns, hook, chain along its route, targets, telegraph and breach from snapshots/events, and adds sway for looks only. UI translates mouse, touch and keyboard into the same commands. Animation finish callbacks never award loot. |
| Persistence/platform | Inject clock and storage. Separate profile schema version from content version. Profile includes rig instance references, inventory/overflow, progression, settings and the active dive checkpoint. Store seed, chain origin, attempt/target IDs, captured IDs and transaction IDs with the dive. Store explored map and opened moorings on the profile, apart from the dive. Town residents and relationships join the profile only with P3.7. An atomic commit covers reward, XP, discovery and objective progress. Storage adapters report success/failure to the application. Make PC packaging, mobile lifecycle and optional host services replaceable. |

**Capture rules to encode as fixtures.** Update in the order input → steering and cavern collision → chain route → behavior/tension → resistance damage → secondary effects/phases → terminal outcome → transaction. The hook latches the first eligible target it touches. Show deflect/weak-point reason. Hold reels the catch back along the chain's route and reduces resistance with mass-dependent pull; release cools tension and may surrender distance. Distance means length left along the route. Ordinary resistance stays depleted. Use GDD §4.4 starting values in a tuning fixture. Require both zero resistance and arrival at the chain's origin; show “Resistance remains” at the boundary. A catch wider than a gap slows and adds strain, and swinging it clears corners. No catch may be stuck for good, and manual release always works. Critical tension creates a stress event; break requires depleted integrity. Proposed same-tick ruling awards the haul only if both conditions were met before failure. Specify tie ordering and test it before balance work.

**Economy and lifecycle rules.** Assign a new attempt ID to a true repeat, reuse the unresolved attempt's recorded seed after interruption, and replay a committed transaction as a no-op. Persist the last good save. Save an opened mooring and newly explored map when the player reaches them, so a failed dive keeps them. If a write fails, preserve the recoverable state and offer retry before declaring the capture banked. Pause freezes strain, creature AI, cooldowns and clocks. Retreat releases the current target and preserves every earlier haul. Initial resume returns to the last banked capture and explains that the interrupted attempt restarts. Test closing while steering, during breach, reward display, crafting and contract completion. Also check stale/out-of-order writes or overlapping browser sessions cannot mint items or overwrite newer progress.

**Effects and budgets.** Define trigger → condition → eligible target selector → operation → magnitude → per-root and cooldown bounds. Resolve armor, additive and explicit multiplicative modifiers, crit, resistances, statuses and phase changes in one place. A periodic status counts as a hit only when explicitly defined. Begin spectral tests with four concurrent child hooks, four generations and 64 events per root as trial caps. Children have their own target, attempt and reduced payload; only an actual haul earns their reward. Reject a second latch on an occupied target. Profile worst-case crowds, particles and floating text separately from domain work. Cap the number of points in the chain's route and record the longest route seen in tests.

## P0 · Project foundation

1. **P0.1 — establish the working root (primary).** Put the game under version control, promote or merge the starter's root guidance and hidden role configuration, and document project-specific run/build/check commands as they become real. Verify role discovery in a fresh project thread. Write down the milestone, contact point, available test devices and next unresolved decision. Done when a second session can locate the same project, run the baseline and return a verifier handoff.
2. **P0.2 — renderer and input spike (worker; UI reviews).** Compare viable PixiJS/Phaser-style options on the same tiny shaft, rope, moving sprite, resize and pointer-cancel path. Measure desktop and actual portrait-phone behavior, bundle/load and developer effort. Record chosen stack, versions, selection reason and device gaps. Use primitive art. Desktop wrapper selection can wait until P4.
3. **P0.3 — runnable skeleton (primary + gameplay).** Set up domain, content, application, renderer/UI and platform boundaries; small fixture registry, schema check, browser build and headless test commands. Record a seed + command stream; play it at two render schedules. Acceptance is the same contact tick/target and resulting state. Give UI the read model and an event fixture before P1 parallel work.

## P1 · Extraction toy — prove the repeated action (GDD §§3–5, 10, 13)

**Complete.** These tickets are kept as written for GDD v1.0, because the build and its fixtures match them. Phase S replaces aiming and casting. The tension, wear and creature behavior carry on.

| Ticket and owner | Work | Completion check |
|---|---|---|
| P1.1 Gameplay · P0.3 | Implement ready, aim, cast, miss/deflect, latch, reel/relieve, haul, escape/break/abort and recovery. Add range, penetration, distance, mass, resistance, safe tension and durability. Start compact, with full durability per new capture. | Replay normal, short cast, grazing hit, surface-with-resistance, break-at-finish, miss and abort fixtures. No free tension reset from tapping, lost equipped chain or reward on failure. |
| P1.2 UI + renderer owner · command/event contract | Build desktop and 390×844 portrait controls. Aim/release or tap-select then Cast; Space or accessible toggle; target cycle, Esc; clear hold/aim on cancel, blur or suspend. Interpolate slack/taut chain, spool speed, lunge recoil, motor strain, release clank, warning ticks and breach. | One thumb can play from ready through haul. Keyboard can complete the same path. Resize preserves aim; menu can scroll; dragging outside never fires a surprise cast. Muted and reduced-motion modes still convey surge and break. |
| P1.3 Gameplay · P1.1 | One rig/chain, three distinct targets and one placeholder boss. Suggested Wisp for drift, Gutfin for telegraphed surge, Shardback for armor; two-phase Chain-Eater for bite/wear. Six swappable test parts expose changes to pull, penetration or safe strain. | Observe different decisions for each threat and a recoverable mistake. Complete the boss with forgiving timing. Compare parts on identical seeds. |
| P1.4 Primary + verifier · integrated toy | Record per-tick tension, wear, distance, resistance, phase and input around failures. Watch repeated captures on phone and desktop before adding a progression incentive. Ask the tester to predict a surge and explain a miss/break. | Save clips/traces and observations. If people just hold continuously or cannot tell when release helps, tune cue, force and recovery, then repeat. Advance when players deliberately relieve strain, recover, and choose another cast for the action itself. |

## P2 · One bankable contract — prove the complete loop (GDD §§3, 5–7, 14)

**P2.1 to P2.4 are complete.** The last cast-and-reel build is tagged below. Rewards, saves and equipment all carry over, so this is the baseline that phase S must not break.

1. **P2.1 Contract state and profile (gameplay + storage worker).** Implement fresh profile, preview, start, objectives, per-capture checkpoint, results and free repeat. Freeze loadout per attempt. Store schema-validated local saves, last-good backup and persistent settings. Run a three-target contract: haul one, break on two, retreat, reload, repeat. The first haul remains exactly once; unresolved work yields nothing. Simulate failed writes, missing definitions and interrupted transitions; recovery explains what was restored.
2. **P2.2 Reward and equipment (gameplay).** Stable item instances reference typed base definitions. Resolve guaranteed specimen/material and XP, weighted base, rarity, legal non-conflicting affixes and eligible unique substitution. Record provenance and rolled values. Include deterministic first useful part and boss token. Equipping moves one instance and changes derived stats. Reopen the reward view and confirm it neither rerolls nor pays again.
3. **P2.3 Player journey (UI).** Join workshop → contract preview → hunt → skippable breach/reward → inspector → compare/equip → next contract. Show modifier tradeoff, failure reason and retained loot. Keep all earned overflow in storage. Run with keyboard and tap-only; verify a tangible change in the second encounter and stop/restart from the workshop.
4. **P2.4 Integrated regression (verifier).** Use an identical seed to compare starter and upgraded rigs and a fresh seed for a true repeat. Exercise pause while latched, safe cancel before switching gear, replay after restart, duplicate transaction and retry after a storage error. Attach the small before/after saves and observed balances to the milestone. Added in this revision: tag the accepted revision as the last cast-and-reel build, keep its saves as migration fixtures for S5, and confirm the table of kept and replaced work above against the code. The iPhone checks still open from P2.2 and P2.3 can be done here or with S4.

## S · Steering and travel — prove the dive (GDD §§3–4, 10.2–10.4, 14, 16)

This phase answers one question: is getting there and bringing it home fun without any new loot? Use plain shapes, the four existing creatures and the existing parts. Build one small region by hand. Reshuffled caverns come later, in P3.2.

The [steering test](https://claude.ai/artifact/CZMJAwwBz77PZk8ADySoZf) shows the intended feel and gives starting numbers (GDD §4.4). Use it as a reference and do not copy its code. It runs at its own 60 Hz step, tightens the chain with unseeded randomness and banks catches that still have resistance. Only scripted players have finished it.

| Ticket and owner | Work | Completion check |
|---|---|---|
| S0 Developer · none | Play the steering test on the Mac and iPhone while P2.4 runs. Note what feels wrong about steering, the drag home and the ride down. | Written notes reach S1 to S3 before their tuning starts. |
| S1 Gameplay · P2.4 | Replace cast with steer commands. Add hook acceleration, cavern collision and latch on touch. Build one region by hand with a fork, a loop, a tight gap and an open room. Place the four existing creatures in it. | The same inputs reach the same state at 30 and 60 fps. The hook never enters rock at top speed. Deflect, grazing touch, escape and abort are recorded again as steering fixtures. The cast fixtures retire with the tagged baseline. |
| S2 Gameplay · S1 | Record the chain's route in the domain. Measure reach and distance along it, and drag the catch back the same way. Add swinging, scraping and snagging by size. Retune tension for a haul with corners, using one length scale. | Across randomized routes, the chain never passes through rock or exceeds its reach, and every catch size gets home or can be let go. The rules for remaining resistance and for a break at the finish still hold. |
| S3 UI + renderer · S1 events | Make the camera follow the hook. Steer by dragging or with arrow keys. Lifting and pressing again starts the reel, and sliding while holding swings the load. Show the way home, chain left, wear and tension. Add a simple map of where the player has been. Turn the target selector into guided travel to a visible target. | One thumb completes a dive at 390×844, and the keyboard completes the same dive. A steering press never starts a reel. Pointer cancel lets the hook drift to a stop. Reduced motion covers the camera. Phaser holds its frame target on the Mac and iPhone while scrolling. |
| S4 Developer + primary · S1–S3 | **Feel check.** The developer dives repeatedly on the Mac and iPhone with no new rewards. Record traces as P1.4 did. | Steering feels good for its own sake, the way home makes sense, and the developer wants another dive. If not, change speed, sightlines and cavern size, then repeat. Do not start S6 until this passes. |
| S5 Gameplay + storage · S2, S4 | Replace the three ordered hunts with one dive record: origin, seed, wear, targets and banked catches. A contract becomes a reason to dive in the shared map, and its targets can be caught in any order. Losing a fight costs only the catch on the hook. Reuse the P2.1 transaction for every catch that gets home. Move existing profiles over with their items, equipment, materials, XP and tokens. Close an unfinished old contract and keep its banked hauls. | Interrupt a dive while steering, latched and banking. Each banked catch pays exactly once, and the dive resumes from the last banked catch. The P2.4 saves open with the same balances. |
| S6 Gameplay + UI · S4, S5 | Add the first mooring. Reaching it by hand opens it, and it can bank a catch, so one dive can hold several. The Bell then rides there at the start of a later dive, and the chain runs from the Bell. For this phase the ride works as soon as the mooring is open, so testers meet it in one sitting. | The ride goes only to open moorings and survives a reload. A haul to the mooring pays once. Caverns past the mooring still need steering, and something worth finding sits off the direct route. |
| S7 Gameplay + UI · S6 | Make chain reach a real limit on exploring. Add a lantern that can be dimmed, runs down and changes what the player meets. A mooring refills light and repairs the chain once per dive. If the chain is bitten through with no catch on it, the dive ends. | Running out of chain or light is always readable before it happens. An empty lantern never ends a dive. Dimming is worth the risk at least once in the test region. |
| S8 Primary + verifier · S5–S7 | **Phase gate.** Watch three to five people who have not seen the game, on a phone and on a desktop. Say nothing while they play. | See below. |

**S8 gate.** GDD §16 names three signs that navigation works. Most players take a different route on their second dive, go back for something they saw but could not reach, and start another dive after the test ends. Record how many did each, with elapsed time, failures, wedged catches and moments of being lost. If steering feels like a chore between fights, offer the ride sooner, shorten the stretches with nothing to do and put finds on side routes, then test with new people. Use the result to settle when the ride unlocks in P3: GDD §4.7 plans it for after the Chain-Eater. The developer subsequently approved starting P3.1 while these sessions are pending.

**What to leave out of S.** Reshuffled caverns, townspeople, new creatures, new items and finished art all wait for P3.

## P3 · Full slice — prove buildcrafting and content production (GDD §§5–11, 13)

Treat counts below as coverage targets. An item only counts when obtainable, inspectable, usable and exercised in a representative encounter.

| Ticket and owner | Deliverable | Acceptance |
|---|---|---|
| P3.1 Gameplay · S | Five slots (hook, chain, winch, core, one relic), one equipped utility; 12 bases, 12 affixes, five rule-changing uniques. Implement physical, lightning and spectral paths using bounded operations. Chain sets reach and winch sets haul speed. Each part also changes the way down and the way up, such as what a hook can smash or slip past. | Titan Hauler uses controlled heavy pulls; Storm Fisher interrupts lunges; Thousand Hooks selects clusters of eligible small prey. Each can clear representative encounters at comparable gear access; show its tradeoff through actions and logs. The three builds also take visibly different routes. |
| P3.2 Gameplay/content worker · effect + encounter fixtures | One Verge region of connected caverns with 5–7 creature/object types, 1–2 elites, Chain-Eater and 1–2 moorings. Quick haul, salvage, elite, boss and no-reward practice. Add first-clear unlocks, target pool preview and visible token redemption path. Build four encounter types. Wrestle is built, and Pry extends the Shardback's armor. Stalk and Chase follow the steering test. Landmarks, moorings, people and bosses stay put, and the caverns between them reshuffle from a seed. | Boss has two readable phases, guaranteed progression and repeatable normal entry. Practice changes mass/behavior and reports time/wear without economy writes. Show a child hit that earns nothing and a child haul that earns exactly once. Each encounter type asks for a different action. Randomized seeds show that every mooring, person and boss can be reached with the chain available at that point, and anything opened or broken stays that way. |
| P3.3 Gameplay + UI · P2.2 | Build 15–20 connected passives over three branches, budget/prerequisite validation, preview/undo/respec and accessible list. Workshop offers salvage + one selected eligible reroll; protect locked/equipped gear, preserve unique rules, confirm spend and show roll range. | Equip and respec into a different play pattern. Invalid spends and bulk salvage preserve balances and protected items; imported/reloaded gear keeps its rolled stats. Compare both rigs in practice. |
| P3.4 UI · P2.3, S3 | Rig schematic, compatible equip by tap/drag, derived stats, inventory locks/filters, glyph + text rarities, bestiary clues and source, map with contract preview, and dive results. Implement brief dismissible/replayable tutorial with Nessa: steer to a Wisp → drag it around one corner → relieve → guaranteed upgrade → second capture → armor/utility → passive → Chain-Eater token. Pace unlocks across several tracks, follow the first ten dives as described below and show the closest unlock on surfacing. | Fresh player reaches a meaningful choice within the first ten minutes as a tuning goal; understands where to seek the next item. Existing player can skip teaching and repeat a contract quickly. When one track pays out, another is at least three-quarters full. |
| P3.5 Renderer/content worker · S8 | Produce a representative finished rig, creature, stretch of cavern and breach treatment. Make an asset brief covering silhouette, idle/latch/surge/haul poses, reusable cavern pieces, region layers, slot overlays, sound and motion alternatives. Time one asset, and one connected stretch of cavern, from brief to tested integration including rework. | Recognizable targets against dark backgrounds, tension visible at phone size, readable main line amid echoes, and passable gaps easy to tell from solid rock. Record source, license, editable master and export settings; measure actual production effort for P4. |
| P3.6 Gameplay · manual mastery established | Trial safe auto-reel/relief on the way home in a cleared contract. Steering stays manual. Show why it released; manual contact overrides immediately. | New frontier and first boss require active play. Compare manual vs assisted time/wear and ask if the player still wants to push deeper. |
| P3.7 UI + gameplay · P3.4 | Turn the workshop into the town scene above the shaft with three people: Nessa, Ree and Odda. Odda is rescued below, and the forge opens with them. After a notable haul, the player chooses who gets the creature. Equipment drops always stay with the player. | Every return changes something in town, including after a failed dive. The choice commits once with the haul, survives a reload and can follow a standing preference for bulk catches. |
| P3.8 Gameplay/content worker · P3.2 | Add one boss tool and one named creature. The Chain-Eater drops the Eater's Jaw, which opens a passage the player has already passed and also works in encounters. The White Eel is seen before it can be caught, and drops its candle. The Lantern slot arrives in P5.3, so in the slice the candle swaps in for the fixed lantern. The counts are a planning assumption, because GDD §13 sets none for the slice. | Ask players what they want next and why. The tool cannot be missed, and nothing required sits behind the named creature. |

**The first ten dives in the slice.** GDD §11 spreads the opening over ten dives, but the slice has one region, four encounter types and three townspeople (GDD §13). So the slice follows dives 1 to 8 and the White Eel from dive 10. Dive 4's Carry encounter, Pell in dive 6, the Auditor in dive 7 and the Hollow Depths in dive 9 wait for P5. Give dives 4, 6 and 7 another reward in the slice, so none of them ends without something new.

**Slice exit build.** Bundle a clean profile, unlockable 30–60 minute session and a reproducible 10–15 minute test route. Record a descend → latch → tense drag home → breach → loot → equip clip in-engine. Preserve the seed, build, changes to §13 targets and unresolved tuning questions for P4.

## P4 · External playtest and production greenlight (GDD §§12–16)

1. **P4.1 Observe 5–10 people across phone and desktop.** Start from a clean save with only the game's own instructions. Have the observer hold back through first steer, latch, release, haul and equip. After the first boss, allow the player to stop freely before inviting them to try another build. Ask what tension meant, what the latest part changed, which target they would hunt next, and which place they would go back to. Record platform/input, elapsed time, failure reason, voluntary repeat, voluntary alternate build, routes taken, times lost and success in a two-minute session. Use consented local records if collecting player data.
2. **P4.2 Score the build.** GDD trial thresholds are ≥80% understanding reel/release without coaching, ≥60% voluntarily repeating after the boss, ≥50% trying a different build, three effective and recognizably different loadouts, and no repeated unintended latches or inaccessible control. Count the three steering signs from the S8 gate again, now with loot in place. Report actual counts as well as percentages, who reached the boss, early exits and device breakdown. Keep post-boss and all-starter denominators visible. Small cohorts guide iteration. If tension is opaque, adjust telegraph and feedback and retest the same question with fresh players. If all three builds play alike, change rules or encounters before authoring more gear. If players enjoy the fights and dislike the trips between them, change the caverns and the ride before adding content.
3. **P4.3 Technical proofs.** Package the slice in a candidate PC host on the intended launch OS. Test offline startup, input, audio, writable user save path, suspend/restart and save carryover across a package update. Choose host and minimum test matrix using the results. After the manual/build gate, trial **one** small current or mimic in a test cavern. Steering and swinging now exist in the base game, so a current is a smaller step than it was in the earlier plan. Verify unchanged old encounters, one-thumb input, registration/removal of the trial content and save compatibility. Park the experiment after documenting the cost and interface changes.
4. **P4.4 Cost the release.** From timed slice work estimate low/likely/high hours per tested creature family, boss, rig overlay, item effect, region kit, connected cavern and landmark, screen and platform pass. Cost the encounter types, townspeople, chase items and reshuffled caverns separately. Approving them all makes the release bigger than the earlier plan, and separate costs let the developer trim one without redoing the estimate. Multiply by remaining batches, add integration, testing, marketing and support time, and divide by the developer's available weekly hours. Record assumptions and review actuals after the first new region. Request a production decision on art/audio sourcing, release OS, budget, scope floor and demo plans. No calendar commitment follows from the GDD's content counts.
5. **Gate decision.** Primary presents the build, evidence, repeated problems and cost range. Developer selects **go**, a bounded **rework and retest**, or a **smaller release scope** with explicitly revised targets. Cut low-value variants, extra uniques, later encounter types, later townspeople or the optional fifth boss before sacrificing the complete campaign, three builds, save safety or readable controls. Record any approved cut and its effect on unlocks, achievements, marketing and tests. If repeated extraction still fails after revision, pause production and revisit the toy.

## P5 · Campaign alpha and repeatable content pipeline (GDD §§2, 5–7, 10–11, 13)

**P5.1 — ship one complete region batch first.** The content worker briefs Hollow Depths around large, thrashing and spectral prey, as a region that joins the Verge on the same map. It has its own caverns, landmarks and moorings. Gameplay implements any reviewed operation and the Mawspawn's telegraphed lunge, stun window and adds. UI integrates silhouettes, warnings, bestiary source and reward preview. Use layered pose sets, shared rig/slot overlays, cavern and parallax kits, pooled VFX, audio cues and lazy-loaded atlases. Integrate narrative through short skippable contracts, discoveries and trophy text for Nessa, Ree, the Auditor and the Deep. Begin the mystery of what holds the other end of the chain. Bring Pell, the Auditor and Wick into the town with their services, and add the Carry and Herd encounters. Sable, the Deep's offerings and Bargain follow with the Ossuary in P5.2. A region batch is done when an appropriately geared profile can unlock it, steer through it, open a mooring, learn the threat, clear its boss, obtain/redeem its signature reward, quit, return and use that reward elsewhere. Compare actual batch effort against P4 before duplicating the pipeline.

**P5.2 — join the campaign.** Build depth gates Verge/Chain-Eater → Hollow Depths/Abyssal Mawspawn → Ossuary/Ossuary Saint → Veil access. Author armor windows, cursed relics and adds in the Ossuary. Implement 1–3 minute contracts near a mooring and optional long dives with safe banking and a choice at each checkpoint. The checkpoints are moorings, and the Bell gains a stronger hull and a crew place in the Hollow Depths, then a hold for catches in the Ossuary. Place two or three sealed passages in the base map for later expansions, written as mysteries. Doing this now avoids redrawing finished caverns later. Preview duration, risk, objectives, loot and any optional Chart cost before entry. Normal bosses stay freely repeatable after unlock. Provide explicit first-clear rewards and a clear next objective; pinnacle completion moves to P6. Exercise new and returning profiles, an abandoned expedition and a five-minute versus extended play session. Confirm that riding to a mooring never skips a first encounter or boss.

**P5.3 — complete workshop progression.** Allocate rank unlocks (40–50 cap hypothesis), mastery, six passive specializations, 6–10 keystones, loadout presets and two utilities. The Lantern becomes the sixth slot, as reusable equipment that decides which creatures appear. Add the remaining boss tools, about a dozen named creatures and the dead haulers' sets, one region at a time. Add the remaining workshop unlocks, quality improvement, affix lock/cost, respec, filters/search, optional previewed auto-salvage, protected overflow and source pinning. Track Scrap, Essence, specimen materials, boss tokens and Charts separately. Reject incompatible slots, invalid affix families, overspend and duplicate item ownership. Check at least one route to each build-enabling effect without a Mythic roll. Base-game corruption display can describe a risk-tagged drop; advanced corruption crafting and feeding belong to later content.

**P5.4 — manage content as a playable inventory.** Use the following ledger at alpha and lock it in beta. The GDD numbers are aspirations; approved changes belong alongside actual counts. Entities have a named owner, distinct behavior/source, asset status, fixture and in-game verification. Add two or three representative definitions, check them, then fill out the family. Test rare branches with fixtures as well as naturally earned drops.

| Category | Full slice | Proposed base release |
|---|---|---|
| Rig and actions | Five slots; steer, hold/release, swing and one utility; dim lantern | Six part families incl. relics and lantern; up to two equipped utilities; assisted steering |
| Bases / affixes / rule-changing uniques | 12 / 12 / 5 | 25–35 / 40–60 / 20–30 |
| Passives | 15–20, three branches | 60–80 across Deep Hauler, Chain Savant, Storm Caller, Spectral Harvester, Treasure Seeker and Rig Operator |
| Creatures or objects / elites / bosses | 5–7 / 1–2 / 1 | 15–20 incl. variants / 5–8 / 4–5; four named bosses anchor the arc |
| World and time | One region of connected caverns with 1–2 moorings; 30–60 min | Three campaign regions on one map plus the Veil; target 10–20 h meaningful first progression and repeatable endgame |
| Riding down | One mooring | Every mooring the player has opened |
| Encounter types | 4: Wrestle, Pry, Stalk, Chase | 7: adds Carry, Herd, Bargain |
| Townspeople | 3: Nessa, Ree, Odda | 8: adds Pell, Wick, the Auditor, Sable, the Deep |
| Chase items | One boss tool and one named creature (planning assumption) | A tool per boss, about a dozen named creatures, the haulers' sets |

**P5 exit.** Verifier plays from a fresh profile through Veil unlock and repeats an earlier depth to pursue a specific useful drop. Report dead ends, required grinding, encounters that hard-lock a build, places a catch gets wedged, stretches players re-steer without wanting to, ambiguous unlocks and missing assets. The primary owns repair of cross-region regressions before endgame tuning.

## P6 · Abyssal Chart, automation and feature completion (GDD §§5, 8–9)

| Ticket | Build | Exercise before accepting |
|---|---|---|
| P6.1 Chart and pinnacle · gameplay + UI | The chart is the map from S3, now with anomalies and modified contracts on the places already explored. Build branching contracts with list view, eligible pools, pinned chase, optional earned Charts, compatible risk/reward modifiers and mastery tiers. Compose Migration, Titanic Presence, Hoard, Brittle Relics or Restless Deep. End in the Hollow Leviathan with phase markers and adds. | Preview the exact risk, enter, checkpoint, resume and collect the correct modified pool. Reject conflicting mods and objectives lacking eligible targets. Clear the pinnacle via different rigs; record completion, give closure to the base story, then return to targeted farming. |
| P6.2 Mastered contracts · gameplay | Extend proven auto-reel to priority target, safe utility thresholds and repeat queue for known mastered standard contracts. Automatic targeting works only in known caverns. Display active rules and stop reason; manual input takes control. A line left at a mooring catches mastered creatures without the player. | Unknowns, first bosses and risky frontier remain active. Test defeat, full overflow, count/material cap, time limit, player stop and override during pull. Previously earned items survive every stop. |
| P6.3 Offline job · storage worker + UI | Snapshot eligible rig, known pool and validated clear rate. Estimate conservative material/XP and optional low-rarity returns; start, stop, preview elapsed/cap and claim. Trial cap 8 h. Suspend the job when frontier play begins. | Short absence, overshoot, rollback, future time, stale save, interrupted claim and repeated claim. At most one payout for elapsed eligible work; no overlap with active frontier, first discovery, boss clear or chase unique. No raw combat ticks while closed. |
| P6.4 Release economy · gameplay + verifier | Run seeded headless cohorts across early, mid and endgame rigs. Compare manual/assisted clear time, wear, break rate, resources and useful items per minute by depth/risk; check distributions of clears to a pinned unique. | Compare natural drops with token redemption (GDD starting point 8–12% boss unique, roughly 12–20 tokens). Compare rides and hand-steered dives too, so neither becomes the only sensible choice. Keep early regions useful, surface bottlenecks, verify low-risk offline rewards and show why active frontier play matters. Validate with player sessions after tuning. |

## P7 · Beta, accessibility and release candidate

- **P7.1 Feature and content lock (primary).** Reconcile ledger to approved scope, test every unlock, source and recipe; finish licensed art, sound, lore and credits. Make one release candidate identifiable by build ID, content manifest and save schema. Track severity, reproduction seed/save, owner and required retest. Fix progression blockers, loss/duplication of rewards, crashes and inaccessible core paths before certification by the primary and product signoff by the developer.
- **P7.2 Independent journey tests (verifier + human players).** Play a fresh campaign end-to-end including the Veil, an accessible slow build, first boss, first ride down, first unique, redemption, respec, overnight return and pinnacle repeat. Check the proposed 10–20 h progression with observed sessions, including stalls and choices. Build upgrade fixtures from earlier supported saves. Run export/import, invalid or newer schema, corrupted primary/last-good recovery, storage full and interrupted migration. Validate imported data before use; preserve an original copy when migrating. Confirm settings, locked gear, overflow, progress and achievements where supported.
- **P7.3 Screen and input pass (UI).** Cover title/continue, town, map/preview, choosing a start, steering, active capture, rewards, dive results, inventory/overflow, Gear/inspector, passives/list, crafting, bestiary, automation, settings and recovery. Test clean/empty, populated, unavailable and error states. Test 390×844 portrait, left/right thumb mirror, physical safe areas and interruptions, large text, 44–48 logical px controls, both desktop steering modes, keyboard-only guided travel/remapping, hold toggle, focus order and menu scrolling. Verify AA text contrast over final art, text/glyph rarity, patterned strain warnings, captioned sound cues, separate volumes, reduced motion/flashes, skip pan and visible danger with audio/haptics off.
- **P7.4 Performance and deterministic load (worker + verifier).** Name minimum PC and representative midrange phone from P4. Capture frame time distribution, peak memory, event/particle counts, loading and background CPU for a crowded spectral fight, a long dive with the longest chain route, full stash and repeated scene transitions. Target smooth 60 fps, acceptable 30 on agreed low-end device; test sustained play/thermal behavior on hardware. Bound targets, route points, rope segments, children and text; reduce cosmetic load independently. Run seeded parity, randomized valid build invariants, invalid registry cases and budget exhaustion after fixes.
- **P7.5 Customer-facing beta (primary + developer).** Distribute a versioned private build, collect feedback with platform/build/repro, triage and retest. Check clean install, offline launch, update over prior build, uninstall/reinstall behavior and recovery on each supported PC OS. Confirm store description, supported features and screenshots agree with the candidate. Gate requires evidence for each supported target; label simulated runs and pending physical checks.

## P8 · Commercial delivery, launch and support (GDD §15)

1. **Before public announcement:** developer confirms title clearance, asset/font/music provenance, third-party notices, supported OS/input, audience, price and whether Early Access makes sense. Verify then-current store requirements, submission lead times and account access as production work. Use observed demo response and production capacity to choose pricing; the GDD's ranges are hypotheses. Gate any public date on remaining tested throughput.
2. **Once the slice is filmable:** capture the actual loop from the descent to equipping the reward, and three distinct builds; prepare store page, capsule assets, copy, trailer and a time-bounded demo or playtest branch with a clear endpoint. Decide whether demo progress carries forward and explain it in-game. Test the published demo package against that decision. The developer approves publication and store actions.
3. **Release candidate:** produce repeatable packaged builds, version stamp, release notes, credits/notices, support contact, settings and export/recovery instructions. Test through the Steam client on a clean profile and existing save, online then offline. Optional achievements/cloud require their own adapter, conflict/retry tests and scope approval. Preserve launchable offline core without external services. Record store review status, depot/build ID, tested branch, supported saves and the release signoff.
4. **Launch and stabilization:** stage candidate and retain previous compatible build; rehearse recovery using copies of updated saves. A binary rollback is safe only with a verified compatible save path; otherwise ship a forward fix or restore a user-approved backup. Developer authorizes release. Primary verifies public install, startup, first banked haul, settings persistence and version. Triage support by severity, collect reproducible evidence, prioritize save loss and progression blockers, ship a tested patch and publish accurate notes. Finish the milestone after the public build and support/recovery path are verified and outstanding issues have owners.

## P9 · Expansion and mobile after a stable base (GDD §§8, 12, 14)

**Content extension recipe.** Start with one player decision, one target, one counterplay cue, one reward identity and one existing build that interacts with it. Register definitions in a versioned manifest and compose reviewed effects/behaviors. Check eligibility, event bounds, input accessibility and charge/reward transactions. If an operation is genuinely new, primary approves its semantics and owner; add deterministic, interaction and migration fixtures before content proliferation. Keep retired IDs resolvable or explicitly migrate them. Test an old profile, a profile with new items, and absence of the optional pack. A content pack can stay small if the new interaction is already complete.

**How an expansion joins the game.** Each expansion is a new region on the same persistent map, with its own caverns, one changed rule, boss and loot. Players enter through a sealed passage reserved in P5.2, partway down, so they do not need to finish the base game first. Its items work everywhere and add options without beating base gear. The developer approved this and had earlier noted that the item rule could change, so keep item eligibility a content setting per region. For each expansion, test an old profile that never enters it, a profile that brings its gear back to the Verge, and a profile where the pack is missing.

**Candidate sequence, flexible in order.** Drowned Kingdom adds visible currents to the steering the base game already has, and uses them to reach optional treasure. Mimic Infestation offers a lower-art alternative with signaled inspect/open/restrain/feed/skip and explicit material cost. The God Below adds staged colossal armor and assisted anchors with banked phase rewards. Parasite Bloom, Clockwork Deep and Astral Abyss remain concepts until a prototype and capacity review. For each update, prototype → observe → cost → produce one integrated batch → verify old builds and saves → release/measure. A substantial paid expansion needs a distinct region/family/endgame proposition. A 16-week seasonal cadence requires demonstrated capacity before a public promise.

**Profiles and continuity.** Eternal keeps progress and can play new mechanics. Optional seasonal fresh starts isolate gear, rank, materials and chart. Account cosmetics, collection, achievements and tutorial flags persist; presets transfer as templates. Before offering a season, implement migration preview, deterministic token conversion, persistent overflow, unique instance IDs and a one-time transfer ledger. Test interruption, retries and duplicate IDs. Archive supported mechanics and earned rewards under current compatible rules; publish availability and migration behavior before the season starts.

**Portrait edition decision.** Maintain the phone browser route throughout. Evaluate commercial mobile after PC stabilization against demand, sustained device performance, safe areas, suspend/restore, text/touch comfort and port/support cost. If funded, assign a mobile host adapter, storage/lifecycle and optional haptics, packaging/store work, device beta, upgrade/recovery and release smoke on each approved OS. Use premium positioning and the same domain fixtures.

## Decisions and first-session handoff

| Latest useful point | Decision and owner | Working assumption or evidence needed |
|---|---|---|
| P0 | Developer supplies capacity, available machines/devices, any fixed deadline, budget and platform constraints | Gate-based plan can start immediately. Record unknowns; reserve human time for physical device testing and external testers. |
| P1 exit (closed) | Primary proposed camera, rope approximation, aim assist, sweet spot, wear reset and surface resolution | The toy used a fixed arena, tap assist, visual rope and per-capture integrity. GDD v1.1 replaces the fixed arena and the cast. |
| S2 and S3 | Primary proposes steering feel, how the chain tightens, wear across a dive, guided travel and whether a short lunge finishes the latch | Generous latch area, no lunge and full integrity at the start of each dive. Record what testers noticed before changing rules. |
| S8 exit | Developer settles when the ride unlocks | GDD §4.7 plans it for after the Chain-Eater. Move it earlier if testers find re-steering a chore. |
| Before P3.7 | Developer picks names for the Bell, the town and its people | "The Bell", "Tether's End", Odda, Pell, Wick and Sable are placeholders. Keep them in content files so a change touches no code. |
| P3/P4 | Developer approves art pipeline, release content floor, automation ceiling, and lantern types | Measured cost per integrated asset; compare auto/manual sessions and targeted-chase time. Keep solo offline/premium identity intact. |
| P4 / before public store materials | Developer selects PC host/launch OS, demo scope, name and publication route | Packaged proof on actual OS, clearance, source inventory, real footage and production forecast. |
| P7/P8 | Developer selects final price, supported hardware, release date and signs off on store release | Release candidate passes P7; documented platform and support coverage. |
| After P8 | Developer selects mobile, season, expansion or maintenance | Stable install base, player feedback, support load and funded capacity. |

The records below are history. They describe the cast-and-reel build as it was accepted, in order, and are unchanged by this revision. The newest entry is last.

### First contact checkpoint · 2026-12-21

**Working root and contact.** Open the local Gravehook repository on branch `main`. The primary owns integration here. Use this project thread to reach the developer for device and product decisions. Root `AGENTS.md` contains the runbook. A fresh read-only Codex CLI thread in the trusted project reported all four promoted roles in the runtime spawn schema.

**Build and replay.** Checkpoint build 0.1.0 uses Node 24.18.0, TypeScript 6.0.3 and Playwright 1.66.1 on macOS arm64. After checkout, install with `npm ci` and `npx playwright install chromium`. Run `npm run check` for the full gate, `npm run replay` for the headless trace, or `npm start` to play. Open the printed address and press **Replay cast**. Clicking or tapping elsewhere in the shaft starts a fresh cast toward that world point.

| Evidence | Observation |
|---|---|
| Recorded input | [verge-first-cast v1](../src/fixture.ts), seed 42, cast on tick 1 from (180, 30) toward (180, 500). Two moving Wisps cross the cast line. |
| Simulation | A 30 Hz [fixed-step run](../src/run.ts) consumes the command stream. At 30 and 60 render fps the full terminal snapshots agree. The first contact is `wisp-shallow` at tick 12, phase `latched`. |
| Browser | The [smoke check](../scripts/browser-check.mjs) operates the live replay button, inspects the contact readout and compares the entire terminal snapshot at 1280×800 and 390×844 in Chromium 161.0.8219.4. |
| Independent verifier | Reproduced the hit from the root runbook. Pressing in the shaft and releasing outside left the scene ready at tick 0 after two animation frames. |
| Domain boundaries | Tests cover a miss at maximum range, contact between tick endpoints, ties resolved by stable target ID, frozen terminal state and snapshot isolation. |

**Next session.** Reproduce this checkpoint with `npm run check`. Gameplay owns the deterministic contact fixture, UI owns the shaft and pointer adapter, and the primary owns the runner and build. The SVG scene is provisional. For P0.2 the next decision is the renderer/input choice after a same-scene comparison and a physical portrait-phone check. The developer supplies the phone and reports touch, resize and cancellation behavior. Only desktop macOS and a portrait browser viewport have been exercised. P1.1 adds reeling, resistance and recovery after the foundation checks.

### P0.2 renderer comparison

**P0.2 closed.** Phaser 3.90.0 with WebGL is the default for the next shaft iteration. The developer favors Phaser for future physics experiments. Hook contact remains owned by the fixed-step domain. PixiJS 8.24.0 remains selectable for comparison. Both use the same shaft, Wisp and hook images, world-space commands, fixed-step runner and simulation. Switching the selector starts a fresh scene and loads only that engine. Pixi can render the retained sprites on demand directly. Phaser additionally requires a scene boot, camera sizing, sleeping its loop and explicitly driving its render lifecycle. These are integration observations for this shaft.

| Renderer | Median navigation to ready | Loaded HTTP body bytes | Vendor bytes, gzip level 9 |
|---|---:|---:|---:|
| PixiJS 8.24.0 | 94.6 ms | 938,033 | 258,450 |
| Phaser 3.90.0 | 116.7 ms | 1,215,480 | 316,203 |

**Method.** Run `npm run build && node scripts/measure.mjs`. Five fresh browser contexts per engine, alternating order, one Chromium 161.0.8219.4 process, macOS arm64, 1280×800, uncompressed loopback HTTP. Timing ends when the snapshot and enabled replay control are available. PixiJS had the smaller payload and faster median startup in this desktop sample. Physics integration effort was outside the benchmark.

**Parity.** Run `npm run check`. Each engine replays verge-first-cast v1 and matches the complete 30/60 fps headless terminal state (seed 42, wisp-shallow, tick 12). The verifier exercised mouse and emulated touch at 1280×800 and 390×844, including a miss, manual hit, outside release, touch cancellation and resize. Composited screenshots check amber pixels on the rope and the selected Wisp’s ring before and after resize.

**Physical phone acceptance.** On comparison build `7ac341e`, the developer manually tested both renderers in Safari on the iPhone 15 Pro Max and reported “PixiJS passed, Phaser passed.” The checklist covered releasing outside at tick 0, replaying the shallow Wisp hit at tick 12, retaining rope and ring alignment through landscape and back to portrait, and tapping for a corner miss followed by a center hit.

**Next owner.** Primary resumes P0.3 by running `npm run check` against the Phaser default and reviewing the existing skeleton against the remaining P0.3 criteria.

### P0.3 runnable skeleton

**Accepted.** The default Phaser scene and the headless application run reached identical terminal snapshots for `verge-first-cast` v1. Both consumed seed 42 and the recorded tick-1 cast toward (180, 500).

| Browser frame schedule | Frames until contact | Simulation tick | Contact |
|---|---:|---:|---|
| 30 fps | 12 | 12 | wisp-shallow |
| 60 fps | 24 | 12 | wisp-shallow |

The browser test starts Phaser, operates the replay button and delivers controlled animation-frame timestamps. It checks intermediate ticks and phases, final hook and target positions, contact, event history, readout and rendered marks. The headless range-miss recording ends at tick 23 at both rates. The existing desktop and portrait input checks also passed.

**UI handoff.** [Snapshot](../src/domain.ts) is the frame read model for the hook, targets, phase and contact. The [application runner](../src/run.ts) returns the ordered event history for the current run. A latch emits one `{ type: 'latched', targetId: 'wisp-shallow', tick: 12 }` event even if the terminal state is drawn again. The [versioned recordings](../src/fixture.ts) provide hit and miss event fixtures. The [browser frame clock](../src/platform.ts) supplies elapsed time to the scene, and both renderers draw from the same snapshot.

**Resume.** From the repository root, run `npm run check` for the build, content validation, unit tests, headless replays and browser gate. Use `npm start` for the scene or `npm run replay` for the recorded inputs, events and final states. Gameplay owns P1.1 next, beginning with the latch-to-reel transition against this baseline.

### P1.1 latch-to-reel checkpoint

**Playable path.** Cast toward the upper Wisp or choose Replay cast. Once latched, hold the reel control with a pointer, Space or Enter. Release to cool tension while retaining distance and resistance progress. Replay reel runs the same interaction from a tick-stamped recording.

**Evidence.** Seed 42, cast on tick 1, latch on 12, start pulling on 15, release on 45. At rest on tick 62 the Wisp has 21 distance, 88 resistance and zero tension. The default Phaser canvas and headless runner matched for every sampled frame (62 frames at 30 fps and 124 at 60 fps), including the contact and reel event history. The P0 cast-only fixture still rests at tick 12. Reproduce with `npm run check`.

### P1 extraction toy · human playtest passed

**Playable build.** Phaser is the default. Select a practice hunt and gear, then aim in the shaft or use the target selector and Cast. Hold the reel control or use tap-to-toggle. Releasing relieves tension, and Esc aborts. A fresh attempt restores chain integrity. The six practice parts are two hooks, two chains and two winches. The Wisp teaches lifting, the Gutfin telegraphs a thrash, the Shardback checks penetration and the Chain-Eater bites the taut line at two tempos. Practice grants no inventory or progression.

**P1.1 acceptance.** The domain requires zero resistance and arrival at the surface for a haul. A finishing tick that also depletes integrity breaks the chain. The registry covers normal haul, grazing hit, short cast, deflection, surface with remaining resistance, break at finish, escape, miss and abort. Headless replays and the original controlled Phaser reel comparison run in `npm run check`.

**P1.2–P1.3 evidence.** Desktop keyboard and emulated touch covered hold, toggle, cancellation, manual aim, abort and recast. Chain shape and color, spool motion, contact rings, labeled warnings, gauges and optional synthesized rig sounds provide feedback. Phaser and Pixi draw the same interpolated positions from the fixed-step run. The practice tests exercise one-part changes on a common seed. The browser verifier confirmed both boss warnings and both active bite phases, Shardback deflection with iron, and latch with the piercing hook. Its uninterrupted boss hold broke at tick 258 and its cue-responsive run hauled at tick 836 with full integrity. Downloaded inputs reproduced complete browser states headlessly.

**P1.4 evidence and gate.** Save cast trace exports the seed, tuning, commands, events and per-tick state locally. An automated real-time keyboard run hauled at tick 835 with 100 integrity. [Desktop clip](Playtests/p1-chain-eater.webm), [matching trace](Playtests/p1-chain-eater.trace.json.gz) and [uninterrupted hold that broke](Playtests/p1-chain-eater-break.trace.json.gz). **P1.4 passed.** On both Mac and iPhone, the developer found the bite warning clear, deliberately released when it appeared, resumed reeling after the bite, and wanted another cast. This satisfies the extraction-toy gate and opens P2.1.

### P2.1 · One bankable contract

**Playable route.** Open Contracts from the shaft, choose a rig and start the Verge survey. Haul a Drift Wisp, a Chain-Eater and a Gutfin in order. Each successful haul banks one specimen and advances the objective in a single IndexedDB transaction. A break leaves the objective available for another attempt. Retreat preserves earlier specimens. Completion and retreat both allow a free repeat with a fresh contract ID and seed.

**Save behavior.** The contract freezes its rig. Reloading an unresolved attempt restores its target, rig and seed and restarts the cast. The profile tracks settings, capture transaction IDs and run history in the current browser origin. Recovery can restore a validated last-good checkpoint. A failed write leaves the previous checkpoint intact and offers retry. An outdated tab must reload before it can save.

**Acceptance.** Run `npm run check`. In Chromium the contract gate interrupts and reloads a cast, fails and retries the Wisp bank, breaks on the second target, retreats, reloads and sees exactly one banked specimen. A free repeat completes all three objectives, leaving four distinct bank entries. The storage gate separately checks concurrent starts, a failed write partway through a transaction, an unknown rig definition, backup recovery and unreadable copies. The physical iPhone pass recorded above covers P1.4.

**Next owner.** Gameplay owns P2.2 rewards and equipment. Extend the haul transaction with materials, XP and stable item instances so the player can inspect a drop, equip it and compare the next encounter.

### P2.2 · Haul rewards and equipment

Each banked haul now grants a specimen, species-specific material, XP and an item with a saved instance ID, source and rolled stats. The first haul guarantees a Quickspool winch with +2 reel speed. Later drops use weighted bases and slot-compatible affixes. Each Chain-Eater also pays one boss token and can drop the unique Bite-brake chain.

Open **Rewards and equipment** after surfacing to inspect the haul, compare stats and equip or swap an item. **Prepare next cast** freezes that loadout for the attempt, including after reload. Existing P2.1 saves receive one reward for each previously banked haul during migration. The original checkpoint is kept as the migration backup.

**Acceptance passed.** The Chromium contract check forked a saved checkpoint and played the same Chain-Eater with identical commands. In the first second of holding reel, the starter rig pulled 3.2 units and the Quickspool rig pulled 4.8, with identical tension and resistance. An interrupted bank write granted nothing until retry. Reloading after equip preserved the full profile, including the item ID, payout and equipment choice. Desktop keyboard and portrait Chromium touch checks covered the equipment controls. Physical iPhone feedback on this upgrade remains open.

**Next owner.** UI owns P2.3, connecting the workshop, contract preview, breach, reward inspector and next contract into a continuous player journey.

### P2.3 · Workshop through the next contract

**Playable route.** Open the workshop at `/?mode=contract`, preview the Verge survey and choose Standard or Heavy current. Heavy current adds 3 to reel load per second and grants 5 extra XP on each successful haul. The condition stays with the contract across retries and reloads. Saves made before this choice use Standard.

Banking a haul opens the surface breach. **Inspect reward** opens the new item and its equipment comparison. **Skip reward** continues to the preview with the haul already in storage. Between hunts you can return to the workshop, close the game and resume the next target with your banked gear. A failed cast shows its cause and what you kept. Finishing the third hunt opens the route to another Verge survey with a fresh seed.

**Acceptance.** `npm run check` plays the three hunts and starts a second contract using desktop keyboard alone and 390×844 Chromium touch emulation alone. Each run equips the first Quickspool, releases on the bite warning, skips the second reward and finds it in storage. The same-seed check measures 3.2 units pulled in one second with the starter rig and 4.8 with the Quickspool. Reopening the workshop checks the saved reward ledger, equipment and base-rig selection. Physical iPhone testing for this journey remains open.

**Next owner.** Verification owns P2.4, the integrated regression covering pause, safe gear changes, restart/replay and before-and-after save evidence.

### Plan revision for GDD v1.1 · 2026-12-22

**What changed.** The developer chose to steer the hook through connected caverns, drag catches home along the chain's route, and later ride down to depths already reached. The developer then approved every other item GDD v1.1 had proposed. This revision adds phase S for steering and travel, moves P3 behind it, and schedules the approved items in P3 to P6 and P9. No game code changed.

**Evidence.** A separate [steering test](https://claude.ai/artifact/CZMJAwwBz77PZk8ADySoZf) covers steering, the drag home, a lantern, three encounter types, one mooring and the ride down. Scripted players completed it. No person's playtest of it is recorded yet.

**Next owner.** Verification owns P2.4 as recorded above, with the additions in the P2 section. The developer can play the steering test (S0) at the same time. Gameplay owns S1 once P2.4 is accepted.


### v1.1 implementation handoff

The [source audit and migration checklist](Mechanics_Migration.md) maps the revised mechanics to the current modules and gates. The primary records delegated product and tuning choices in [AgentDecisions.md](../AgentDecisions.md). P2.4 is preserved at the local baseline tag with migration fixtures. The developer’s S0 steering observations are still open.

### P2.4 · Cast baseline for migration

The local baseline tag is `p2.4-cast-and-reel`. The [before save](Fixtures/p24-before.json) is mid-survey with one stored Quickspool, 10 XP and one filament. The [after save](Fixtures/p24-after.json) includes a completed repeat, four parts, the original winch equipped, 78 XP, two filaments, three teeth, two scales and one token. S5 must open both saves with those balances.

The contract check forks the same Chain-Eater checkpoint (seed 43), compares the full restarted trace and measures 3.2 versus 4.8 units after 30 held ticks. The repeat starts at seed 31415. Pausing freezes the whole snapshot; aborting releases the target before a gear change. Redelivering a settled attempt, an interrupted write and retry all preserve one award per successful haul. The outstanding physical iPhone journey checks carry to S4.

### S4 playtest instructions

Open the main game on Mac and on iPhone over the same Wi-Fi. Start at the winch in the Fractured Verge. On Mac use the arrow keys, lift after contact, then hold Space. On iPhone drag in the cavern, lift after contact, then press again to reel. Slide sideways while holding to swing. The visible-creature guide is also available.

For each device, record which route you took, where the chain bent, whether bringing the catch home made sense, any missed or unintended input, and whether you chose another dive without a reward. Save the trace at the end of the dive. The trace includes the seed, equipped practice rig, commands, events and final snapshot. It also records animation-frame count, elapsed time, longest frame and frames over 34 ms during active steering so phone performance can be checked from the same file. Run `npm run replay -- /path/to/trace.json` to reproduce the dive. Keep the physical-device results open until the player reports them.

### S1–S3 · First steerable Verge

Open `/` for the rewardless dive. The fork wraps around a masonry island, rejoins above a narrow throat, and opens into the Chain-Eater room. One scale serves steering, remaining chain and return travel (ten world units per metre). Gear at the winch offers the existing three pairs of practice parts. The original workshop remains on its existing storage origin at `/?mode=contract` during the S4 feel check.

**Domain evidence.** Seven versioned recordings check the first haul, graze, deflection, escape, manual release, left fork and deep room at 30 and 60 fps. Seed 42 latches the Wisp at tick 37 and reaches home at tick 187. The route test exercised 29,978 swept moves; the longest stored chain had nine points against a cap of 96. Tests also hauled and released every size, cleared a snag by swinging and checked a finishing-tick break.

**Browser evidence.** Desktop keyboard and 390×844 touch input each steered into the first fork, latched, swung the Wisp and hauled it. The downloaded browser traces reproduced their full events and terminal snapshots at both frame rates. Canceling a touch or dragging beyond the cavern edge braked the hook to a stop. Sliding back in required a fresh press. Separate checks exercised guided travel, chart discovery, pause, loadout selection and asset-load recovery. A 55-frame local headless Chromium scrolling sample recorded a 16.7 ms median and 95th percentile. Timing on the player’s Mac browser and physical iPhone remains to be measured.

**Boss tuning.** The first hardware candidate uses mass 2.0. On the deep route, a scripted swing and timed release hauled it in 43.8 seconds, while uninterrupted holding broke the chain in 7.6 seconds. Compare this with the starting prototype reference of 26–29 seconds in the player test.

**Resume.** The next dependency is the S4 rewardless playtest described above. Use its observations to tune controls and sightlines. S5 then moves the two tagged save profiles onto the shared-map dive and checks balances and interruption points. S6 introduces the first reachable mooring and the Bell after that gate.

### Steering feel and engine upgrade

The player found steering good but rigid, could follow the chain home, and wanted to try the other fork. This feedback applies to the first steering build. The revised build uses Phaser 4.3.0 for the dive and cast scenes and Rapier 2D 0.21.0 for hook motion. Both libraries ship with the local build.

The hook accelerates and changes direction under thrust and drag. The winch brakes a released input. Flow is weakest at the surface, pushes across the first fork and runs in opposite directions in the deeper channels. Creatures bob during approach. Loose chain spans bow with the visible current and draw taut while reeling. Collision-checked bends still determine reach and the way home. Reduced motion keeps static current direction cues.

New traces use movement version 2. The seven original version 1 recordings remain playable with their original movement. Corresponding version 2 recordings cover both forks, contact, release, escape and haul. In the new seed-42 Wisp recording, the hook latches on tick 42 and hauls on tick 192. Continue S4 with this build to judge the revised steering on Mac and iPhone.

**Verification.** All 57 unit tests passed. Desktop keyboard and portrait Chromium touch each hauled a Wisp and replayed the downloaded trace at 30 and 60 fps. The cast, workshop, storage and equipment gates passed on the upgraded build. The LAN build loaded both engines from local assets and recovered after an interrupted Rapier download. Physical iPhone feel on this revision is still open.


### S5 · Survey contracts in the Verge

The developer played the Rapier revision, reported “that feels better” and asked to continue. Combined with the earlier report that the route home was clear and the other fork invited another dive, this accepts the steering direction. The feedback did not identify a device or include a frame trace.

Open `/` or the existing workshop bookmark for the shared-map survey. The rewardless dive is at `/?mode=practice`. The survey asks for a Wisp, Gutfin and Chain-Eater in any order. A Shardback can be banked as an optional haul. Each bank records the remaining chain integrity and pays one receipt. The next excursion starts at the winch with the same seed and banked creatures removed. Losing a catch restores that last checkpoint. A new survey starts with a fresh seed and full integrity.

Both tagged P2.4 profiles migrated in Chromium IndexedDB. The before save kept its Quickspool, 10 XP and filament. The after save kept its equipped winch, four items, 78 XP, two filaments, three teeth, two scales and one boss token. The store also recovered from the original backup. The ordered cast workshop remains reproducible at the P2.4 tag.

Desktop keyboard and portrait touch checks interrupted a moving hook and a latched Wisp, then reloaded each at the winch. A forced failure during the bank left the old checkpoint intact. Retry paid the haul once. Equipping the first Quickspool changed haul speed from 98 to 124 world units per second on the next outing. In a ten-tick Wisp pull through a snag, the starter rig retrieved 26.13 units and the Quickspool retrieved 29.43. Tests also exercise a late-survey checkpoint with Gutfin and Chain-Eater already banked, the final Wisp haul, and starting a new survey.

All 63 unit tests, 14 versioned dive recordings, the combined Chromium gate and the historical cast renderer checks passed.

**Next owner.** The primary coordinates gameplay and UI on S6. Place the first reachable mooring, persist its discovery and allow a later dive to start from the Bell there. The next verification must cover banking at that mooring and exploring past it.


### S6 · Fork Landing and the diving Bell

Fork Landing sits on the right side of the first fork. Steering the hook onto the landing opens it permanently. The seed-42 right-fork recording first touches it at tick 60 (2 seconds). This compact Verge layout is faster than the 8-second reference in GDD §4.4. Docking there anchors the chain and checkpoints the station. A catch hauled along a town chain that passes through the open landing stops there, even if the player did not dock on the outbound trip. It must reach zero resistance to bank. A return route that misses the landing still ends at the town winch.

After opening the landing, choose **Diving Bell to Fork Landing** in a new survey preview. The descent follows the cavern to the platform before the first simulation tick. Players can skip it, and reduced motion gives immediate arrival. The western branch holds the Wisp. The eastern shaft offers an optional armored Shardback, with a navigable route beyond it into the Chain-Eater room.

**Verification.** All 69 unit tests and the full Chromium gate passed. Keyboard and portrait touch each opened the landing from town, docked, reloaded, started a later survey by Bell, and hauled a Shardback and Wisp to the landing in the same survey. An interrupted discovery write on touch left the landing locked in storage. Retry saved the unlock and enabled docking. The browser Shardback trace reproduced at 30 and 60 fps. The domain additionally verified a town-origin haul crossing the landing, a route missing it, a locked Bell departure, and the path past the Shardback to the boss. The S5 database upgraded in place. A tab running the earlier town-only build could no longer reopen it to roll back a valid landing save.

**Next owner.** The primary coordinates S7 reach, bright and dim lantern behavior, chain danger and once-per-dive mooring service. Physical iPhone timing remains open.


### S7 · Chain reach and lantern light

The survey's starter chain reaches 80 m along its actual bends. On the seed-42 deep route the boss latch needs 88.9 m from town and 68.5 m from Fork Landing. The chain warns with 10% remaining and stops paying out at its limit. Existing reach affixes still extend it. Rewardless practice and earlier trace versions keep their recorded tuning.

Press **L** or use the lantern button to dim it. Bright light lasts 140 seconds and shows 28 m around the hook. Dim light lasts 455 seconds and shows 15.5 m. The gauge warns at 20% fuel. At zero fuel a 7.8 m glow still allows steering and hauling. A fueled dim lantern reveals an Ember Wisp in the western pocket. It uses the Wisp encounter and counts toward the Wisp objective. Its bank pays 16 XP on standard conditions. Brightening after contact keeps the latch.

Fork Landing offers one full refill and repair per survey, shared across its banked catches and reloads. The service counts only when its checkpoint saves. An empty chain exposed to the Chain-Eater gives a bite warning. Moving it clear prevents damage. Each bite costs 25 integrity, with a two-second exposure window in bright light and one second in dim light or on the empty glow. A severed empty chain ends the survey and preserves its receipts.

**Evidence.** Keyboard and portrait Chromium touch each wore down a chain, banked a Shardback, serviced once, reloaded, and banked a Wisp and an Ember Wisp. The browser hauls matched headless replay at 30 and 60 fps. A near-empty saved lantern showed the fuel warning and ran dry during play. Leaving the empty chain in reach of the boss ended the survey with all three receipts intact. Both browser runs showed the near-limit warning and then the full 80 m stop on a fresh town departure. All 76 unit tests passed, including both full fuel lifetimes and bite evasion. Physical iPhone timing remains open.

### S8 · Waiting for first-time players

The [observer sheet](Playtests/S8-observer.md) includes a neutral opening, a participant log and the gate counts. The developer arranges the phone and desktop sessions. The primary scores the observations against the three signs above and records the decision on Bell access with the developer. No participant observations have been submitted. The developer approved starting P3.1 with S8 deferred. Keep the S7 build at `1397bfc` as the navigation baseline. The Bell opens on first discovery pending a later product decision informed by the sessions.

### P3.1 · Equipment and the three workshop rigs

Choose a rig in the workshop before starting a survey. The five slots take loaner or banked parts. Twelve ordinary bases and twelve affixes are available, and the Chain-Eater can drop one of five uniques with conditional effects. The fitted core supplies one utility, activated by **1** or its named touch button.

| Rig | Route and action | Tradeoff |
|---|---|---|
| Titan Hauler | Drive down through the copper seam at the fork to open a persistent shortcut to the Chain-Eater. Stabilize Chain vents tension for a controlled heavy pull. | The heavy fittings steer more slowly. |
| Storm Fisher | Ride against the current on the eastern descent. Fire Shock Pulse during a warning to interrupt the attack. | Copperwire takes more overload wear. |
| Thousand Hooks | Dim the lantern and approach the western Gutfin. Use Spectral Hook while the Ember Wisp is nearby, then bring both home. | The Hollow Core does less damage against heavy catches. A tether alone earns nothing. |

On seed 42, the same western Gutfin was hauled at full integrity with each loaner preset. Titan stabilized at tick 190 and banked at 1037. Storm interrupted at 163 and banked at 902. Thousand Hooks tethered the Ember Wisp at 106 and banked both at 905. Both render schedules produced matching results. Additional recordings cover Storm riding the eastern current and Titan's return through the open central shaft.

**Browser verification.** Keyboard Titan opened the shortcut, reloaded and hauled the Chain-Eater through it. Portrait touch Storm interrupted the Gutfin. Portrait touch Thousand Hooks banked the Gutfin and Ember Wisp together, continued the survey and reloaded with both receipts intact and both creatures removed. Each browser trace matched its headless event history and terminal snapshot at 30 and 60 fps. All 88 unit tests passed. The historical cast and renderer checks also passed.

**Next owner.** The primary coordinates P3.2 encounter actions and seeded routes between fixed landmarks. The developer owns the deferred S8 first-time sessions. Physical iPhone observations for these builds are still open.

### Continuing through the backlog

The developer moved playtests and tuning to the end of implementation. The primary owns the remaining tickets, with automated parity, browser, progression and save verification at each checkpoint. P3.2 is in progress on seeded passages, encounter actions, focused orders, practice and the boss token exchange. Physical observations, public distribution and release signoff retain their named owners.

### P3.2 · The changing Verge

The board offers a full survey, quick Wisp haul and Shardback salvage. Banking a Wisp opens the optional Ember hunt. Banking a Chain-Eater opens repeat boss orders. The exchange trades 15 boss tokens for a chosen unique. Practice supports altered mass, encounter drills and a copy of the workshop rig without spending fuel or awarding gear on the saved profile.

All 256 corridor combinations connect the fixed landmarks. The longest measured route from the Bell to the boss uses 72.7 m of the starter 80 m chain. Seed 42 preserves the historical layout. The checkpoint records the rules for new surveys and leaves earlier surveys on their historical rules. Tests cover the starter hook peeling a Shardback plate from below, the Ember Wisp fleeing a fast approach, the boss pursuing the line and both Wrestle phases after the evasion.

Keyboard and portrait Chromium checks covered service, dim-light capture, the town shortcut, an interrupted lunge, the paired haul and trace parity at 30 and 60 fps. A portrait exchange spent 15 earned tokens, reloaded the selected unique and used it on a heavy practice pull without changing the profile. The primary owns integration of P3.3 passives and crafting. Human observations remain scheduled for the end.

### P3.3–P3.8 · Workshop, town and the first named catch

- **P3.3.** Eighteen passives connect three branches. Allocate, undo or respec in town and compare the saved rig in rewardless practice. The forge supports a selected affix reroll and confirmed salvage paid in Scrap. Keyboard and 390 × 844 touch checks exercised cancellation, locks, protection of equipped gear, save/reload and different travel with the same input.
- **P3.4.** The workshop has individual slot targets, derived stats, rarity glyphs and text, inventory filters and a contract map. Nessa’s lessons can be dismissed or replayed. The field guide lists locations, tactics and sources. The return journal and closest unlock use banked progress. First-session comprehension, ten-minute timing and cross-track pacing remain for the deferred sessions.
- **P3.5.** Original art is integrated in the workshop, shaft, hook, Wisp and breach. The optional breach cue has a matching visual receipt. See [asset briefs, sources, exports and timing](../Art/Production.md). Inspected the running workshop and dive at 390 × 844 in Chromium.
- **P3.6.** Assistance starts off and requires a manual latch on a mastered catch in a cleared standard order. On the seed-42 Gutfin comparison, the manual policy took 14.6 s with 9.51 wear. Assistance took 21.37 s with zero wear. Desktop keyboard and portrait touch each took over during an assisted return. Traces matched at 30 and 60 fps.
- **P3.7.** Escort Odda from the rubble to a winch or open landing to unlock the forge. Give a banked catch to Nessa for Scrap or Ree for a specimen note. A standing order handles routine repeats. Equipment stays with the player. Browser checks exercised the rescue, reload, gifts, a return without a catch and a repeat sale on both input paths.
- **P3.8.** The first Chain-Eater pays the Eater’s Jaw. Use it on the iron grate at the fork or against armor. Spot the White Eel, return on a later excursion, haul it once, and fit its candle. The browser gate exercised this sequence on keyboard and portrait touch. The region tests checked the grate geometry on 512 seeds.

The initial local desktop candidate is a macOS WebKit host. It serves bundled files over loopback and keeps the same origin across updates. The P4 player cohort and human greenlight are deferred. The primary is integrating the Hollow Depths region batch for P5.1.


### Campaign and desktop engineering checkpoint

The Hollow Depths add fragile cargo, herding and the Abyssal Mawspawn. The Ossuary adds a speaking Witness, cursed cargo and the armored Saint. Banking the Saint opens the Veil and its three-phase Leviathan. Returning to a landing resumes the last banked state. The Witness can be freed for town favor, traded for salt, or hauled for pearls. Each disposition is exclusive and survives reload. The first regional workshop item is the Maw Spring, available as a Mawspawn drop or for 12 tokens. The primary owns campaign integration and save compatibility. Regional browser input and the connected campaign journey are undergoing verification.

The offline macOS candidate started its packaged Phaser scene and saved to persistent IndexedDB. Two native runs across a rebuild advanced the same isolated checkpoint from revision 0 to 2. The web save-file gate covers export, preview, replacement, cancellation and a concurrent change. Native file panels compile. Interactive native file-panel, hardware and commercial release checks remain open. The development gate for the campaign currently uses deterministic replay, not external player observations.

### P4 production estimate and postponed observations

The first art batch placed three generated assets in the running slice in minutes. The production record includes elapsed generation and integration times. Human review, asset revisions and multi-device acceptance are still unmeasured. The Hollow batch required separate iteration on school herding, fragile cargo and safe-bank reloads. The first route suitable for keyboard did not initially survive touch and a checkpoint write. Later cost estimates therefore include input and replay verification.

| Work unit | Low hours | Planning hours | High hours |
|---|---:|---:|---:|
| Existing creature family variant and its source | 1 | 3 | 8 |
| New encounter type including counterplay and replay | 4 | 10 | 24 |
| Boss phases, adds and clear rewards | 6 | 16 | 36 |
| Named chase or rescued person and service | 2 | 5 | 12 |
| Rig overlay or legible state pose | 1 | 3 | 8 |
| Item effect, unlock and receipt validation | 1 | 3 | 8 |
| Region art kit and room landmarks | 4 | 12 | 28 |
| Connected cavern links and seed sweep | 2 | 6 | 16 |
| Screen, keyboard focus and portrait input | 2 | 6 | 16 |
| Platform installation, upgrade and recovery pass | 4 | 12 | 32 |

These are planning estimates for developer time. For a comparable region with two variants, one encounter, one boss, one person, two overlays, three item effects, one kit, two cavern passes and two screens, the subtotal is 31 / 88 / 220 hours before integration, marketing, support and platform testing. Reserve a further 25% for cross-region regressions. Dividing the resulting hours by the developer’s available hours per week gives elapsed weeks. Capacity, commercial budget and release OS remain open. P4.1 and P4.2 will use the existing observer sheet and the frozen build ID after development.

### Campaign inventory and endgame evidence

Regional routes extend the Verge through Hollow Depths, the Ossuary and the Veil. A physical bank awards a reusable fitting from its source. A free or traded Witness cannot award a hauled fitting. The catalog adds 14 regional bases and 30 affixes to the original 12 bases and 12 affixes. There are 15 frontier boss patterns, five Verge uniques and the Maw Spring. The six passive branches contain 60 nodes. The developer owns final feel and session-length assessment.

The automated journeys played Carry, Herd, tradable Witness, armored Saint and the three-phase Leviathan on keyboard and portrait touch. Recorded terminal states and event lists reproduced at 30 and 60 fps. The chart charges on entry, checks modifier eligibility, and opens combinations after three modified clears. The mastered queue physically steers and reels on known routes. The offline ledger caps elapsed work, requires a measured rate, and settles payout once. The workshop tests reopened a modified chart and rejected a second stale claim.

The real-time economy sample uses a fixed manual or conservative haul policy. Regional boss cohorts cleared eight of eight seeds for each departure. Mean times from entry versus Bell were 92.3 / 90.4 seconds for Mawspawn, 114.5 / 111.2 for the Saint and 85.9 / 82.8 for the Leviathan. In 512 Chain-Eater cohorts the median wait for the pinned Weight of Sins was 32 boss clears, the 90th percentile was 104, and choosing it cost 15 tokens. These simulation results provide a baseline for later tuning. They do not establish human progression duration.

### Local base-game candidate and outstanding gates

- A clean starter profile on seed 42 opened Fork Landing, earned the Chain-Eater clear, banked the Mawspawn, resolved the Witness, pried the Saint and banked the Leviathan. The four boss clears survived reloading one IndexedDB store. Keyboard and emulated 390×844 portrait touch each completed this fresh-profile journey. Each boss trace reproduced at 30 and 60 fps. Separate tests cover the three physical passages.
- The representative inventory has 26 bases, 42 affixes and 21 unique definitions. The additional named pursuits and their prizes are tied to lights, regions and banked targets. The second utility and three hauler sets work through the standard loadout and replay paths. The build generates a machine-readable content ledger.
- The campaign bank and town workshops share equipment and currency. Gear search includes name, source and affix. Spare gear beyond 40 goes into accessible overflow. Item and affix seals, targeted honing, named presets and optional previewed salvage are available at the workshop.
- The release capture includes five gameplay screenshots, the original town painting in four draft capsule layouts, a first-haul trace and four gameplay clips. The silent 1280×720 trailer runs about 27 seconds. The project has a separate short demo with an explicit save transfer. The local macOS archive launched from a clean extraction, passed signature verification, reopened the previous checkpoint and wrote a readable JSON download.
- The isolated current trial registered and removed a local flow. In a 390×844 touch viewport it moved the hook an additional 24.6 world units. Removal reproduced the baseline route and historical saves and recordings. No trial behavior ships in the normal campaign.
- The software-GPU fallback budget sampled 420 presented frames over the tested desktop and portrait views. P95 was 16.7–16.8 ms in Canvas 2D. The longest seeded route measured 104.1 m. An independently exercised portrait workshop supported doubled text and keyboard-only access. Hardware thermals, lowest supported device and player response remain for the physical sessions.
- The economy script now crosses three rigs, three regional bosses, two departure anchors and standard versus Titanic Presence. Eight seeds per cell yield 288 regional extractions. A useful fitting is one that adds hook power, haul speed or a new unique rule for the tested rig. The starter rig's Hollow entry averaged 2.60 material units and 0.65 useful fittings per minute on standard. Titanic produced 3.70 units and 0.53 useful fittings per minute. The measured Wisp queue caught one in 7.1 seconds, and the eight-hour offline projection paid 48 filaments and 144 XP.
- Human observation and tuning follow this candidate. The developer owns price, title clearance, commercial platform selection, store-account actions and distribution approval. Physical-device acceptance and public install checks stay open. P9 expansion and native mobile depend on a later product decision.

The final package passed signature verification and offline launch from a fresh extraction. The isolated native profile advanced from revision 7 to 8 and exported readable JSON. The LAN server supplied the same build ID.

### Underwater chain and hook

The main thread integrated an articulated chain in the Verge and regional dives. It advances at 30 Hz using hook movement, winch load, submerged weight and local water velocity. A free return feeds slack into the chain. Reeling a catch takes that slack up. Rock contacts guide the links and tip the brass hook around its eye. Reduced motion keeps the necessary wall contact and removes idle movement.

Build `0.1.0-8794e2a87467` passed 155 automated tests. Keyboard and emulated portrait touch each hauled a Wisp and replayed the same state at 30 and 60 fps. Both inputs crossed the two deeper regional passages. In the captured practice run the straight descent had less than 0.1 world unit of excess line and reversing produced 8.4 units. Ledge inspection showed the hook resting sideways with the eye above the lip. The Mac archive passed offline launch, save persistence and native export. The developer owns the next physical feel check and subsequent tuning. [Recorded dive](../packages/media/submerged-chain.mp4)

### Animated aquatic creatures

The Verge and regional expeditions now use twelve original models, including the White Eel, Bell Jelly school and boss brood. Eight headings and eight poses per model provide 768 frames. Contract previews and banked specimens share the new art. Named regional quarries inherit their species’ model and retain their individual color and markings. Current traces record the new swimming behavior. The historical cast comparison also displays the modeled sprites.

Build `0.1.0-e2a0216c5ea0` passed 158 domain and profile tests. Keyboard and emulated portrait touch exercised the four bosses, schooling, armor, catches, gear and banked rewards. The new Wisp recording, old dive recordings and exported regional traces were checked at 30 and 60 fps. The primary owns this integration. Physical-device feel and species tuning remain with the developer’s later playtests. [Creature art and verification instructions](../Art/Production.md)

### Cinematic rendering checkpoint

The primary integrated the rendering upgrade in build `0.1.0-814cc877e643`. The local game uses mapped equipment, 12 sets of creature pigment/emission and surface maps, regional artwork, HDR environment lighting and temporal post-processing. The same 30 Hz snapshots drive both presentation tiers. The independent art panelist scored 9/10 across all three criteria and all three recorded encounters. The technical panelist scored lighting 9.2, temporal and real-time rendering 9.1, and gameplay and portrait input 9.4. The developer owns physical-device playtests and subsequent tuning. [Before and after, timings and review record](Rendering/Review.md)
