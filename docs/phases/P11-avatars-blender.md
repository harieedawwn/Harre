Status: TODO
Needs: none
Touches: assets/3d/**, tools/blender/**, apps/web/public/3d/avatar/**, apps/web/public/3d/props/**
Model: Opus 5.6 · high — first-time look of the characters the user cares about most; modelling taste can't be fully specced
Chain: no
Deploy: no
Read: docs/spec/art-kit.md, docs/ref/, skills blender-mcp-craft and asset-sourcing when available

# P11 · Avatar 3D: nhân vật, tóc, trang phục, chuyển động (Blender)

Runs on the user's own computer (Claude Code local, Blender open with MCP). In a cloud session there is no Blender: say so and stop without claiming.

## Goal
A wardrobe of cute, well-made mini characters that a class of teenagers is happy to be: short body, fairly big head, real hairstyles, proper clothes, boys and girls. They run, jump and cheer convincingly. This is the face of the product, so finish matters: clean silhouettes, soft bevels, hair with volume and strands grouped into shapes, collars, pockets, soles, straps; a friendly face with expressive eyes, no dead stare.

## Fixed
- Files, node names, clip names, budgets, slots and units exactly as in docs/spec/art-kit.md. Everything else is yours.
- Build on KayKit's CC0 rig, rest pose and clips so movement is professional from the start. Keep or reshape its bodies as far as it helps; the result should read as Harre's own modern students, not fantasy heroes. Author only the clips KayKit lacks (Pull_*, Peek, Cover_Eyes, Crouch_Idle, Dance…), or retarget them from the CC0 library.
- If the user attaches a concept image, save it as `docs/ref/avatar-sheet.<ext>`: it is the target.
- Work order: one boy and one girl fully dressed, sheet to the user, continue without waiting unless they object; then the rest of the wardrobe; then clips; then `props/yard.glb`.
- Blender economy: put the build in scripts under `tools/blender/` (parameters at the top, re-runnable) and run whole scripts instead of many small calls. Check with numbers first (triangles, bones, unweighted vertices, bounds). Look through one contact sheet per round, rendered small (≤ 512 px per view); no single viewport shots. Spend freely on what is seen (face, hair, clothes), little on what isn't.
- Commit scripts and exported GLBs; keep .blend files only if under 20 MB in total.

## Done when
- [ ] `node tools/blender/check-avatar.mjs` (you write it, with gltf-transform) passes: every node and clip name in art-kit.md present, budgets met, ≤ 24 bones, no unweighted vertices, `extras.speed` set
- [ ] sheet A: 12 dressed characters front and three-quarter covering all hair and outfits; sheet B: every hat on 3 different hairstyles, no hair or scalp through a hat, no skin through clothes; sheet C: Run, Jump, Peek, Pull_Strain, Caught at 4 frames each, no broken deformation. The `critic` agent compared A with the reference and its defects are fixed
- [ ] files committed under apps/web/public/3d/, sources credited in assets/CREDITS.md

## Not now
- anything in the web app; the runtime is P12

## Log
