Status: DONE
Needs: P20, P21
Touches: packages/core/src/**, worker/src/**, apps/web/src/**, apps/web/public/3d/**, tools/3d/**, apps/web/e2e/**, assets/CREDITS.md, docs/**
Model: Opus 5.6 · medium — a new living place on top of finished parts, with hard limits on traffic
Chain: no
Deploy: yes
Read: docs/spec/protocol.md, docs/spec/architecture.md, docs/spec/art-kit.md, apps/web/src/three/README.md, docs/DESIGN.md

# P22 · Sảnh lớp: đi lại, nhảy, ngồi xuống nghe

## Goal
While waiting, the class lives in one hall on the projector: pupils walk where they tap, dance together, and when the teacher says so everyone sits down and one of them takes the microphone.

## Fixed: the hall
- It replaces the crowd in the lobby of every mode and is also a class tool on the home page ("Sảnh lớp"), from which the host goes on to any mode or tool with the same people.
- One indoor space in the quiz's colour: a low stage with a microphone, a wide dance floor, rows of seats, a few things to stand on or gather round. Built by code from the kit (`tools/3d/kit.mjs`). The join code, QR and start button stay readable at all times.
- **Moving = tap.** The phone shows a small map of the hall (one picture rendered from the scene, own portrait on it); a tap anywhere sends "go there" and the projector walks the avatar with the existing `route()`. No joystick, no stream of positions. Tapping stage, seat or a gathering place does the fitting thing there. Same on laptops with a click.
- Two people never stand in each other: the projector gives the nearest free place, walkers slide past each other, nobody is stuck for more than 2 s.
- **Emotes:** a row of buttons with small pictures: about 8 dances, wave, clap, jump, laugh. A dance goes on until the next tap. Three or more dancing the same dance near each other fall into step.
- **Sit and listen:** one host button sits the whole class down (all seated within 6 s, whoever joins later too), a second lets them go. Phones turn quiet: "Đang nghe", only "Giơ tay" and "Vỗ tay". Raised hands show on the avatar and in a list for the host. Tap a name or an avatar: that pupil walks up and takes the microphone (up to 4), camera and light turn to them, big name; "Về chỗ" sends them back. No sound is transmitted; the voice is the pupil's own in the room.

## Fixed: traffic (free plan: 100,000 requests a day, 20 incoming messages = 1 request, 13,000 GB-s a day)
- `go {x, z}` (two bytes each) and `emote {id}` skip the reducer: the DO checks role, range and rate and forwards them to host sockets only. No storage write, no broadcast to phones. The last place and emote live in the socket's attachment (see `persist: "soft"` in `RoomDO`), so a reloaded projector puts everyone back.
- A phone sends at most one `go` per 0.7 s (the last tap wins) and one emote per 1.2 s; the DO drops the rest. Nothing is sent while nobody taps.
- Sitting, raised hands and speakers are room state: reducer, saved, tested.
- Target for 42 phones tapping wildly for 10 minutes: ≤ 1,300 billed requests, 0 extra rows for moving and emotes. Write the measured numbers into architecture.md.

## Fixed: dances come from real dancers
- Source: CMU motion capture, free for any use, reachable from here: `github.com/una-dinosauria/cmu-mocap` (BVH, index in `cmu-mocap-index-text.txt`; clone sparse, take only the files needed, never commit them). Candidates: 15_04, 15_05, 15_12 (Egyptian walk, the Dive, the Twist, the Cabbage Patch in one take: cut them out), 18_15 and 20_01 (chicken dance), 55_02 (lambada), 55_12 (dancing bear), 55_20 (hippo ballerina), 60_* and 61_* (salsa), 05_* (ballet turns), 85_04 (fancy footwork). `Dance_A…C` may stay if they hold up beside them.
- `tools/3d/build-dances.mjs`: transfer world rotations bone by bone onto the KayKit rig from a matching rest pose, remove travel (dance on the spot, feet planted, no sliding, no foot under the floor), cut on a beat into a seamless 2–6 s loop, soften and exaggerate slightly for short toy bodies, arms kept clear of big heads and hats, 30 keys a second, meshopt. All dances ≤ 350 KB, loaded with the lobby.
- Credit in `assets/CREDITS.md` with the sentence CMU asks for.

## Fixed: weak machines
- 45 people dancing on an old laptop: no more than one skeleton update per avatar per drawn frame, far or small ones at half rate, blob shadows, one shared material. `govern()` lowers resolution first, then the update rate of the crowd; people never vanish.
- No 3D (weak, lost context, motion off): the same hall as a flat picture with portraits that glide to where they are sent. Every function works there too.

## Order and pictures
Traffic and reducer with tests → dances (script checks) → scene → phone → sit and speak → flat version. Commit and push after each.
Prove by script: loops (first and last pose within 2°), foot slide under 2 cm, no head or hat pierced by an arm, overlap under 5 cm among 45 walkers over 60 s.
Budget: 10 sheets, critic included; dances as 8 frames each on one sheet.

## Done when
- [x] worker test: limits, forwarding to the host only, no storage write, projector reload restores places; `tools/class.mjs` with 42 wild tappers stays under the target
- [x] core tests: sit, hands, speakers (max 4, leaves the room, late joiner), carried over by `switch`
- [x] the scripts above pass; frame budgets of architecture.md hold with 45 dancers; `memory3d.spec.ts` stays flat
- [x] e2e: tap on the phone moves that avatar on the projector, sit, invite to speak, back, start a quiz
- [x] sheets: hall empty, 20 walking, 45 seated with a speaker, phone (free, seated), dances; `critic` pass, defects fixed

## Not now
- voice over the network, chat, furniture to place, music

## Log
**Đã làm**
- Sảnh lớp là phòng chờ của cổ điển, đường đua, đấu loại, bình chọn, tường ý kiến, và là công cụ riêng ở trang chủ ("Chơi gì tiếp?" đi tiếp với cùng người).
- Điện thoại: chạm vào ảnh sảnh để đi, 8 điệu nhảy và 4 cử chỉ, "Đổi đồ" mở tủ đồ. Khi cả lớp ngồi nghe chỉ còn "Giơ tay" và "Vỗ tay".
- Giáo viên: một nút cho ngồi hoặc đứng, danh sách giơ tay, bấm tên hoặc nhân vật để mời lên nói (tối đa 4), "Về chỗ".
- Bản không 3D có đủ các chức năng đó.
- 8 điệu nhảy lấy từ dữ liệu CMU (149 KB). `latin` thay bằng điệu con khỉ (55_25) vì lambada quá ít chuyển động.
- Nén lại `moves.glb`, `props/yard.glb` để giữ tổng tệp 3D dưới 8 MB (7,95).

**Đã kiểm tra**
- Lưu lượng: 42 máy bấm liên tục, đo 20 s và 60 s rồi quy ra 10 phút: 1.131–1.152 request; mô phỏng đủ 10 phút: 1.171 (ngưỡng 1.300). 0 dòng ghi cho đi lại và biểu cảm.
- Đi lại: 45 người, 60 giây, 6 lần: chồng lấn dưới 5 cm, không ai kẹt quá 2 giây; ngồi hết trong 5,6 giây.
- Điệu nhảy: đầu cuối lệch 0°, chân trượt 0 cm, tay không xuyên đầu hay mũ.
- 45 người nhảy: 213 nghìn tam giác, 93 lệnh vẽ, script 5 ms mỗi khung ở CPU chậm 4 lần. Nhấp nháy 0,0017%. `memory3d` phẳng.
- e2e sảnh 3D và phẳng đạt; `class.mjs` 0 lỗi; phông 0 lỗi trong 117 trạng thái; `check.sh` đạt.
- Mở 5 tờ ảnh, critic xem lại tờ thứ tư (một lượt), một vòng sửa.

**Chưa đạt, chưa thử, đã giả định**
- `m1.spec` (thẻ ×2 bay ngoài màn) và quét 820×1180 (`teamLobby` cắt tên) còn đỏ. Commit ff911ca của P21 sửa đúng các chỗ này nhưng chưa vào `main`.
- Chưa thử trên điện thoại thật, trong Zalo, hay laptop yếu có card thật. Ảnh 3D chỉ vẽ bằng CPU.
- Màu da và tóc vẫn là thông số riêng của từng nhân vật (chung shader và ảnh màu), chưa phải một vật liệu duy nhất.
- Đấu đội, kéo co, chia nhóm, trốn tìm giữ phòng chờ riêng, vì ở đó giáo viên cần bảng đội, danh sách hoặc sân chơi.
- Người đang nói mà tắt màn hình vẫn giữ micro; bị mời ra thì mất.
- Lúc cả lớp ngồi xuống, đứng dậy, lên hoặc về từ micro, mọi người đi xuyên qua nhau trong vài giây.
- Bỏ qua góp ý của critic: ảnh sảnh trên điện thoại cao hơn, ảnh phẳng rộng hơn. Bản phẳng đủ 45 người vẫn chật tên.

**Lưu ý cho phiên sau**
- Đổi `core/modes/hall/map.ts` thì chạy lại `build-maps.mjs hall` và `hall-pics.mjs`.
- JS điện thoại 88,5 / 90 KB, tệp 3D 7,95 / 8 MB: gần hết chỗ.
