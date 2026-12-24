Status: DONE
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
- [x] `node tools/blender/check-avatar.mjs` (you write it, with gltf-transform) passes: every node and clip name in art-kit.md present, budgets met, ≤ 24 bones, no unweighted vertices, `extras.speed` set
- [x] sheet A: all 36 outfits, front and three-quarter, with all 20 hairstyles spread across them; sheet B: every hat on 3 hairstyles; sheet C: Run, Jump, Peek, Pull_Strain, Caught, Dance_A at 4 frames each and every pose; sheet D: 16 expressions on both faces. `critic` judged them against art-kit.md Direction and its defects are fixed
- [x] a script poses every outfit through 8 extreme frames and reports 0 skin-through-cloth and 0 hair-through-hat triangles beyond 3 mm
- [x] files committed under apps/web/public/3d/, sources credited in assets/CREDITS.md

## Not now
- anything in the web app; the runtime is P12

## Log
2026-12-23
- In: face style 3 picked by the user (sculpted bead eyes, no blush, eyes close together), 16 expressions, 20 hairs, 36 outfits, 19 hats, 9 face and 11 back items, 41 clips, 18 yard props. avatar.glb 1.41 MB, clips.glb 0.27 MB, yard.glb 0.57 MB, 23 bones, worst dressed avatar 4,940 triangles.
- `critic` pass on sheets A-E, one fix round: scalp wears the hair colour, nón lá rebuilt, hair clumps under open hats, clean waist hems, áo dài and kurta cut in one piece with side slits, flat straps that close behind the back, Pose_Hero and Pose_Heart, panda, plaster, paper mask. The builder looked at the sheets after the fixes; the critic did not see them again.
- poke.py now also fails when the scalp or a hat's hair dome comes through the 12 covering hats. It no longer counts hair overlapping that dome (same colour, intended).
- Rebuild: `npm i --prefix tools/blender`; clone KayKit Adventurers @672074b into `$HARRE_3D/src/adv`; `python tools/blender/build.py`; `node tools/blender/check-avatar.mjs`; `blender -b --factory-startup -P tools/blender/poke.py`; `python tools/blender/sheets.py A|B|C|D|E out.png`. Python needs numpy and Pillow.
- Gotchas: hair is cut at the hat plane in body.py, brims must stay above it; skin under cloth is removed in build.py `undress`; pack.mjs simplifies to BUDGET, so a source far over it collapses (thin rims, domes): look at sheets, not only numbers. On Windows with autocrlf the two quiz tests need LF in docs/spec/quiz-format.md and ai-guide.md.
- Not tested: loading in the web app (P12), real phones or a projector.
- `scripts/check.sh`: build ok, 131 of 132 tests pass. The one failure is not from this phase: modes3.test.ts "cup, 200 players (losers: cheer)" needs about 10 s on this computer against vitest's 5 s limit; with a 60 s limit all 31 tests in that file pass.

Báo cáo: Đã làm: sửa 8 nhóm lỗi critic nêu, mặt nạ, bảng chuyển động; P11 DONE. Đã kiểm tra: AVATAR OK, POKE OK, bảng A-E xem lại sau khi sửa. Chưa thử được: nạp vào app, điện thoại, máy chiếu; critic không chấm lại sau khi sửa. Cậu cần làm: không có. Tiếp theo: P12 và P13 đang CLAIMED; P16 chờ P12, P13.
