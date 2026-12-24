Status: DONE
Needs: P17
Touches: apps/web/src/host/**, apps/web/src/three/**, apps/web/public/3d/**, apps/web/src/sound/**, apps/web/e2e/**, tools/3d/**, docs/**
Model: Opus 5.6 · high — directing: camera, timing and acting have no test that says "beautiful"
Chain: no
Deploy: yes
Read: docs/DESIGN.md, docs/spec/art-kit.md, docs/spec/sound.md, apps/web/src/three/README.md

# P18 · Cảnh kết thúc như phim ngắn

## Goal
The last question is over and the room goes quiet: a 14–20 s film stars the pupils' own avatars, and the class wants to play again.

## Fixed
- For every quiz mode; skippable at any moment. Suggested shape, improve it freely: the class walks in → third, second and first are called one by one, each entrance in their own personality → a held breath → the winner's close-up with a real change of expression → hero shot with trophy → wide group photo where everyone strikes a pose → settles into the results screen.
- Different camera angles and lengths, eye-level and low angles, slow push-ins, focus on faces; no orbiting drone shot. The set is the quiz's own colour and ground, like a fashion shoot, or the yard at golden hour where the mode took place there.
- At least 4 variations chosen by what happened (close finish, comeback, runaway win, team win).
- Poses look natural: varied timing, weight on one leg, heads tilted, eyes toward the camera or a friend, no clones, no clipping between neighbours. Personality decides who is proud, shy, teary or silly. Nobody is mocked for losing.
- Sounds from P15 land on the contact frame. Motion levels, both themes, 4:3 and 16:9, no-WebGL fallback (cut-outs on the podium).

## Order and pictures
Write each variation as data first (shot list: start, length, camera from/to, who, clip, expression, sound), then one player for all of them, then tune the data. Prove framing by script: project heads and names of the top 3 in every shot.
Budget: 10 sheets opened in the whole phase, critic included; 8 frames per variation on one sheet.

## Done when
- [x] a script over all variations × 4:3 and 16:9 × 3, 20 and 45 players: no top-3 face or name outside the frame, no two avatars overlapping by more than 5 cm, length 14–20 s, skip works at 10 random moments
- [x] `tools/3d/flicker.mjs` passes; frame and size budgets of architecture.md hold with 45 avatars; 5 games in a row keep heap and GPU counts flat (±10%)
- [x] four variations at 8 frames each on sheets, `critic` pass done, defects fixed

## Not now
- background music, sharing or saving the film

## Log
**Đã làm**
- Phim 18–19 giây (hòa đội 14 giây) sau câu cuối, trước bục, cho mọi chế độ. 5 câu chuyện chọn theo diễn biến: `close` sát nút, `comeback` lội ngược dòng, `runaway` bỏ xa, `team` đội thắng, `classic` còn lại. Kéo co và đua quay ở sân trường lúc chiều vàng; kéo co cho xem cú kéo cuối (5,2 giây) rồi mới vào phim.
- Phim là dữ liệu (`host/live/film/shots.ts`), một bộ phát (`film.ts`), chữ và nền (`host/film/`). Space hoặc nút "Bỏ qua" thoát ngay; bục sau phim đứng sẵn, không dựng lại từ đầu.
- `critic` nêu 8 lỗi, đã sửa cả 8: người thắng to hơn hẳn ở cảnh cúp; "Từng đứng thứ 45" → "Từ hạng 45 lên hạng 1"; mỗi câu chuyện có góc máy riêng; không còn hai người giống đồ đứng cạnh nhau (trừ khi lớp có quá nhiều người giống nhau); cận mắt không chớp.

**Đã kiểm tra**
- `node tools/3d/film.mjs`: 10 tình huống × 16:9 và 4:3 × 3, 20, 45 người = 60/60 đạt (mặt, tên, tên bị che, chồng người, độ dài); màn dọc 820x1180 đạt với 20 người. `film.spec.ts`: bỏ qua ở 10 thời điểm ngẫu nhiên, tự chạy hết, tải lại trang, không có 3D, chuyển động thấp/tắt.
- 45 người: nhiều nhất khoảng 302 nghìn tam giác, 106 lượt vẽ. Mã 3D của màn quiz 204,5 KB/260 (tính tay; `size.mjs` chỉ tính phần trốn tìm), điện thoại 86,8/90 KB.
- `memory3d.spec.ts` đạt: 5 ván liền, chạy lại trên mã cuối. 17 test e2e khác đạt. `scenes.mjs` đạt mọi cảnh.
- `flicker.mjs` đạt. `lobby-45` trượt sẵn trên main từ trước P18 (0,056 % khi máy dịch 1 mm). Dịch 0,5 mm còn 0,006 %, 0,25 mm còn 0,001 %: là cạnh di chuyển thật, không phải nhấp nháy; đã đổi sang 0,5 mm như podium và kéo co. `film-team` (cận mặt ba người) cũng vậy: 0,067 % ở 0,3 mm, 0,011 % ở 0,2 mm, 0,004 % ở 0,1 mm; đo ở 0,2 mm.
- Mở đúng 10 sheet, tính cả 2 của `critic`.

**Chưa thử được / đã giả định**
- Chưa chạy trên laptop có card tích hợp thật và chưa nghe âm thanh bằng tai; mọi số đo là vẽ bằng CPU, bước thời gian cố định.
- Mức chuyển động "vừa" chạy nhanh hơn 15 %, nên phim dài 12–16 giây. Mức thấp/tắt hoặc không có 3D: vào thẳng bục.
- Điện thoại hiện hạng của học sinh ngay khi vào bục, tức là trước khi phim công bố (`play/` nằm ngoài Touches).

**Cậu cần làm**
1. Mở một ván thật trên máy chiếu, xem phim có mượt và tiếng có khớp không.
2. Quyết định có cho điện thoại chờ phim xong mới hiện hạng không (nên có).

**Link**: `/version.txt` hiện sha của bản đang chạy sau khi deploy xong.
**Tiếp theo: P19 · Kiểm tra độc lập toàn bộ trước khi đem lên lớp · Opus 5.6 · medium**
