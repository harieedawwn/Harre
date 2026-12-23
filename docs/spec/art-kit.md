# 3D art kit (contract between the Blender phase, the 3D runtime and every screen that shows an avatar)

## Look
A toy diorama seen in late-afternoon light: chunky rounded shapes, soft bevels, clean matte colours, no outlines, no noise textures. Same family as KayKit (docs/ref/kaykit-base.jpg), more modern and cuter. When `docs/ref/avatar-sheet.*` or `docs/ref/map.*` exist, they are the approved target and win over this text.
Projectors wash out dark pictures: every scene stays bright and high-contrast. Suspense comes from camera, staging and timing, never from a dark screen.

## Sources (CC0, pinned; clone into a temp folder, commit only what ships, credit in assets/CREDITS.md)
| What | Repo (github.com/…) | Commit |
|---|---|---|
| Rig, base bodies, 76 clips (Idle, Walking_A–C, Running_A/B, Running_Strafe_L/R, Jump_Start/Idle/Land/Full, Dodge_*, Cheer, Hit_A/B, Interact, PickUp, Throw, Sit_Floor_*, Sit_Chair_*, Lie_*) | KayKit-Game-Assets/KayKit-Character-Pack-Adventures-1.0 | 672074b |
| Houses, roads, cars, bush, hydrant, bench, street lights, bins | KayKit-Game-Assets/KayKit-City-Builder-Bits-1.0 | 6397691 |
| Shelves, tables, couch, beds, cabinets, rugs, lamps, books | KayKit-Game-Assets/KayKit-Furniture-Bits-1.0 | 96d5930 |
| Kitchen, crates, food, walls, floors | KayKit-Game-Assets/KayKit-Restaurant-Bits-1.0 | 153c8a7 |
| Fences, gates, benches, trees, lanterns (skip graves, bones, coffins) | KayKit-Game-Assets/KayKit-Halloween-Bits-1.0 | 6dc69bf |
| Trees, grass (check the licence of each file before use) | KenneyNL/Starter-Kit-City-Builder, KenneyNL/Starter-Kit-3D-Platformer | HEAD |
| Extra CC0 locomotion (crouch, sneak, dance…; needs retargeting) | J-Ponzo/gltf-universal-animation-library | e24c23c |
Movement references: three.js example `webgl_animation_skinning_blending`; pmndrs/ecctrl (MIT) for acceleration and turning.

## Units
Metres, Y up, characters face +Z in the GLB, origin at the feet, 1 avatar ≈ 1.15 m tall. Head (with hair) 38–42% of the height: big, not a bobblehead.

## Avatar code
`packages/core/src/avatar.ts`: 8 base-36 characters `body skin hair hairColor outfit hat face back`, e.g. `10372041`.
| Slot | Values | Content |
|---|---|---|
| body | 0–1 | 0 boy, 1 girl (face and lashes; same proportions, so every outfit fits both) |
| skin | 0–3 | natural tones |
| hair | 0–b (12) | 0–5 usually boys, 6–b usually girls, anyone may pick any. Real hairstyles with volume and a clear silhouette: side part, two-block, curly, undercut, messy, cap-friendly short; bob, ponytail, twin tails, long straight, bun, braid |
| hairColor | 0–5 | black, dark brown, chestnut, honey, ash, one playful colour |
| outfit | 0–b (12) | white school shirt with trousers, school shirt with skirt, hoodie, varsity jacket, tee with shorts, dungarees, sweater, tracksuit, áo dài, raincoat, football kit, cardigan with dress |
| hat | 0–9 | 0 none; cap, backwards cap, bucket hat, beanie, nón lá, headphones, beret, straw hat, bow |
| face | 0–5 | 0 none; round glasses, square glasses, sunglasses, sport goggles, mask |
| back | 0–5 | 0 none; school backpack, small backpack, tote, scarf, cape |
The server picks a random valid code on join (boys' and girls' parts combine sensibly); unknown characters clamp to 0. Codes are cosmetic and public.

## Files (names are the contract; `.glb`, meshopt-compressed, one atlas ≤ 1024² WebP)
`apps/web/public/3d/avatar/`
- `avatar.glb` ≤ 1.3 MB: one skeleton `Rig` with deform bones only (KayKit names and rest pose kept, so its clips play without retargeting) and skinned meshes `body_0 body_1 hair_00…hair_11 outfit_00…outfit_11 hat_01…hat_09 face_01…face_05 back_01…back_05`. One shared material. Vertex colour R marks skin and G marks hair, so the runtime tints them. Hair has a part that hides under hats: `hair_XX_top` (child node); a hat hides it. Eyes can blink.
- `clips.glb` ≤ 700 KB: `Idle Idle_Look Walk Run Run_Fast Jump_Start Jump_Air Jump_Land Hop Cheer Wave Clap Sit_Floor Crouch_Idle Peek Cover_Eyes Startled Caught Pull_Idle Pull_Strain Fall_Over Dance`. In-place (no root travel). `extras.speed` on Walk, Run and Run_Fast is the ground speed in m/s at timeScale 1 where feet don't slide.
- Budget: a dressed avatar ≤ 4,000 triangles; ≤ 24 bones.
`apps/web/public/3d/props/yard.glb`: pieces the CC0 packs lack, nodes `school_front school_gate flag_pole tree_round tree_tall slide swing sandbox bike_rack planter_box parasol_table food_cart water_tank banner bush_big`.
`apps/web/public/3d/map/<id>.glb` ≤ 3 MB, ≤ 120k triangles, ≤ 90 draw calls after instancing/merging.

Until `avatar.glb` lands, the runtime uses KayKit's own Mage/Rogue/Knight/Barbarian bodies behind the same API; swapping is a file change.

## Movement (what makes it feel real)
- Speed eases in and out (accelerate ~0.25 s, brake ~0.2 s); no constant-speed sliding between points. Turn rate limited, body leans into turns, head looks toward the target first.
- Idle ↔ walk ↔ run cross-fade by actual speed, phase-matched; clip timeScale = speed / `extras.speed`. Planted-foot drift ≤ 6 cm per step at constant speed.
- Paths are smooth curves around obstacles, characters keep apart from each other, and stops have an anticipation and a settle.
- Every character has a random phase, a slightly different pace and its own idle habit, so a crowd never moves in sync. Blinks every 2–6 s.
