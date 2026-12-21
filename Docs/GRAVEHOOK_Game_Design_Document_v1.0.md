# GRAVEHOOK
## Game Design Document — v1.0
**Tagline:** Some things should have stayed buried.  
**Status:** Proposed product design / pre-production handoff  
**Date:** December 20, 2026  
**Target:** Solo-developed, premium 2D tactile loot RPG; browser-first validation, Steam-first commercial release, portrait mobile adaptation  
**Scope:** Product design, gameplay rules, content model, visual identity, UX, progression, live content and architectural requirements. This is not a development schedule or ticket backlog.

---

## 0. How to use this document

This GDD consolidates the original Gravehook concept, gameplay and mobile mockups, ARPG-style progression ideas and seasonal roadmap. It resolves several open ambiguities into a proposed coherent game. Prior generated images are art-direction references, not literal functional designs: the game is viewed as a vertical cross-section of the abyss with a stationary extraction rig, not an action RPG with a moving hunter, joystick, side-scrolling hunt or conventional character combat.

- **CORE:** Product identity/rule to preserve unless playtest invalidates it.
- **SLICE:** Required to validate the first meaningful playable experiment.
- **RELEASE:** Desired polished base-game functionality; scale only once slice is proven.
- **POST:** Seasonal/expansion feature; not a launch dependency.
- **TUNABLE:** Starting balance numbers, counts or timing estimates.
- **OPEN:** Requires approval, empirical validation or a later architectural decision.

Names, lore, exact numbers, prices and art targets are proposed. Commercial outcomes are not guaranteed. Clear naming rights and asset licenses before publishing. A subsequent development-planning session can use this as a standalone reference to produce a sequenced code plan, architecture decisions and specific implementation tickets with acceptance criteria. Do not implement all release and seasonal ideas at once.

## 1. Executive product brief

| Attribute | Direction |
|---|---|
| Genre | Tactile extraction RPG / incremental autobattler / loot-driven adventure |
| Player fantasy | Cast a supernatural hook into forbidden depths, haul out impossible creatures, harvest spectacular treasures, and build the ultimate extraction rig |
| Primary action | Aim, fling, latch, hold/release to reel, manage chain tension and physically extract |
| Strategic action | Configure hook, chain, winch, core, relics, passive skills and expedition modifiers |
| Presentation | Side-on 2D vertical view; surface winch at top, abyss and moving targets below, controls in thumb zone |
| Play | Solo, offline-capable, pausable; no PvP, real-money loot, trading or mandatory live service |
| Session length | 20–60 second captures, 1–3 minute contracts, 5–30 minute loadout sessions, 1–2 hour deep expeditions |
| Monetization | Premium base game, free seasonal updates, optional substantial expansions |
| Target users | ARPG loot/buildcrafting players, incremental players, satisfying toy/action puzzle fans, dark fantasy explorers |
| Platform priority | Browser prototype; PC Steam commercial release; portrait mobile adaptation by design |
| Selling point | Visually gratifying extraction of creatures many times the size of the hook, followed by ARPG loot and surprising rig synergies |

### 1.1 One-sentence pitch

Cast an enchanted chain into the abyss, wrestle eldritch monsters out of the darkness, and assemble a harvesting machine so powerful it can eventually drag gods into the light.

### 1.2 Commercial hypothesis

The game's hook is immediately understandable in a short video: descend, latch, strain, extract, explode into treasure. The visual fantasy may make discovery and marketing easier than a dense mechanical simulation, while ARPG itemization, target farming and depth progression create durable engagement. Automated extraction removes monotonous work as mastery increases. This is a product hypothesis, not an estimate of sales. The deepest risk is repetition: the core toy must still feel good after dozens of captures before extensive content is justified.

### 1.3 Pillars and anti-pillars

1. **Physical sensation.** The chain has apparent weight; the creature resists; the reel strains; the final release feels earned.
2. **The next strange thing.** A silhouette, glint, unknown creature or suspicious object creates anticipation. Discovery is part of the reward.
3. **Extraction is the combat.** Equipment changes how captures work, not merely a hidden DPS number. Weak points, resistance and tension give the player meaningful control.
4. **Builds change patterns.** A lightning rig electrocutes neighbors; a heavy rig hauls giants; spectral hooks chain-react; treasure rigs harvest profit from objects. All should play visibly differently.
5. **Active play earns mastery and automation.** No need to babysit shallow zones forever; the player remains engaged at the frontier.
6. **Progress on your terms.** Short sessions bank gains; longer ones can run uninterrupted; no mandatory stamina or daily check-in.
7. **Expandable abyss.** Content extends through depths, habitats and mechanics rather than strictly bigger numbers.

Anti-pillars: no character movement or action-RPG movement controls; no precision rhythm requirement, actual rope-physics solver as sole game authority, open-world level traversal, punitive full inventory loss, forced idle timer, real-money lottery, PvP/trading or full factory management at launch.

## 2. Setting, identity and narrative

A continent-spanning fracture has appeared beneath civilization. Unfamiliar architecture, creatures and fragments of long-dead gods drift in its darkness. Surface settlements survive by extracting materials, relics and heat from the deep. Independent licensed Haulers work from rigs anchored to cliff edges. The player inherits a decrepit supernatural winch and a contract to extract unusual specimens.

The Abyss is an impossible layered world: caverns, abandoned temples, drowned kingdoms and organic labyrinths can occupy neighboring depths. Nobody fully understands why there is light or gravity below. Later revelations suggest the fracture is part of something vast that is actively responding to extraction.

Tone: genuinely unsettling dark fantasy with dry absurdity in merchant, bureaucratic and expedition logs. Example notice: "Unclaimed teeth become property of the Department after thirty days." Creatures can feel grotesque without gratuitous realistic gore. Main plot is optional for repeated farming; lore rewards curiosity.

### 2.1 Characters and delivery
- **The Hauler:** Player role, name/avatar optional; represented primarily by rig, equipment and workshop.
- **Quartermaster Nessa:** Introduces contracts, materials and the first winch.
- **Archivist Ree:** Documents depths, identifies unusual specimens and reveals target tables.
- **The Auditor:** Issues increasingly ridiculous official safety advisories; light comic counterpoint.
- **The Deep:** A recurring disembodied voice communicated through recovered relics and environmental cues (text first).

Narrative delivered through brief 1–3 sentence contract intros, discovery codex, creature descriptions, boss reveals and item flavor. Skippable/replayable, no elaborate cutscenes or voice acting dependency. Player learns mechanics via direct gameplay, not lore.

### 2.2 Proposed base world

| Depth / region | Look | Dominant mechanics | Boss |
|---|---|---|---|
| 0–250m — The Fractured Verge | Cracked masonry, lanterns, slate stone, bone fragments | Learn aim, latch, reel, resistance, ordinary salvage | The Chain-Eater (mini/pinnacle intro) |
| 250–750m — Hollow Depths | Vast ribbed caverns, violet mist, bioluminescent creatures | Heavy resistance, thrashing, spectral prey | Abyssal Mawspawn |
| 750–1,500m — The Ossuary | Ruined tombs, bone spires, ghost-light | Armor, weak points, cursed relics, adds | The Ossuary Saint |
| The Veil (endgame access) | Impossible shafts, shattered geometry and pale gold glow | Modified contracts and dangerous combinations | The Hollow Leviathan |

Depth labels are thematic progression bands, not a requirement to display 1,500 meters of simulation at once. Each region uses a reusable camera/scene with layered backdrops, creature paths, anchor and hazard definitions. Drowned Kingdom introduced post-launch, not required in base roster. The God Below is a later seasonal revelation, not base boss.

## 3. Player journey and loops

| Horizon | Activity | Motivation |
|---|---|---|
| 1–10 seconds | Aim, cast, latch, reel/release, impact | Immediate tactile feedback |
| 20–60 seconds | Complete individual capture or recover treasure | Loot, XP, discovery |
| 1–3 minutes | Clear a contract or dangerous creature | Reward chest, region progress |
| 5–30 minutes | Equip, compare, craft, attempt another depth | Distinct build improvement |
| 30–120 minutes | Multiple contracts/expedition checkpoints, target farm boss | Mastery and specific chase |
| Days–months | Complete collection, optimize specialized rigs, seasonal return | Persistent achievement |

**Core loop:** Choose depth/contract → scan moving silhouettes → aim and cast → latch to a target → reel, release to relieve tension and use equipped powers → overcome resistance/armor/escape → successful haul through surface → loot reveal → inspect and configure → deeper.

A 2-minute session can include a capture/quick contract, inventory check and progress claim. A two-hour session can alternate farming and build changes without time gates. Every successful capture commits its reward and XP, even when later captures in the same contract fail. New depths and first boss clears require active play.

### 3.1 State flow
Title/profile → Surface workshop → Depth Chart/contracts → Preview/loadout → Hunt scene (ready) → aim/cast → latch or miss → extraction/resolution → collect/next target → contract results → repeat or workshop.

- Contracts contain a small objective (e.g. extract 3 suitable creatures, defeat elite, recover relic, capture boss). Optional bonus targets reward discovery, never mandatory.
- Pause freezes movement, tension, enemy behavior, cooldowns and timers. Player can retreat between captures retaining committed loot. Retreat while latched explicitly releases target, then leaves. No loot or item loss from preceding successful captures.
- No raw in-progress fight simulation while suspended; save at safe capture boundaries and snapshot active hunt where feasible. If exact resume is not supported in initial implementation, resume at the last committed capture and restart current unresolved attempt using recorded seed; disclose this in UI.
- New attempt ID per true repeat; reward commits idempotently. Prevent rerolling an already successful reward by reloading.
- Build changes between contracts, at explicit surface checkpoints or practice mode. Inspecting Gear during a capture pauses/read-only; applying changes requires safely canceling current capture so equipment doesn't swap to bypass threats.

## 4. The extraction toy (CORE)

### 4.1 Layout and movement
Stationary extraction platform at scene top, winch and chain spool anchored. Main visible shaft below hosts moving creatures, treasure and soft obstacles. Camera follows hook or target vertically but keeps surface direction and core tension/reel controls readable. For prototype, one compact vertical arena rather than true scrolling depth. Later depth pans with clear boundaries. Creatures follow authored seeded patterns (hover, drift, burst, dive), not a pathfinding system. Can show 2–5 eligible targets and background silhouettes; foreground readability prioritized.

The chain is a visible spline/segmented line with slack, tautness, sway and recoil. A lightweight deterministic gameplay model drives movement/tension; renderer adds apparent inertia/rope effects. Never rely on frame-dependent visual spring/physics collision for economy or win outcomes. Physics feel is a major design requirement despite simplified authority.

### 4.2 Interaction phases

| Phase | Player action | System result |
|---|---|---|
| Ready/scan | Observe target positions, size, threat, unknown glints | Target silhouettes and simple hints indicate risk/value |
| Aim | Drag in play area toward target; projected short trajectory | Clamp angle/range; optional accessible tap-to-target |
| Cast | Release drag or tap Cast after target select | Hook travels along deterministic projectile path; short cast commitment |
| Latch | Hook overlaps eligible target or targeted weak point | Check hook penetration/target armor and attach state; display resistance & tension |
| Reel | Hold primary Reel control | Increase upward extract movement, tension and damage/strain; wait for cue |
| Relieve | Release/stop reel | Reduction to tension; creature may recover some distance, resistance only as specified |
| Power | Tap 1–2 equipped utility abilities | Shock, stabilize, spectral echo etc., respecting cooldown |
| Haul | Creature reaches surface with resistance broken | Confirmation, dramatic haul, loot burst and rewards |
| Recover | Miss, escape, break, or manual release | Recoil/clank, auto-retract, short cooldown rather than permanent loss |

Mobile one-thumb principle: aim then reel, not both simultaneously. The existing chain can be redirected in later current/steering mechanics via drag gesture or a single mode switch; base capture doesn't require two simultaneous fingers. Hold-to-reel accessible toggle offered; tap to stop. Desktop supports click-and-drag in arena and Space held/toggle reel; 1/2 utility, Esc pause. No joystick. Pointer cancel clears aim or safely stops pull. Gesture controls should still work at 390px viewport with software back gestures and safe areas.

### 4.3 Capture resolution model

Every target has position/velocity, mass class, armor/penetration threshold, max resistance (capture health), remaining resistance, distance to surface d, behavior timings and reward table. Rig has line range, cast speed, pull strength, hook power, chain durability, safe tension, tension buildup and recovery, reel speed, utility skills.

The target is captured only when **resistance is zero and distance reaches zero**. This makes both mechanical pressure and movement matter. A target with remaining resistance cannot pass final surface boundary; UI shows "Resistance remains" and a short tug/checkpoint rather than a confusing failed haul. Resistance loss represents subduing/loosening the target's grip, not necessarily killing below. Damage terms used in itemization apply to resistance unless explicitly tagged otherwise. Creatures do not require a second normal combat system on deck.

1. **Cast check:** hook range and collision select first eligible target along path, or accessibility targeting selects visible target within effective cast reach; no random accuracy roll on a skilled hit. Penetration below armor results in deflect or temporary armor chip depending target rule; show icon/reason. Standard cast lasts ~0.4–0.8s; miss auto-retracts and permits recast after ~0.5–1s. Lower cost avoids frustration.
2. **Latch:** set state, rope endpoint, target ID, initial tension and durability. Invalid target, obstacle or range stops cast safely. One primary latch at launch; additional spectral child hooks are bounded separate effects, no full multitasking.
3. **Reel:** automatic tick reduces d and resistance according to pull and modifiers while generating tension. Some targets have short surge telegraphs changing force; abilities mitigate/convert.
4. **Relieve:** stopping the reel cools tension; d can increase slowly when creature lunges. Ordinary resistance does not regenerate unless a defined behavior so progress is legible. No timer expiry for average normal targets except specific escape behavior.
5. **Finish:** when resistance broken and target close enough, a brief "Haul" finish cue; automatic animation by default (optional tap/hold flourish does not affect reward). Chain retraction and rewards once. Multi-target specials resolve each child target separately.
6. **Fail:** chain durability zero, target crosses line length/range escape boundary, contract fails specific objective, or player aborts. Recoil/retract; current target unclaimed. Chain restored between contracts; recover partial durability before next capture via passive reset or consumable, not permanent repair grind. Existing loot remains.

### 4.4 Baseline numeric rules (TUNABLE)
Use logical units/meter scaled to scene, normalized tension 0–100 and durability 0–100. Test first capture at short depth; high depth is not merely longer reel time. One proposed simple prototype model:

    pullFactor = clamp(rigPull / targetMassRating, 0.4, 2.5)
    upward speed while reeling = baseReelSpeed × pullFactor × phaseSpeedModifier
    resistance damage/sec = hookPower × pullFactor × damage modifiers
    tension increase/sec while reeling = baseLoad × massFactor × currentBehaviorForce
                                          - activeRelief
    tension decrease/sec while released = reliefRate
    chain damage/sec = max(0, tension - safeThreshold) × wearCoefficient
    displayed tension = clamp(tension, 0, 100)

Use resistance attack action/hit or fixed time interval, not render frame. Visual inertia can smooth target speed without changing resolution. Mass classes proposed 1 (small), 1.5 (medium), 2.5 (large), 4 (boss); rig pull scales via gear. Starter target: 100 resistance, initial distance 25 logical units, hook power 12/s, base speed 4/s, starting load 14 tension/s, relief 24/s, safe band 65–82, critical ≥90. Expect active 10–25s including release windows if ordinary target not interrupted; larger/elite 25–60s. Tune so decisions occur every 3–8s during early capture without requiring precision.

- Below safe threshold: ordinary speed and no wear. Safe "sweet spot" (target 45–75) might provide modest reel efficiency or bonus resistance damage so players actively manage it instead of spam tapping.
- Above safe threshold: visible strain and increasing chain wear; reaching 100 triggers one stress event and severe wear; do not instant snap at 100 unless integrity depleted. This creates recoverable mistakes.
- Releasing reduces tension more quickly than spamming short taps can exploit; actual time reeling/relieving used (no free reset on press).
- If a target is pulling down when not reeled, show its movement and escape threshold; preserve progress as much as possible. Provide safe abort if target too strong.
- Chain break on durability zero; no destruction of equipped chain item. Rig's durability restores at contract end; in early prototype each new capture starts full, later contract wear is a TUNABLE optional decision. Repair skill restores some durability in combat; no premium consumable.
- No automatic critical/loot bonus simply for tapping at a specific millisecond. Telegraph windows should be forgiving (0.8–2s minimum as initial hypothesis).

### 4.5 Damage, abilities and statuses
Initial damage pipeline: generate pull tick/hook hit → apply armor/penetration → base resistance damage × (1 + additive increases) × explicit more multipliers × crit if applicable → apply resistances → resistance reduced → status/secondary effects → phase transition/haul. Clamp all quantities to sensible bounds. Store decimal precision internally, round display only.

| Damage / effect | Role |
|---|---|
| Physical pull/rend | Core resistance damage and armor fracture |
| Lightning | Shock weakens resistance, can interrupt lunge or arc to nearby creatures |
| Spectral | Additional ephemeral hooks, anti-ghost target effects, particle glow |
| Entropy/curse | Delayed marks, risk tradeoffs, bonus extraction on eligible events |
| Protection | Chain shielding, tension relief, repair and stability |

Slice: physical, lightning and spectral are enough. Cap shock/reduction; DoT/status ticks not hits unless explicit; crit chance cap and proc limits visible. Creature defense/resistance should not hard-lock entire family; penetration, optional different encounters or loadout tools offer alternatives. Do not add traditional health/mana bars for a character when tension/durability communicate survival.

Starter utility candidates:
- **Shock Pulse:** active shock burst, interrupts eligible lunge, ~8s cooldown.
- **Stabilize Chain:** temporarily lowers tension gain/vents current tension, ~10s.
- **Spectral Hook:** sends one short-lived echo to a neighboring small eligible prey for bonus loot if successfully hauled, ~12s.
- **Repair Sigil:** restores a bounded fraction of durability, ~15s.
- **Piercing Strike:** armor chip and weak point permission, ~10s.
Equip max 1 utility in slice, 2 at release; cooldowns/eligibility displayed. All useful without tapping tiny targets; manual main control always accessible.

### 4.6 Multi-target/chain reaction rules
Child hooks generated by items are assisted, short-lived outcomes with limited flight range, their own target/attempt IDs and reduced payload. They can partially subdue or pull **eligible smaller** creatures, with full capture only when conditions met; no phantom loot from hitting empty space or one enemy both primary and child. Child capture may trigger extra hooks only if explicit rule allows. Limit concurrent child hooks (initial cap 4), generation depth (initial 4), per-root events (initial 64); each target may have one active latch unless a later colossal mode allows defined anchor slots. Consecutive root events ordered deterministically. Never spawn child rewards before actual capture/commit. Child visual links distinctly colored and thinner so players can follow primary target. A spectacular chain reaction is desirable but finite and readable.

## 5. Encounters, environments and creatures

### 5.1 Contract taxonomy
- **Quick haul:** 1–3 normal targets; 30–90s; reliable resources, no entry cost.
- **Salvage contract:** recover 2–4 treasure objects, alternate challenge.
- **Elite specimen:** one large or armored target; special behavior; meaningful unique chance.
- **Depth expedition:** multi-contract chain with safe banking checkpoints, optional modifier choice before next descent. Individual hunt segments 1–3 min; longer route 15–40 min if desired. Stop/checkpoint between segments.
- **Pinnacle capture:** bespoke large boss with 2–3 readable phases, loot table and boss relic/token.
- **Practice:** target dummy/phantom with tunable mass/resistance/behavior, no rewards, measure extraction time/wear.
- **Abyssal chart:** repeatable endgame modified contracts, see section 9.

Before start: depth, dominant traits, expected duration, objectives, difficulty estimate, known loot, potential unknowns, entry cost if any, current rig preview. No entry fee for standard captures/boss on normal after unlock. Optional high-tier variants use charts. Failure grants no current loot but doesn't delete previously banked loot or permanent gear. Retreat reduces only unresolved attempt progress.

### 5.2 Base creature roster (modular behaviors)

| Creature / object | Dominant behavior | Counterplay / rewards |
|---|---|---|
| Lantern Wisp | Slow lateral drift, low resistance | Learn aim/latch; spectral materials |
| Ribcrawler | Scrapes against wall, mild pull force | Basic reel/release; bones/alloy |
| Shardback | Armored shell with exposed point | Aim at weak point or pierce |
| Gutfin | Telegraph then thrashes, tension spike | Release/stabilize during thrash |
| Bone Leech | Dives when not reeled | Maintain safe pressure; burst/stun |
| Hollow Shade | Briefly phases, tangible cue | Time cast or spectral hook |
| Bell Jelly | Charged aura, small nearby targets | Shock or chain build |
| Chain-Eater | Wears durability during surge | Repair or short controlled pulls |
| Ossuary Knight | Heavy armor regenerates if phase rule applies | Focus weak spot, keep pressure |
| Relic chest | Inert heavy object (pre-Mimic season) | Straight haul, treasure |
| Lost Reliquary | Delicate cursed salvage with visible warning | Control tension; optional bonus if safely hauled |
| Mawspawn Brood | Summons small prey during struggle | Optional spectral child capture |

Add variants by composing a dominant behavior plus at most one extra modifier. Recolor alone insufficient for discovery claims; names/silhouettes, path and reward identity distinct. Background depth and light change with region; telegraph cues not obscured by environment. Every attack has non-color signal.

### 5.3 Bosses and phases

| Boss | Signature problem | Reward identity |
|---|---|---|
| Chain-Eater | Telegraphs bite into line; strain tutorial with 2 phases | Durability/regulator/winch |
| Abyssal Mawspawn | Big lunges, expose vulnerable mantle after stun | Shock, mass scaling, carapace |
| Ossuary Saint | Armored relic shell with predictable exposed windows | Pierce and spectral/curse items |
| Hollow Leviathan | Large multi-phase resistance and adds; no multi-anchor requirement in base | Heavy rig and spectral chain uniques |

Sample Mawspawn flow: scan/cast onto glowing mantle → first 45% resistance normal thrash → at 55% remaining, 1.5s "LUNGE" cue, force spike; relieve/stun → add spawns at 30% remaining to reward chain builds → final resistance broken, pull it through surface with massive water/mist impact. Bosses should be 90–180s initial target, not sustained thumb strain for minutes without relief or toggle. Show phase markers and damage/wear feedback. Players with different gear can win by safer slower pulls, tanking strain, interrupting or bursting; no mandatory ability unless advertised as special optional challenge. First clear guaranteed progression; farmable boss tokens prevent wasted sessions. Later colossal seasonal bosses have independently committed stage rewards and active checkpoints.

## 6. Loot and ARPG itemization

### 6.1 Rig composition
The rig is the character. Each part changes visible shape and stats. Equip outside captures. Compatible slots and limited relics prevent wearing every unique simultaneously.

| Slot | Role | Example archetypes |
|---|---|---|
| Hook | Latch range, penetration, damage, target eligibility | Heavy, piercing, barbed, spectral |
| Chain | Range, durability, tension and conditional procs | Reinforced, conductive, light, cursed |
| Winch | Reel velocity, pull strength, automation thresholds | Fast spool, heavy gear, safe regulator |
| Core | Damage conversion, energy for active powers (if needed), triggers | Storm, occult, physical, entropy |
| Relic ×1–2 | Global mechanical effect or defensive tradeoff | Anchor, saintbone, lantern |
| Bait/Lure | Select target population or discovery modifier | Treasure, specific creature family, mass |

Slice: hook, chain, winch, core and 1 relic; bait target preference can initially be contract rule. Bait is reusable equipment or craftable expedition modifier, not a recurring mandatory consumable. At release, additional socketed mod slots can be part of rig items only if they add meaningful choices; avoid separate system inflation. Rig preset preview depicts physical change and derived stats. Equipped parts are item instances with stable ID; moving into stash does not duplicate.

### 6.2 Item data
Base definition: ID, type, tier, implicit, tags/compatibility, art, eligible affix pool. Instance: unique ID, definition ID, rarity, rolled affixes and numeric values, quality/corruption, level requirement, source and flags. Unique defined mechanical rule with optional narrow range. Rarity is not power tier.

| Rarity | Purpose | Visual |
|---|---|---|
| Common | Starter bases/salvage; no random affix | Gray-bone, plain border |
| Magic | 1–2 affixes | Cyan/blue, notch |
| Rare | Customizable 3–4 affixes | Gold, double notch |
| Legendary | Rule-changing item; fixed behavior | Ember-orange, sigil |
| Mythic | Aspirational rare item or variant | Violet, star |
| Forbidden | Corrupted sidegrade; bonus + explicit risk | Crimson triangle and flag |

Forbidden is a risk family rather than necessarily higher tier; show base rarity plus corruption. Always label rarity with text/glyph, not just color.

Affix examples: hook penetration, cast reach, hook velocity, base resistance damage, pull multiplier vs mass class, reel speed, tension build rate, relief rate, safe threshold bonus, chain durability, resistance to wear, shock chance/magnitude, spectral proc probability, extra target limit, bonus treasure discovery, utility cooldown, crit multiplier, salvage yield. Explicit typed pools; no duplicate affix families, no stacking conflicting rule replacements. Label increase/additive vs multiplicative and where relevant show derived metrics.

### 6.3 Illustrative catalog

| Base item | Slot | Behavior |
|---|---|---|
| Iron Barb | Hook | Balanced starter |
| Wedge Fang | Hook | Increased armor penetration, slower cast |
| Titan Harpoon | Hook | Heavy pull damage, greater load |
| Ghost Crook | Hook | Can latch during spectral window, low physical base |
| Abyssgrip Links | Chain | Strength and line range |
| Copperwire Chain | Chain | Lightning conversion/eligible shock |
| Feathercoil | Chain | Fast retraction, lower durability |
| Reinforced Coil | Chain | Durability and wear protection |
| Braced Winch | Winch | Slow safe heavy pull |
| Quickspool | Winch | Fast small-target captures |
| Governor Winch | Winch | Automatically relieves tension above threshold |
| Storm Core | Core | Periodic shock and arc |
| Hollow Core | Core | Spectral child hooks |
| Rend Core | Core | Armor fracture/physical pressure |
| Saintbone Relic | Relic | Stability and restorative reward |
| Maw Lantern | Relic/Bait | Reveals nearby rare silhouettes; compatible slot selected in definition |

Illustrative uniques:
- **The Hundred Hands:** successful primary capture may launch two short-range spectral hooks at nearby eligible small targets, finite per-root budget.
- **Winch of the Unyielding:** high tension increases resistance damage; safe threshold reduced, making durability essential.
- **Maw of the Chain-Eater:** first armor break per capture restores chain durability.
- **The Phantom Angler:** spectral capture marks a neighboring target; next physical cast gains penetration.
- **Anchor of the Last Light:** first chain break per contract instead sets tension low and preserves 1 durability, long cooldown.
- **The Weight of Sins:** extra damage proportional to mass, cast speed reduced.
- **Merchant's Lantern:** treasure discoveries grant an additional visible target (limited once per hunt).
- **The Hungry Hook (Season II):** sacrifices low-rarity loot intentionally via crafted feed to amplify extraction; never silently eats favorites.

Base game should not require Season I currents, Season II mimics or Season III multi-anchor mechanics.

### 6.4 Rewards, probability and chase loops
A successful capture deposits a guaranteed specimen/material and XP; equipment rolls vary by creature and challenge. Standard captures: 1–3 meaningful equipment items or material bundles (not every small target must drop gear). Contract completion: bonus 3–6 items/bundles; bosses: 6–10 salient items plus guaranteed target token. Quantity/rarity scale with modifier bands. Tune to avoid pile of junk after every reel.

The reward beat is essential: creature breaches surface → chain snaps taut visually (not actual break) → flash/impact and silhouette dissolve into specimen case → loot coins/shards scatter with physical bounce and rarity beam → brief inspection card, queue remaining loot. Active skip and low-VFX mode. Use thematic containment/harvesting rather than explicit gore. No false jackpot visuals for common item, no paid rerolls.

Loot generation orders guaranteed material/token → weighted equipment base → rarity → eligible affixes → unique table substitution → final output. Outcome seed tied to attempt; each captured object/child has unique reward transaction. A failed cast never rolls a reward. Boss-specific table visible in codex (unknown unique may be silhouette and description after discovery). Starting hypothesis 8–12% ordinary boss unique per clear; redeem normal target unique after ~12–20 boss tokens; adjust based time-to-acquire and replay data. Mythic variants rare but build-enabling effects available via non-Mythic paths. Duplicates salvage, collection logs and targeted redemption ensure some benefit. No paid RNG. Normal boss entry repeatable after unlock.
 
Filtering: loot list, rarity/tag filters, keep locked, auto-salvage opt-in with explicit preview and recoverable overflow; no deletion by default. Inspection compares current part vs candidate including derived pull, durability, safe tension, resist damage and tradeoffs. Rare reveal must be legible without sorting huge drops. Inventory overflow persisted so stopping after long farming never loses earned items.

## 7. Progression and economy

### 7.1 Progression layers
- **Hauler rank:** XP from capture/contracts; first unlocks core gear/utility/passive; release cap target 40–50. Early choices within 5–10 minutes.
- **Depth mastery:** first clears, bosses, discoveries unlock deeper contracts and automate mastered shallow ones. Depth bands can branch into alternative habitats, not linear numbers only.
- **Rig equipment:** persistent loot, crafting and build presets.
- **Passive tree:** shared connected graph with meaningful branch themes, limited points, respec outside active hunt.
- **Bestiary/collection:** discovered silhouettes, body mass/behavior, source, unique items, targeted boss token progress. Adds intrinsic discovery goals.
- **Workshop upgrades:** unlock crafting, safe auto-winch, additional relic slot, lure, analysis and practice. Functional unlocks via milestone rather than simple linear mandatory currency sink.
- **Endgame chart mastery:** modifiers/optional personal accomplishments, deeper specialized farming.

### 7.2 Passive specializations
Shared starting node branching into:
- **Deep Hauler:** mass scaling, pull strength, capture finish.
- **Chain Savant:** safe tension, durability, reliable weak point penetration.
- **Storm Caller:** lightning, shock, interrupts, eligible chain arcs.
- **Spectral Harvester:** child hooks, ghost prey, capped chains.
- **Treasure Seeker:** discovery, salvage, bonus object extraction.
- **Rig Operator:** efficiency, automation and safe farming.

Proposed launch 60–80 nodes, 6–10 keystones; start slice 15–20 nodes, 3 branches. Examples:
- Atlas Bearing: small targets move slower; heavy targets significantly more efficient.
- Live Wire: relief triggers shock in high strain; per-target cooldown.
- Ghost Armada: child hook can spawn one child when successful, reduced primary damage.
- Fortune's Burden: treasure rewards improve; high-value objects exert more load.
- Unmanned Rig: auto-reel with configurable tension ceiling; lower peak manual bonus.
- Chainbreaker: deliberate critical strain can generate a powerful resistance hit once per target; reduced safe threshold.

UI shows prerequisite paths, budget, preview, confirm/undo, inexpensive respec after tutorial, free experimentation in practice. No mandatory complete tree or massive grind to try alternate roles.

### 7.3 Items, crafting and currencies
- **Scrap:** ordinary proceeds/salvage, basic modification and respec.
- **Abyssal Essence:** material for higher-tier rolls/quality.
- **Specimen materials:** region/creature-specific, small bounded catalog; recipes show provenance.
- **Boss Relics/Tokens:** deterministic selected unique redemption; avoid spending on required normal entry.
- **Charts:** optional high-tier/endgame modifiers, earned rather than paid.
Keep labels and uses consistent. No player marketplace or premium currency.

Workshop crafting: salvage duplicate gear, reroll a selected eligible affix with clearly disclosed possible values/cost, quality upgrade, lock a favored affix at added material cost, equip compatible parts. Unique defining effect never lost from reroll. Destructive transitions show confirmation; locked/equipped cannot bulk salvage. Validate inventory/currency transaction atomically; no chance to permanently delete item unless player explicitly chooses salvage. Base slice salvage + one reroll is enough. Advanced corruption/mimic feed introduced post only.

### 7.4 Example builds (play experiences must differ)

| Build | Assembly | Tactile experience / tradeoff | Chase |
|---|---|---|---|
| Titan Hauler | Titan Harpoon, reinforced chain, heavy winch, physical core | Slow deep pulls, high mass damage; weaker small-target efficiency | Weight of Sins |
| Storm Fisher | Conductive chain, storm core, quickspool | Shock at lunges; arcs to neighbors, less durable | Mawspawn-themed shock unique |
| Thousand Hooks | Ghost Crook, spectral core, ghost relic | Capture triggers thin echo chains and bonus small captures; lower heavy strength | Hundred Hands |
| Safe Deep | Reinforced chain, governor, anchor relic | Forgiving tension, steady safe farming; lower peak burst | Anchor of Last Light |
| Relic Trawler | Lantern, fast chain, treasure lure, stable winch | Aim at valuable objects, quick captures; struggles against colossal mass | Merchant's Lantern |

Base goal minimum three viable archetypes on representative encounters, each visually distinguishable and different intentional inputs, not only different DPS. Specialist can dominate niche without being universal. Test equal-access gear and actual player skill, including slower accessible control modes.

## 8. Automation, offline and session flexibility

An auto-winch is earned after learning reel/release and clearing early frontier. Autocast automatically selects a target based on player priority (smallest/most valuable/family/known safe), then reels/relieves according to conservative thresholds and uses configured safe utility triggers. Start with auto-reel/relief only; whole-contract auto mode after mastery. Manual override stops automation on contact, no penalty. Automate previously mastered standard contracts, not first bosses, unknown encounters or high-risk seasonal modes. Stop criteria: full overflow, defeat/chain break, specified target count, material cap, departure elapsed time. Show clearly what it is doing; allow stop anytime.

Offline job: choose known mastered depth and safe loadout. Store snapshot, estimated captures per hour based on validated clears, applicable loot/material pool and start time. Proposed capped duration 8h; aggregate conservative material/XP rewards and optional low-rarity gear; no first discoveries, boss clears, unique chase farming or leaderboard credit. Clamp clock rollback/future gaps; idempotent claims; job suspended when active frontier gameplay begins to avoid double claims. Display exact earned amounts and cap, not manipulative "you missed X". No real-time stamina system. Browser app background suspends active capture; only configured safe offline job progresses.

Short sessions support one quick capture/claim, pause and auto-saved checkpoint. Long sessions unlock repeated contract queue, filters and build presets. Optional expeditions create higher-level objectives but bank every captured reward. No mandatory daily tasks, login streaks or notification pressure.

## 9. Endgame: The Abyssal Chart

A vertical branching chart of known depths and anomalies replaces walking a world map. Base region nodes lead to endgame contract branches, creature nests, sealed vaults and modified encounters. The chart is visually understandable at a glance; optional zoom/list mode. Player pins a chase item and sees its relevant depth/boss. Repeated encounters feel different from authored variations, seeded target spawns and chosen modifiers rather than huge new art maps.

Endgame loop: acquire charts → choose target pool/depth → apply compatible modifiers → preview danger and rewards → complete capture(s) → collect chart tokens and targeted materials → unlock mastery/difficulty → challenge pinnacle. No crafting RNG required to enter normal boss. Modifiers intentionally mix risks and rewards:

| Modifier | Effect | Compensation |
|---|---|---|
| Migration | More small creatures, busier arena | Quantity and spectral opportunities |
| Titanic Presence | Increased mass / target size | Larger material and rare chance |
| Ancient Hoard | More relic objects + armor | Treasure pool |
| Infestation (season) | Mimic/parasite spawns | Unique encounter rewards |
| Violent Undertow (season) | Current drift, harder tension | Higher quality pool |
| Uncharted Territory | Hide some target identity until latch, visible warning | Rare discovery opportunity |
| Brittle Relics | Tight safe tension on treasure | Guaranteed crafting bundle |
| Restless Deep | More frequent telegraphed surges | High-risk materials |

Check mutually exclusive combinations and objective eligibility. Tier progression changes mod choices and meaningful mechanics with sensible difficulty bands, not infinite mass inflation. Keep earlier depth reward identity viable. Collection mastery, personal best capture time, low-wear challenge, high-mass record, different build bounties and archived seasons support replay without multiplayer.

## 10. UI / UX and visual identity

### 10.1 Art direction
Stylized inky 2D dark fantasy with strong silhouettes, layered foreground cliff, immense negative space, fog and bioluminescent traces, weighted brass machinery, tattered lanterns, muted color with clear glowing gameplay accents. A small rig atop a vast cavern conveys scale. Creature size and body silhouette differentiated; modular skeletal animation or layered poses (idle, lure/move, latch, surge, subdued/haul). Keep art production feasible: shared rig frame and slot overlays, background tiles/parallax, creature behavior variants, VFX packs, object silhouettes; avoid fully animated giant monsters until toy validated. Capture feedback should evoke weight without realistic gore or elaborate 3D physics.

| Token | Hex | Usage |
|---|---|---|
| abyss | #10131C | App background, deep void |
| slate | #1C2430 | Panels |
| slate-raised | #293343 | Drawers, inactive controls |
| iron | #554C4B | Metal/stone motif |
| bronze | #AD8960 | Chain, rim, rig ornaments |
| primary-ink | #F2E4D0 | Primary UI text |
| secondary-ink | #C2BBC9 | Secondary text |
| glow-violet | #B99AE8 | Spectral and mythic |
| sea-glow | #78D1CD | Bioluminescence, stable indicator |
| amber | #E6AE63 | Primary reel, caution and rare |
| danger | #E56F77 | Critical strain, chain warning |
| runic-blue | #80C3E7 | Lightning and magic |
| rare-gold | #DCC278 | Rare/reward outline |

Use gold warm focal chain and violet/teal creatures on muted dark backgrounds. Tension safe/warning/critical includes labels/ticks/hatch icon, not merely green/red. Emphasize one primary button, no ornate clutter. Verify WCAG AA contrast for actual UI text over art; gradients and textures cannot obscure. Display heading serif suitable for gothic fantasy (licensed), readable sans for UI, tabular numbers. No tiny stylized gothic body type.

4px spacing basis, 8–16px padding, 8–12px panel radii, minimum 44–48 logical px touch targets. Mobile default body ~16px, secondary generally ≥12–14px, scale with accessibility. Respect safe areas, system text settings where practical and overlays. Tap inspection instead of hover-only.

### 10.2 Responsive layouts (schematic)

Portrait phone (~390×844 CSS px including safe area):

    ┌───────────────────────────────┐
    │ HOLLOW DEPTHS • 340m   Pause  │
    │ [Rig spool / stone ledge]     │  top 15–20%
    │              ║                │
    │ [Tension]    ║  silhouettes   │
    │ [Wear]       ║                │
    │           (HOOK)              │  dominant abyss area ~45–55%
    │          [CREATURE]           │
    │       [Resistance bar]        │
    ├───────────────────────────────┤
    │ Shock  /  Echo  /  Stabilize  │
    │    HOLD TO REEL / CAST        │  thumb controls
    │ Loot     Gear   Skills Depths │
    └───────────────────────────────┘

Only equipped 1–2 actual utility controls appear; example labels indicate possibilities, not simultaneous three required actions. Reel/cast button changes state label ("Cast", "Hold to Reel", "Recovering", "Release Chain" with secondary abort confirmation). Tension can appear beside chain or as horizontal safety meter immediately above controls; choose with mobile tests. Chain durability always readable. Camera follows target but HUD anchors; no tiny overhead side panels; optional sheet for recent loot. Surface winch must remain communicated even when camera pans deeper via top ledge/chain direction indicator.

Landscape desktop:

    [Depth / contract / objectives / pause / resource count]
    [Optional gear drawer] [Surface rig + vertical shaft] [Optional bestiary/stats]
                          [Tension / resistance / wear]
                           [Cast/Reel + Utility]
                           [Loot Gear Skills Depths]

Portrait is primary mobile and an important design benchmark even on browser. Landscape PC uses larger width for drawers/atmospheric negative space, but same vertical geometry and target logic. Position normalized to world coordinates and viewport transformation; reject aim outside playfield. Tablet can show one side inspector. Combat and Gear modes separated, not a compressed dense UI.

### 10.3 Screen specifications

| Screen | Information and actions |
|---|---|
| Title/profile | Continue/new, settings, mode/season selection after launch support, version |
| Workshop | Large rig preview, current goal, depth/next contract, quick claim/equip/craft |
| Chart | Vertical depths, unlock conditions, threat/known target pools, filters, pinned loot, contract preview and launch |
| Hunt ready | Moving silhouettes, last capture, objective, aim/cast, pause, visible hook range hints |
| Active capture | Creature name/icon + resistance, depth relative to surface, tension, chain durability, phase/telegraph, reel, release/abort, utility cooldowns |
| Capture reward | Breach/loot animation, capture time, quality/wear bonus if applicable, new discovery, inspect or auto-store, next attempt |
| Contract results | Completed objectives, captured list, committed loot/XP, failure reason, repeat/continue/return |
| Inventory | Search/tags/rarity/source, stash capacity/overflow, locks, compare, bulk salvage, newest |
| Gear | Visible rig schematic and slot list, drag/select place, valid target info, stat tradeoffs, practice/preset |
| Item inspector | Art, rarity/glyph, type, source, implicit/affixes, roll ranges, unique rule limits, equip/lock/salvage |
| Passives | Tree/prerequisites, budget, fit/zoom, accessible list, preview and respec |
| Crafting | Target item, current vs possible rolls, cost/odds, confirm, outcome |
| Bestiary / journal | Silhouettes, mass/behavior clues, encountered/captured, source loot tables, boss tokens, lore |
| Automation | Mastered target, auto-winch thresholds, preference, stop rules, offline estimate/claim |
| Settings | Controls/accessibility, audio/haptics, motion, numbers, safe areas/text scaling, export/import, data/privacy |
| Season (POST) | New mechanic description, optional fresh-start profile, challenge and replay archive, migration policy |

### 10.4 Input and UX details
One-thumb reach zone: large central hold/release reel, utility buttons above/right with left-handed mirror option. The aim interaction uses drag in shaft or accessible tap target and Cast; click/focus keyboard cycles targets with label. Touch and pointer inputs captured only within active surface; avoid browser scroll while aiming but allow scroll in menus. If gesture ends outside scene or device interruption occurs, cancel safely not cast unexpectedly. No required rapid repetitive tap or multi-touch. Desktop Space reel/stop, 1/2 utility, mouse drag/release cast, directional target cycle and Esc pause/back; remappable. Pause immediate without continuing strain. Manual abandon with clear warning "release target; keep previous loot."

Feedback: spool rotates in response to progress; lever/handle shifts; chain depth, slack/tight posture and vibration-like visual cue; target lunge bends chain then recoils; high strain squeak and screen-edge pulse (low-motion alternative); shock glow interrupts animation; successful surface breach moment briefly frames creature, then reward fanfare and item beams. Separate projectile visual from actual deterministic latch timing. Hits and capture resistance shown through decrementing bar and grouped damage numbers; optional exact/hidden numbers. Tooltips define "pull", "resistance", "mass", "safe tension", "wear", "spectral echo". Unknown silhouette can show relative threat before cast; no trick failure without cue.

Audio: ambience with distant bells, cavern depth rumble, chain rattle pitch as taut, motor strain, snap warning, relief clank, creature roar, unique drop chime. Avoid sustained annoying high-tension sound; clear timer icon and caption cue for sound-dependent events. Separate music/SFX/UI volume; haptics optional. Motion reduction disables shake, zoom burst and flashing but preserves cues. Rendering effects should not affect simulation speed. Camera should not make user seasick: controlled easing and skip pan option.

## 11. Onboarding and engagement

First 10 minutes:
1. At the Fractured Verge, show the winch and one obvious slow Lantern Wisp. Teach drag/aim + release or tap target/cast. Guaranteed contact in simple tutorial.
2. Latch; visible primary reel instruction. Tension grows as target moves upward; teach release during one telegraphed surge. Forgiving failure and instant retry.
3. Creature breaches surface, satisfy loot explosion. Guaranteed useful hook/chain with visible tangible improvement.
4. Go to Gear; show part comparison, equip via drag or tap. Short second capture noticeably faster or safer.
5. Introduce a different creature (Shardback armor or thrash) and one selectable utility. Explain weak points/armor through direct encounter.
6. Pick first passive (heavy/storm/spectral). Free respec and practice. Tease rare boss item with visible source.
7. Fight introductory Chain-Eater and get guaranteed token. Unlock quick-repeat and safe auto-winch only after understanding ordinary tension.
8. Reveal Chart, Bestiary and next discovery. Optional prompts dismiss/replay.

Teach discovery through unfamiliar silhouettes, but provide danger cues before latch. The first build-defining item should be deterministic so new players see a real mechanical change. Returning summary shows only important recent loot, progression and pinned target. Player can ignore recommendations. No daily rewards designed to induce fear of missing out.

## 12. Seasonal and expansion strategy (POST)

Each season asks "What else is below, and what new extraction interaction does it enable?" Prefer a 16-week aspiration with adaptive schedule, no public promise until capacity is proven. Free seasons, optional larger paid expansions. New mechanics should work with old gear via shared tags/effects. Base game remains valuable. Cosmetic rewards earned via accomplishment, no paid RNG/battle pass or time-limited required grind.

Modes: Eternal profiles preserve rank, gear, materials, chart and skills. Opt-in Seasonal fresh-start isolated profile resets those within that profile; account cosmetics, achievements, collection, tutorial flags persist; build presets become templates not transferred gear. Eternal players can engage new seasonal content without restart; fresh-start challenge optional. End-season migration transfers distinct IDs/inventory once, preview overflow, documented temporary token conversion. Do not promise exact historical balance simulation: archive prior supported mechanics/encounters and cosmetic rewards under current compatible rules. No permanently missable gameplay rewards. No mandatory competitive infrastructure.

| Timing | Season / hook | Gameplay additions | Boss & chase items / permanent integration |
|---|---|---|---|
| M0 | The World Beneath | Casting, latching, tension, physical/lightning/spectral extraction | Core regions/Chart |
| M4 | The Drowned Kingdom | Magical currents shift trajectories and allow steering captured creature through treasure; drag redirect when supported; optional paths | Drowned Monarch; Chain of Drowned King (nearby treasure), Leviathan's Tooth (mass), Heart of Maelstrom (shock arcs through current); optional currents & underwater pools |
| M8 | The Mimic Infestation | Suspicious chests: inspect/open/restrain/feed; optional feed costs materials, stronger encounters with disclosed reward bands | Chest of Infinite Inconvenience; Hungry Hook, Midas' Mistake, Eye of Merchant; mimic contracts and treasure specialization |
| M12 | The God Below | Multi-stage colossal targets; break armor and establish 2–3 secondary auto/assist anchor points; checkpoint each stage | World Beneath the World; Chain of Atlas, God's Last Breath, Final Anchor; colossal endgame |
| M16 | The Parasite Bloom | Infection tags, parasites on target and bounded child captures, biological chain reactions | Nest giant; parasite equipment |
| M20 | The Clockwork Deep | Mechanical prey and specialized automation/gear | Clockwork boss; winch components |
| M24 | The Astral Abyss | Gravity, spectral prey, dimensional trajectory bends | Cosmic creature; phase hooks |
| Later | Grand Harvest / War Beneath / Department of Unclaimed Property / Endless Descent | Lures, cultivation, faction encounters, humorous contracts, modified chart endgame | Expand only when commercially and operationally justified |

### 12.1 Seasonal mechanic design boundaries
**Drowned Kingdom:** current vector influences horizontal hook/target position, shown by arrows and drift before cast. A player swipes/drag redirects between reel intervals or uses accessible directional control; does not require simultaneous touches. Currents add optional treasure path, not mandatory pixel precision. Shock arcs to eligible targets in current, not all scene infinitely. This is a good movement-model extension test, but may require more animation and usability work.

**Mimic Infestation:** treasure can show suspicious signals, player chooses open (fast uncertain encounter), restrain (predictable fight), feed (explicit material sacrifice; tougher but greater loot potential) or skip. No wagering/real-money currency or arbitrary hidden loss; feed outcome ranges/risks stated. Default no consuming equipped or locked loot. Mimics use existing extraction resistance with modified behavior. Great candidate for a low-art alternative first season experiment if current steering is expensive.

**The God Below:** colossal target has explicit anchor slots and armor phases; additional hooks are preset/automated with clear progress and fallback default. No need for multi-finger controls. Complete stage, bank rewards/record progression, resume later. Base simulation should be extensible for target IDs/phase state but not implement full multi-anchor before season.

Suggested season content per release: 1 signature mechanic, 2–3 build possibilities, 4–8 base parts, 8–12 uniques, 6–12 nodes, 3–5 creature variants and one boss; optional environment. Start smaller if necessary. Design a mechanic prototype first; if not fun, don't make full season assets. Gravehook's art budget may dominate; reuse rigs, creature behavior and scene elements. Challenges: capture first new specimen, complete specific tension/nearby-treasure combo, win seasonal boss, high-modifier chart, mastery bestiary. Rewards cosmetic chain/hook skins, rig ornaments, workshop trophies, journal stamps; available in archive.

## 13. Content targets and scope gates

| Content | Full slice goal | Release aspiration |
|---|---:|---:|
| Rig slots | 5 | 6 families incl. relics/lure |
| Manual actions | Aim/cast, hold/release, 1 utility | Add 2 utility, assisted target selection |
| Base gear | 12 | 25–35 |
| Affix definitions | 12 | 40–60 |
| Rule-changing uniques | 5 | 20–30 |
| Passives | 15–20 | 60–80 |
| Creature/object types | 5–7 | 15–20 incl. variants |
| Elites / bosses | 1–2 / 1 | 5–8 / 4–5 |
| Depths | 1 vertical scene | 3 + reusable endgame arena |
| Playtime | 30–60min, 10–15min test route | Meaningful 10–20h first progression; repeat endgame |
| Automation | safe auto-reel experiment | mastered contracts, conservative offline |
| Persistence | local profile and committed capture | versioned backup/export/import |
| Seasons | tiny current or mimic experiment only | no season required at release |
| Accessibility | keyboard/touch/pause/toggle | full requirements above |

Start even smaller for first toy test: one rig, one chain, three creatures, a boss, six item parts, no backend or actual long progression. Test casting and feel before making creature art and hundreds of loot items. Do not ship a long promised roadmap without validated development capacity.

## 14. Technical requirements and design handoff (not a ticket plan)

Suggested stack due to developer experience: pure deterministic TypeScript game domain, React responsive UI, PixiJS/Phaser-style 2D scene renderer. Verify exact renderer versions, input and packaging later. Build browser-first, local single-player. PC Steam wrapper and mobile adaptation via isolated host adapters when validated; no backend/account/cloud sync required in prototype. No dependency on live service for base progression.
 
Layer boundaries:
- **Domain:** simulation clock, deterministic RNG, aim/cast commands, target patterns, chain model, tension/wear/resistance, effect engine, encounters, progression, economy and loot.
- **Content:** versioned item/creature/behavior/contract/modifier registry with stable IDs, data schemas, tag taxonomy and reviewed custom effect operations.
- **Application:** state machine, input mapping, transactional inventory/rewards, persistence, suspend/resume, automation jobs, read selectors.
- **Renderer:** sprites, rope curve, particles, telegraph animations, parallax and interpolation from state/event feed; no reward decisions or domain mutations inside visual physics.
- **UI:** React panels and controls through semantic commands, responsive layout, keyboard/touch and inspector.
- **Platform:** storage, export/import, optional Steam achievements/cloud or mobile haptics/store; adapters independent of game logic.

Entity sketches: Profile(id, mode, schemaVersion), Rig(slotItemIds, preset), ItemInstance(id, defId, mods, flags, provenance), CreatureDef(id, massClass, behaviorIds, armor, resistance, pool), TargetInstance(id, defId, pos, resistance, phase), CaptureAttempt(id, targetId, seed, state, position, tension, durability, eventRoot, rewardTransactionId), ContractRun(id, objectives, capturedIds, committedRewards, checkpoint), ChartProgress, Bestiary, OfflineJob(snapshot, timestamps, claimId), SeasonManifest. IDs remain stable across updates; state and content version separate. Physical target ID cannot be independently latched twice unless authorized anchor mechanic. Commit reward and completion atomically.

Deterministic step target 20–30Hz with interpolated rendering, up to 60fps. Use simple bounded motion/collision tests in logical coordinates; renderer owns visual rope spring and particles. Visual and gameplay RNG separate. Stable ordering of collision/timing/effect events; unit/tunable values in shared domain schema. Use effect operations trigger → condition → target selector → operation → magnitude → per-root/cooldown bounds. Event order candidate: input → movement/aim/cast collision → behavior and tension → damage/resistance → phase/secondary effects → terminal capture/failure → reward transaction. If surface completion and break in same tick, proposed rule prioritize completed capture if all haul conditions were met before failure; otherwise break; formalize and test. No full physics engine needed for domain.

High priority tests:
- Aim/projectile/range/first collision invariance across viewport sizes and frame rates; pointer interruption; tap assist eligibility.
- Latch armor and weak points, mass/pull formula, tension and release, stress break, recovery/escape, phase transitions and pause.
- Child hooks target uniqueness, bounded event queue, rewards exactly once; no phantom captures, duplicate item IDs or negative resources.
- Loot weight/affix validity, crafting and lock constraints, contract checkpoint and resume, repeat and offline reward idempotence, clock rollback, season migration.
- UI narrow screen, left/right thumb modes, keyboard only, toggled hold, safe area and device suspend; 30fps and 60fps deterministic parity.
- Headless simulations measure clear time, tension distribution, chain break rate, damage/resistance and rewards, build variety, difficulty and acquisition time. Test randomized valid combinations with property invariants.

Performance: target smooth 60fps, acceptable low-end 30fps; cap target count, rope visual segments, child hooks, floating text, particle systems and event budget; avoid continuous heavy CPU when paused/menus/background. Test CPU/memory/thermal behavior on midrange phone and desktop. Preserve UI legibility at narrow widths; use image atlases and lazy load deeper region assets. Audio/haptics optional and never required.

Save/persistence: autosave after committed capture and contract transitions, backup last good, schema validation/migration, export/import, safe recovery with clear message, no arbitrary code execution from imports. Persist settings. Browser storage may be cleared; don't claim cloud backup until implemented. Offline aggregate job separate from active combat resolution. Local-first privacy; telemetry only if disclosed, necessary and appropriately consented. Track assets/font/music licenses; no generated mockup as deceptive store screenshot.

AI workflow: document glossary, gameplay events, schemas and effect contract in repository; agents implement capabilities via shared operations and add item/creature definitions/tests through registry. Novel mechanic requires design review + regression coverage. Use behavior and gear fixture sets. Avoid massive singleton game object, rendering-authoritative collisions for rewards, duplicated damage equations, agent-generated endless content without tests, unversioned saves or arbitrary plugin code.

## 15. Commercial release and marketing

Browser toy test and private playtests first. Bring forward Steam page/demo once a clip shows the complete visual hook: cast → lock → tense pull → colossal breach → satisfying loot burst → equip upgrade. Showcase new rig builds changing the extraction behavior. Portrait footage can be short-form marketing and mobile usability proof even if commercial PC release first. Use real in-engine gameplay in store materials and generated art only as clearly labeled concept reference.

Suggested premium pricing hypotheses: Steam $14.99–$19.99, Early Access $9.99–$12.99 if appropriate, premium mobile $4.99–$9.99, free seasons, optional substantial paid expansions $7.99–$14.99, optional non-power cosmetic packs assessed post-launch. No ads, purchasable hooks/energy advantage, loot boxes or battle pass at release. Market/finance assumptions require testing actual demo conversion and capacity; not sales predictions.

Potential expansion: new abyss with distinct environmental physics, several large creature families and a new endgame layer; cross-compatible gear unless explicitly themed restrictions. A smaller update might add a migration event, one elite and three interesting uniques without new art biome. Marketing can use unexpected capture chains, rare silhouettes, loot bursts and creature reveals. Build-in-public fits a solo dev showing toy polish, sprite progress and new build discoveries.

## 16. Validation, risks and open decisions

| Risk | Test / mitigation |
|---|---|
| Repetitive reel loop | Prove core toy before loot; compare creatures with distinct pressure patterns and hook archetypes; automation removes mastered chores |
| Precision frustration on mobile | Generous aim, tap assist, forgiving timing, safe pointer cancellation, target readability and toggled hold |
| Tension feels arbitrary | Show force/surge cue and safe bands, stable deterministic formula, diagnostic readout, no invisible spikes |
| Too much loot handling | Filter/auto-store, small salient drops, lock/bulk salvage, persistent overflow |
| Looks like fishing but lacks ARPG depth | Require three mechanically distinct builds and targeted unique interactions before content scaling |
| Too passive after automation | Active frontier, meaningful high-risk steering/timing, optional manual and auto modes |
| Visual/animation costs | Modular art and reusable behaviors, scope to one scene and a few silhouettes in slice |
| Repetitive UI or giant chain clutter | Prioritize vertical playfield, thin child visuals, clear camera and HUD; separate Gear mode |
| One dominant loot farm | Compare reward/minute by family and risk; unique sources keep multiple regions relevant |
| Seasonal delivery overloaded | Reuse environments/behaviors, smaller updates, registry/migration first, no hard public deadline |
| Offline/save exploits or lost progress | Atomic IDs, backup, cap timestamps, no multiplayer economy, explicit resume behavior |
| Controls don't convey physical weight | Sound/rope animation, reel acceleration/recoil, user testing of feedback independent from progression |

Initial external playtest (5–10 people, then iterate): observe no-guidance first cast/latch/haul; ask what tension means, whether they can stop/recover, what the last loot changed, what target they want next. Run phone and desktop. TUNABLE gates: ≥80% successfully understand reel/release in first few minutes without verbal coaching; ≥60% voluntarily do another capture/contract after first boss; ≥50% try an alternate rig/build; at least 3 distinguishable effective loadouts can beat slice without exploit; no repeated unintended casting or inaccessible control. Track elapsed time, failures/reason, manual activity, second build, target selection, unique interest and short-session success. These are proposed internal decision gates, not industry benchmarks. If players only enjoy reward animation and dislike repeated extraction, redesign core toy before more content.

**OPEN:** Choose exact camera design (fixed arena vs scrolling), hook targeting assist and aim feel, rope approximation, tension gain and relief sweet spot, resistance/distance interaction, per-contract or per-capture chain recovery, automation ceiling, loot counts/time-to-chase, whether lure is reusable item or modifier, final creature art pipeline, how much of archive is needed, package/browser/Steam path, title/name clearance and pricing. The slice is the place to measure, not hardcode large production assumptions.

## 17. Handoff checklist

1. Confirm proposed game identity and settle core hook/reel/relief/haul semantics; flag any revised decisions.
2. Separate ultra-small toy experiment and full vertical slice from release and post-launch aspirations.
3. Specify actual deterministic simulation/state-machine architecture, content schemas, commands, event order, capture/economy transactions and save migration.
4. Create implementation milestones and tickets for core toy, tactile feedback, enemies, progression, loot, gear screen, passive tree, persistence, practice and tests; include acceptance criteria and dependencies.
5. Prototype portrait mobile controls at actual device size early; schedule accessibility/gesture cancellation and desktop parity tests.
6. Establish art modularity and placeholder plan; build headless balancing harness and quantitative/qualitative playtest process.
7. Defer automation content breadth and all seasonal world mechanics until core captures and equipment experimentation earn replay. Use a tiny current or mimic experiment as architectural/creative validation.

This is a detailed high-level product specification, not a tested implementation or validated commercial forecast. The first and most important milestone is proving the feel of casting, straining and hauling something extraordinary out of the abyss.
