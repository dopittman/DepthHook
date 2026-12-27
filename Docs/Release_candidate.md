# Gravehook local candidate

## Play

Open the macOS app produced by `npm run package:mac`, or run `npm start` for the browser edition. The workshop links contracts, equipment, people and the explored chart. Bank the Chain-Eater to open the Hollow Depths, the Mawspawn to open the Ossuary, and the Saint to enter the Veil.

The short demo lives at `/demo.html`. Its objective is to bank a Wisp and fit the first upgrade. The demo has a separate local save. Export it from **Save files**, open the full game, then import and confirm to carry that gear forward. Importing replaces the current local profile. Cancel keeps the current profile.

Use the build ID under **Build & credits** when reporting a problem. Include the region, rig, input, device, expected result and last action. A dive trace from the controls records the seed, tick-stamped commands and encounter state. A save export lets the developer reproduce workshop or recovery issues. Use the existing project conversation for local candidate feedback.

## Store description draft

Steer a salvage hook down through a flooded mining town’s shaft. Every turn changes the path your catch must take home. Hook a thrashing creature, ease off when the chain strains, and bring it back to the winch. The gear you fit in town can open a shortcut, break armor or let you haul two creatures on the same line.

Follow that line through the Verge, Hollow Depths and Ossuary to find what holds its other end. Return to a discovered landing in the diving Bell, choose what to do with the speaking Witness, or revisit a familiar dive with a different rig. Once you master a route, you can leave a line fishing while you are away.

## Reproducing the build

- `npm test` exercises the domain, campaign, equipment and saves. `npm run check` runs the live browser journeys. `npm run check:cast` covers the historical renderer comparison.
- `node scripts/expedition-check.mjs --journey` starts empty and banks all four bosses on one keyboard profile. Add `--portrait` for touch. The separate `--bridge` check starts with an earned Jaw and landing and verifies crossing from the Verge into the Hollow.
- `npm run economy` compares seeded extraction routes and token acquisition. `node scripts/demo-check.mjs` exercises the demo endpoint and transfer into the full game.
- `node scripts/capture-slice.mjs` captures a live descent, bank and upgrade, three screenshots and a replay trace under `packages/media/`. Set `GRAVEHOOK_MEDIA_DIR=packages/media` when running `node scripts/build-check.mjs` to capture the three rig demonstrations.
- The shipped manifest contains the content-derived build ID, per-file digest and save schema. The native bundle includes the same ID. The isolated macOS startup test uses `packages/Gravehook.app/Contents/MacOS/Gravehook --host-check`.
- Original art and sound production records are in [Art/Production.md](../Art/Production.md). Runtime notices ship with the package. The desktop candidate uses an ad hoc local signature.

## Publication gates

Human playtests and subsequent tuning follow development at the developer’s request. Verify the clean install, offline relaunch, file panels and sustained performance on the chosen release hardware. Confirm supported operating systems, title, asset disclosures, pricing, customer support address and release approval with the developer before distributing a commercial build.

Steam reviews the store presence and the playable build. The build checklist includes launching the uploaded build through the Steam client. Record the tested branch, depot and build ID when access is available. [Valve’s review process](https://partner.steamgames.com/doc/store/review_process)

The developer owns the Steamworks account, app credit and publication decision. Use the current partner documentation when scheduling submission. [Steam Direct fee](https://partner.steamgames.com/doc/gettingstarted/appfee)

The macOS packager retains a ZIP per content and native host revision in `packages/`. Preserve the candidate ZIP and export a save before an update. For a failed upgrade, first export the raw recovery copies if the workshop reports an unreadable profile. Use **Export pre-import backup** to retrieve the copy kept before a confirmed import. Restore that JSON through the preview and confirmation flow. Older database clients refuse newer stores.

The four capsule layouts reuse the original town painting and game title. Rebuild them with `node scripts/store-capsules.mjs`. Draft header, small, main and vertical PNGs are under `packages/media/`. [Valve’s store asset specifications](https://partner.steamgames.com/doc/store/assets/standard)

The build includes `content-inventory.json` with stable item IDs, source bosses, slot effects, affix ranges, passives, named quarries, sets and map gates. Gameplay owns encounter and item rules. UI owns the workshop and chart presentations. The primary owns the ledger, integration gate and versioned package. Use `node scripts/cut-trailer.mjs` after recording all four gameplay clips to prepare the silent 1280×720 gameplay trailer.

## Local candidate files

Build `0.1.0-7372e2138970` targets Apple Silicon Macs running macOS 14 or later. The archive passed local signature verification, offline startup, checkpoint persistence and native JSON export after a clean extraction. [macOS archive](../packages/Gravehook-0.1.0-7372e2138970-mac-arm64-0254343c37.zip) · [Gameplay trailer](../packages/media/gravehook-gameplay.mp4)

### Underwater chain update

Build `0.1.0-8794e2a87467` adds jointed link motion and hook contact to the playable dives. Run `node scripts/chain-check.mjs` after building for the live descent, reversal, floor contact and Wisp haul. [Updated macOS archive](../packages/Gravehook-0.1.0-8794e2a87467-mac-arm64-0254343c37.zip) · [Chain movement clip](../packages/media/submerged-chain.mp4)

### Eight-direction creature update

Build `0.1.0-e2a0216c5ea0` includes the modeled swimming creatures and the prior underwater chain update. It records new Verge traces as v3 and regional traces as v2. [Apple Silicon archive](../packages/Gravehook-0.1.0-e2a0216c5ea0-mac-arm64-0254343c37.zip) · [Eight-direction model preview](../packages/media/creature-swims.mp4)

## Cinematic rendering candidate

Build `0.1.0-814cc877e643` contains the independently reviewed lighting, creature and terrain changes. The three matched captures cover the Wisp, Gutfin and Chain-Eater. The game keeps its existing save origin and replay formats. [Rendering evidence](Rendering/Review.md) · [macOS archive](../packages/Gravehook-0.1.0-814cc877e643-mac-arm64-4bfdd63337.zip)
