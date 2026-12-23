Status: CLAIMED 2026-12-23T10:46Z
Needs: none
Touches: assets/3d/**, tools/blender/**, apps/web/public/3d/avatar/**, apps/web/public/3d/props/**
Model: Opus 5.6 · high — first-time look of the characters the user cares about most; modelling taste can't be fully specced
Chain: no
Deploy: no
Read: docs/spec/art-kit.md, docs/ref/, skills blender-mcp-craft and asset-sourcing when available

# P11 · Avatar 3D: nhân vật, tóc, trang phục, chuyển động (Blender)

Runs on the user's own computer (Claude Code local, Blender open with MCP). In a cloud session there is no Blender: say so and stop without claiming.

## Goal
A big wardrobe of irresistible mini characters that teenagers want to be and laugh about: vinyl-toy bodies, drawn faces full of expression, sculpted hair, lots of outfits with a Vietnamese soul, a touch of other cultures and some silly ones. They run, jump, pose and react convincingly. This is the face of the product; make it portfolio quality.

## Fixed
- Names, units, budgets and slot indexes as in docs/spec/art-kit.md, and its Direction. Shapes, colours, details and jokes are yours: be inventive, the user asked for it.
- Build on KayKit's CC0 rig, rest pose and clips so movement is professional from the start. Keep or reshape its bodies as far as it helps; the result should read as Harre's own modern students, not fantasy heroes. Author only the clips KayKit lacks (Pull_*, Peek, Cover_Eyes, Crouch_Idle, Dance…), or retarget them from the CC0 library.
- Work order: design the head, face atlas and body until ONE boy and ONE girl are truly lovely (try at least 3 different head/eye/mouth proportions, compare them on one sheet, pick the best). Show the user that sheet with 6 expressions, then carry on unless they object. Then hair, outfits, hats and accessories in batches; then clips and poses; then `props/yard.glb`.
- 36 outfits come from about 10 well-made garment bases (shirt, tee, jacket, robe, dress, onesie, trousers, shorts, skirt, shoes) with real differences in cut, layers, print and trim, not recolours. Batches of 6, each checked before the next.
- Push finished batches as you go (the file grows, names stay), so the other phases can use them.
- Blender economy: put the build in scripts under `tools/blender/` (parameters at the top, re-runnable) and run whole scripts instead of many small calls. Check with numbers first (triangles, bones, unweighted vertices, bounds). Look through one contact sheet per round, rendered small (≤ 512 px per view); no single viewport shots. Spend freely on what is seen (face, hair, clothes), little on what isn't.
- Commit scripts and exported GLBs; keep .blend files only if under 20 MB in total.

## Done when
- [ ] `node tools/blender/check-avatar.mjs` (you write it, with gltf-transform) passes: every node and clip name in art-kit.md present, budgets met, ≤ 24 bones, no unweighted vertices, `extras.speed` set
- [ ] sheet A: all 36 outfits, front and three-quarter, with all 20 hairstyles spread across them; sheet B: every hat on 3 hairstyles; sheet C: Run, Jump, Peek, Pull_Strain, Caught, Dance_A at 4 frames each and every pose; sheet D: 16 expressions on both faces. `critic` judged them against art-kit.md Direction and its defects are fixed
- [ ] a script poses every outfit through 8 extreme frames and reports 0 skin-through-cloth and 0 hair-through-hat triangles beyond 3 mm
- [ ] files committed under apps/web/public/3d/, sources credited in assets/CREDITS.md

## Not now
- anything in the web app; the runtime is P12

## Log
