# Gravehook rendering review

## Matched portrait views

The top row shows the original scene at revision `3282679`. The bottom row shows the same three encounters through the Metal renderer. Each panel occupies 370 × 430 CSS pixels within a 390 × 844 portrait viewport. The individual captures are 740 × 860 pixels. The comparison checks the simulation tick, phase, hook position, target positions and projected hook center against the stored baseline.

![Wisp, Gutfin and Chain-Eater before and after the lighting upgrade](comparison.png)

| Encounter | Recording | Tick |
|---|---|---:|
| Wisp | verge-swimming-wisp-v3 | 39 |
| Gutfin | verge-left-fork-v2 | 95 |
| Chain-Eater | verge-deep-room-v2 | 212 |

## Rendering and reproduction

The GPU pipeline combines a linear HDR environment, roughness-filtered specular and diffuse irradiance, mapped creature and equipment surfaces, local contact shadows, short screen-space reflections and atmospheric scattering. The eye positions and chain joints come from gameplay snapshots. The far architecture, upper rock strata, underwater shelf and equipment occupy distinct visual planes. Emissive creatures supply their own pigment and emission mask. The final passes apply temporal antialiasing, depth-rejected velocity blur, thresholded bloom and an ACES-style display curve. Reflection rays that leave the captured surfaces sample the environment. The final canvas is SDR.

The Canvas fallback uses the same terrain, equipment and creature art with cached normal-based highlights. Reduced motion disables sampling jitter and motion blur and stabilizes the water and distant scenery. Losing the GPU context switches to Canvas. Controls continue receiving events through the gameplay canvas.

After `npm run build`, run `GRAVEHOOK_METAL=1 GRAVEHOOK_REVIEW_MOTION=1 node scripts/render-review.mjs review` on a Mac with Chrome. The three scenes, the contact sheet, camera metadata, renderer diagnostics and playback clip are written to `packages/render-review/`. For the software fallback, run `GRAVEHOOK_REVIEW_QUERY=lighting=canvas node scripts/render-review.mjs software`. Run `GRAVEHOOK_METAL=1 node scripts/performance-check.mjs` for hardware timing. The motion clip is encoded at 25 fps. The harness separately drives the renderer at 30 and 60 fps and compares both full terminal snapshots and event histories.

## Verification

Keyboard and portrait touch exercised the campaign and its bank, workshop and reload paths. The Wisp haul finished on tick 192, the Gutfin latch on tick 97 and the Chain-Eater latch on tick 216 at both presentation rates. The regional renderer loaded each biome and released its source canvas and lighting overlay on disposal. A forced context loss preserved pointer hit testing. Frozen reduced-motion GPU captures were byte-identical.

The Apple M1 Pro benchmark sampled 420 frames over two viewports and three scenarios. The Metal path reached at most 9.3 ms at p95, with one 33.4 ms desktop spectral frame. The Canvas path reached at most 16.8 ms at p95. The portrait runs used desktop browser emulation. The developer owns the physical phone and thermal playtests after the development checkpoint.

## Independent review

Two reviewers assessed their assigned criteria. The art reviewer scored the first Chain-Eater view 5/10 for cohesion and the first Gutfin view 7/10 for phone readability. Subsequent passes revised the models, water depth, contact edges and lighting. The final art review awarded 9/10 for material cohesion, depth and lighting, and hook, prey and route legibility on each of the three matched views. It noted a mildly square Wisp ledge corner and weaker floor separation at the far left of the Chain-Eater room.

The technical reviewer awarded 9.2/10 for lighting and materials, 9.1/10 for temporal stability and real-time rendering, and 9.4/10 for gameplay and portrait input. The reviewer reproduced the original regional overlay leak, confirmed teardown after the fix, forced a context loss and inspected the frozen reduced-motion output.

Build `0.1.0-814cc877e643` was served over the existing Wi-Fi origin. Its 160-entry manifest matched the local build, and the served radiance probe matched byte-for-byte. The signed Mac archive passed verification after clean extraction. Offline WebKit loaded the HDR path, advanced the isolated profile from revision 11 to 12, and exported a valid save. All 158 domain and profile tests, the integrated campaign checks and the historical cast checks passed. [30 and 60 fps encounter capture](../../packages/render-review/refined-30-60.mp4)
