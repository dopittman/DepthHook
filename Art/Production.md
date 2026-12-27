# Verge asset production

The four PNG masters in this folder are the original outputs from the built-in ImageGen tool. The game ships smaller WebP files. Each can be repainted or replaced independently. All four briefs used original descriptions without a reference image. No third-party illustration was imported. The historical SVG sprites remain available to the cast scene. The visual authoring source for the cavern boundaries, poses and breach treatment is `src/dive-renderer.ts`, `src/underwater.ts` and `dive.css`.

| Master | In-game export | Production settings and use |
|---|---|---|
| town-winch-master.png | town-winch.webp | WebP quality 80, 1152 × 768. Crop around the suspended hook in the surface workshop. |
| brass-hook-master.png | brass-hook.webp | Preserve alpha, 144 px wide, WebP quality 85. Draw at 15 × 21 world units and attach the main chain at the hook. |
| verge-wisp-master.png | verge-wisp.webp | Preserve alpha, 192 px wide, WebP quality 85. Show the silhouette in the encounter, target preview and breach receipt. |
| verge-shale-master.png | verge-shale.webp | WebP quality 80, 384 × 384. Sample four-by-four reusable patches inside solid collision tiles. Keep the rim free for the edge highlight. |
| breach.wav and breach.dat | breach.mp3 | Original 1.4-second Sound effect and continuation source. MP3 quality 3. The successful bank shows the receipt with sound off. |

A Wisp drifts at rest, shows a ring on latch, and pulses faster in a surge. The body comes up the same chain as the hook. The receipt lifts the specimen into the case on a successful bank. Reduced motion removes the pulse, rock and rise. The main chain has a dark outline, the echo uses a separate pale line and ring, and the copper seam and iron grate use distinct markings.

The town brief started at 18:42 project-local time. The portrait integration capture completed at 18:47. Wisp and hook generation took 58 seconds in parallel. The solid shale pass took 21 seconds to generate. Source export, runtime integration and the first portrait check took approximately three further minutes for that cavern stretch. These are elapsed times for one small batch using existing collision, camera and lighting code. They exclude human review and rework following playtests.

## Source prompts

**Town.** Create an original wide landscape establishing shot for Gravehook, a grim coastal salvage game. Hand-painted gouache game environment with strong clean silhouettes and tactile etched detail. A small dockside town workshop built over a flooded stone mineshaft at dusk. Prominent weathered copper winch on the right, heavy iron hook suspended over the dark water in the middle, forge window and riggers’ huts left, light warm brass against deep bottle green stone and charcoal water. Readable composition at small phone size. Wide 3:2 image suitable for cropping to a shallow scenic banner. No people, text, lettering, UI, logos or frame.

**Wisp.** An original game sprite of one underwater Wisp from a dark coastal salvage game. A little luminous pale turquoise bell-shaped deep sea organism like a tiny glass siphonophore, tilted diagonal, with a distinctive heart of soft amber light and three swept trailing tendrils. Hand-painted gouache, graphic heavy silhouette and warm edge highlights. Isolated, entire creature visible against actual transparent background, centered, generous padding, reads clearly at 32 pixels, no shadows on floor, no environment, no lettering. Square composition.

**Hook.** An original game sprite for Gravehook: one distinctly C-shaped brass iron salvage hook pointing barb upward on the right with a top eye bolt and one short blue patinated shackle at twelve o'clock. Industrial maritime relic with a big clean brass silhouette, dark steel bevels with crisp pale edge lights, hand painted gouache. Front elevation, vertical, cutout on actual transparent background; centered square composition with the entire hook and eye visible. Must read clearly at 30px. No chain extending beyond the frame, no text, other objects or environment.

**Shale.** Seamless square game environment material for the solid stone walls of an ancient flooded mine. Flat orthographic face of dark olive charcoal shale blocks with layered natural striations, tiny worn rivets, sparse oxidized copper mineral seams and chipped pale limestone edges. Broad quiet connected shapes, hand painted etched gouache game illustration. Even flat underwater lighting, muted cool greens, low contrast. Tileable on all four sides. Full bleed, no tunnel, openings, objects, subjects, creatures, letters or UI.

**Breach.** Close perspective, a small submerged salvage winch lifting a catch into its specimen case. One damp chain clack, a short water splash, a soft brass latch closing and a brief tail of droplets. Original dry game sound effect with a clear onset and a quiet end. No speech or music.

## Aquatic creature models

The playable actors use original posed meshes authored in [creature-meshes.mjs](../scripts/creature-meshes.mjs). The bodies, membranes, eyes, teeth and plates are shaded and rendered from eight camera-relative headings. The bell pulse, traveling spine bend, fin sweep and jaw opening are driven by each species’ rig. The single Wisp painting above records the earlier slice.

Run `node scripts/model-creatures.mjs` with Node.js and FFmpeg with libwebp to rebuild [the atlases](creatures). Pass one or more model IDs to rebake individual animals. Each lossless 1024 × 1024 WebP contains eight 128 px columns of stroke phases and eight rows starting east and turning clockwise. The Gutfin’s fins and Chain-Eater’s mouth are extended at column 2 and closed at column 6, counting from zero. The game uses those poses for its warning and attack cues. Regional quarry colors and field marks identify the named forms of the underlying species.

After building, `node scripts/preview-creatures.mjs` produces an [eight-second turntable](../packages/media/creature-swims.mp4). The browser check `node scripts/creature-check.mjs` inspects every pose and verifies facing, movement and animation on live actors.

## Submerged cavern materials

The four flooded-mine backdrops, the basalt color surface and the winch, landing, Bell and reliquary cutouts are original generated artwork. The shaft practice image uses the Verge painting and winch. The rear paintings scroll behind the playable rock surface. The foreground color and relief share world coordinates, including the seeded turns and opened passages.

Run `node scripts/bake-cavern-materials.mjs` to rebuild the cavern and hardware materials with FFmpeg. The procedural environment uses linear radiance and an equirectangular RGBE encoding. The specular probe contains nine GGX-filtered mip levels. A separate cosine-convolved image supplies diffuse irradiance. The browser decodes both locally. Run `node scripts/model-creatures.mjs --materials` to bake the creature surfaces from the same poses as the color atlases. Red and green store the normal direction, blue stores roughness and alpha stores silhouette coverage.

`node scripts/model-creatures.mjs --albedo` bakes unlit pigment and authored emission for the third lighting buffer. `node scripts/model-creatures.mjs --inspect` checks alignment with the normal maps across all 768 poses. The plated Chain-Eater, membranous Wisp and fork-tailed Gutfin preserve their attack and swimming poses through all three bakes. The three original ledge cutouts use the same material generator as the winch. The renderer feathers their bases into the illuminated rock.
