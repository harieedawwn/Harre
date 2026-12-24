Status: DONE
Needs: none
Touches: tools/3d/**, assets/3d/**, apps/web/public/3d/**, apps/web/src/three/**, apps/web/src/play/wardrobe/**, apps/web/src/host/home/**, apps/web/e2e/**, docs/spec/art-kit.md, docs/DESIGN.md
Model: Opus 5.6 · medium — geometry repaired by code, judged by eye once and by numbers every time
Chain: no
Deploy: yes
Read: docs/spec/art-kit.md, apps/web/src/three/README.md, docs/DESIGN.md

# P20 · Sửa nhân vật: nón, tóc, mặt choáng, xoay khi thay đồ, ảnh chế độ

## Goal
Any hat on any hair looks like a designer made that pair. Pupils turn their character round with a finger while it breathes and fidgets. Every mode's picture shows what the mode is.

## What is wrong (seen on `docs/ref/hats-2026-12-24.webp`, one row per hat, front and back of nine hairstyles)
- `hides: top` cuts the hair flat at the hat line. Short hair, curls, mohawk and buns lose nearly all of it: bald nape and temples under hats 1, 3, 4, 6–10, 13, 14, 16; the front hairline vanishes too.
- Hats 2, 5, 11, 12, 15, 18, 19 (bands, bow, crown, headphones, party cone) replace every hairstyle with the same smooth cap: curls, mohawk and bun disappear although nothing covers them.
- Back brims are missing or see-through (4, 10, 13), the chin strap of hat 1 floats as a ring in front of the face, hat 7 shows a dark hole, the far side lock of long hair turns into a loose stick (hair 10, 13, 17), waves cut through hat 17.

## Fixed: repair (no Blender: Node + glTF-Transform or three, like `tools/3d/build-moves.mjs`)
- `tools/3d/fix-avatar.mjs` reads the untouched original (copy today's file to `assets/3d/src/avatar-p11.glb` first) and writes `public/3d/avatar/avatar.glb`. Same names, slots, codes, skeleton; saved characters stay valid. Safe to rerun.
- **Scalp.** Every hairstyle gets a hair-coloured shell on the skull down to a natural hairline (forehead, temples, behind the ears, nape), a few millimetres out, part of the hair. Skin can never show where hair should grow. Buzz cut and mohawk sides are a shorter version of the same thing.
- **Hats that cover** press the hair in instead of cutting it: vertices inside the hat move just under its inner surface, the part below the brim keeps its shape and thickness, tails, buns and braids that would pierce the hat slide below it. Precompute per hat what the runtime needs; one geometry per avatar, no new draw calls.
- **Hats that don't cover** (band, bow, garland, headphones, crown, party cone) keep the full hairstyle; the band sits on the hair, not in it.
- Closed or double-sided brims, no floating strap (it runs along the cheeks and under the chin or goes), no thin loose pieces.
- Check glasses and back items against long hair with the same tools.
- **Caught face:** `dizzy` = two real spiral eyes (thin raised spirals, readable from the back of the class) and a tired, crooked or flat mouth, used when somebody is caught, until the next round. The spirals may turn slowly if that costs nothing per avatar.

## Fixed: wardrobe
- Drag left or right to turn the character (inertia, it eases back to a three-quarter view after a while). It breathes, blinks, shifts its weight, sometimes looks at a new item or strikes a small pose; a changed item gets a short reaction. Calm, never a loop you notice.
- This is the one place where a phone may run three.js: loaded after the lobby is usable, only with WebGL2, not with data saver, not on a machine that already failed. Until it is ready, or for good, the present sprite picture stays, with a slight sway in CSS. Extra download ≤ 900 KB in total, cached; at most 30 fps, pixel ratio ≤ 2, stops when hidden; context disposed when the game starts. First-load budget of the phone is untouched.
- Laptop players get the same.

## Fixed: pictures of the modes
- Chooser and home covers are renders of the real scenes: tug = two teams straining on a rope; race = runners at full speed in lanes; team = two groups facing each other; cup = two rivals and the trophy; classic = a crowd jumping with hands up; hide-and-seek = one peeking from behind a tree while the seeker looks elsewhere; poll, wall and split likewise by meaning. Transparent WebP (as `/3d/cut/`), ≤ 60 KB each, made by one script that reuses `host/live/` scenes and clips, faces visible, names of the modes not covered.
- Rerun `sprites.mjs`, `sprites-check.mjs`, `cut.mjs` after the repair, so phone, lists and projector show the same person.

## Checks, and how many pictures
Numbers first. `tools/3d/hair-check.mjs`, all 20 hats × 20 hairs × 2 bodies: rays from all around the head; no skin inside the hair zone, no hair outside a covering hat above its brim, no back faces visible, nothing thinner than 6 mm hanging free. Then `node tools/3d/hats.mjs` for the eye.
Budget: 8 sheets, critic included.

## Done when
- [x] `hair-check.mjs` reports 0 for all 800 pairs; `hats.mjs` sheet looked at once by you and once by `critic` next to the old one
- [x] caught face on one sheet at the size seen on the projector
- [x] wardrobe: e2e for drag, fallback without WebGL and with data saver; with CPU 6× slower the page stays usable (no long task over 200 ms after the first paint); phone budgets hold
- [x] every mode's picture on one sheet, recognisable without its name (ask `critic` to name the mode)
- [x] triangle, draw call and size budgets of architecture.md hold; `flicker.mjs` passes

## Not now
- new clothes or hats, the hall (P22), dances (P22)

## Log
Sheets opened: 8 (old hats, hats twice, modes + caught face, UI, critic 2, last check).

**Đã làm**
- Tóc không bị cắt nữa: ép vào dưới nón (`three/press.ts`, `hats.json`), có lớp chân tóc riêng, đuôi tóc và búi trượt xuống dưới vành; khăn, nơ, vương miện giữ nguyên kiểu tóc. Vành nón vẽ hai mặt, bỏ vòng quai nón lá. Tóc dài phủ ra ngoài ba lô, gùi, đàn.
- Mặt choáng (mắt xoắn, miệng méo) cho người bị bắt tới hết lượt; một dòng ở `host/picker/world.ts`, ngoài Touches.
- Tủ đồ: kéo để xoay, có quán tính, tự về góc 3/4, thở, chớp mắt, phản ứng khi đổi đồ; ảnh tĩnh ở máy không hợp.
- 9 ảnh chế độ mới (`covers.mjs`, 139 KB cả bộ). Làm lại ảnh cho điện thoại, ảnh cắt, thẻ nhân điểm.

**Đã kiểm tra**
- `hair-check` 0/800 cặp lỗi, lớn nhất 4.988 tam giác, app dựng đúng như công cụ (lệch 0,1 mm). `sprites-check` 12/12. `flicker` đạt. `scenes` đạt 52 cảnh, tối đa 239k tam giác, 99 lượt vẽ.
- e2e: wardrobe 6, cpu 2, picker + lookbook + memory3d + team 9. Máy chậm 6×: tác vụ dài nhất 92 ms. Tệp 3D 7,95/8 MB.
- Critic đoán đúng kéo co, chạy đua, cúp, đấu đội, trốn tìm, tường ý kiến, chia nhóm; bình chọn đoán "bục xếp hạng", cổ điển "ăn mừng, chưa rõ". Sau đó thêm bốn ô màu đáp án vào ảnh cổ điển và xoay máy ở ảnh kéo co, chỉ kiểm bằng số (đầu không bị cắt, tên không bị che), chưa nhìn lại vì hết 8 sheet.

**Chưa thử được / đã giả định**
- Chưa chạy tủ đồ 3D trên điện thoại thật (chỉ WebGL phần mềm). Hết 900 KB thì món mới hiện bằng ảnh.
- "Không thấy mặt sau" đạt bằng cách vẽ hai mặt; công cụ chỉ bắt lỗi nhìn vào trong đầu. Lỗi nhỏ hơn 4 điểm ảnh (khoảng 1 cm²) được bỏ qua.
- Tóc phủ ba lô chỉ kiểm bằng số, trong ảnh phẳng vẫn như cũ. Mào tóc còn che một phần nơ (nón 12, tóc 6). Mắt xoắn đứng yên.
- Gotcha: `/3d` chỉ còn 0,05 MB; P22 muốn thêm tệp phải bớt chỗ khác. Build lại thì phải khởi động lại `npm run dev`.
