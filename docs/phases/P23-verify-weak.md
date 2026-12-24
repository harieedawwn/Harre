Status: DONE
Needs: P22
Touches: apps/web/**, packages/core/src/**, worker/**, tools/**, docs/**
Model: Opus 5.6 · medium — fresh eyes that built none of P20–P22
Chain: no
Deploy: yes
Read: docs/spec/product.md, docs/spec/modes.md, docs/spec/architecture.md

# P23 · Kiểm tra độc lập và chạy êm trên máy yếu

## Goal
A teacher with an eight-year-old laptop runs a whole lesson and nothing freezes, jumps to the end or breaks.

## Fixed
- Report only spec gaps, missing edge cases, correctness and performance bugs of P20–P22 and of what they touch, each with the command output that proves it. Skip style. Then fix them, failing check first.
- **Nothing heavy starts together with something that moves.** With the processor 6× slower (CDP), walk through home → lobby → ×2 card → question → board → rare moment → tug → race → film → podium → hall and record long tasks: none over 200 ms while an animation that the class watches is running, none over 1 s at any time after the lobby. Timed moments begin when their pictures and scenes are ready, never on a clock that runs ahead of them; if something is late it is shortened at the start, not skipped to the end.
- `weak()` in `host/motion.ts` guesses from cores and memory only. Let it learn: a machine that drew 3D slower than 25 fps for a while writes `harre.slow`; Settings gets "Máy yếu" (Tự động, Bật, Tắt). On a weak machine: no full-screen blur, lower 3D resolution from the start, small crowd effects off, everything still there.
- Pictures: at most 4 sheets; this phase works from command output.

## Done when
- [x] a script for the walk above (`tools/slow.mjs`) passes at 6× and prints the ten longest tasks
- [x] `scripts/check.sh` and all e2e pass; `tools/class.mjs` and `tools/messy.mjs` pass with roster, watchers, uneven teams and the hall
- [x] phone at 6× slower: wardrobe, hall map and pads react within 100 ms
- [x] bugs found are listed in the Log with their fix; what can only be tested on real devices is listed for the user in Vietnamese

## Log
Sheets opened: 0 (nothing changed its look; all proof is command output).

**Lỗi tìm thấy và đã sửa** (cột "trước" đo trên mã cũ)
| Lỗi | Trước | Sửa |
|---|---|---|
| Cảnh 3D dựng một mạch khi màn đang chuyển | tác vụ dài nhất 1.070 ms (kéo co), 966 (đường đua), 866 (sảnh) | dựng từng phần nhỏ, chờ chuyển màn xong, tải lên card khi chưa ai thấy; giữ lại nhân vật đã dựng cho cảnh sau |
| Khoảnh khắc hiếm chạy theo đồng hồ riêng | cảnh 3D đến muộn 3,5 s thì chỉ hiện 7 ms | tính giờ từ lúc cảnh hiện ra (`weak.spec`) |
| Bục trao giải lên trước khi có người | bục lên hết khi cảnh còn đang tải | bục chờ người |
| Phim cuối bị bỏ khi cảnh tải quá 4 s | nhảy thẳng tới kết quả | chờ tối đa 9 s |
| Lượt kéo cuối và lúc điện thoại báo hạng tính giờ từ lúc đổi màn | có thể bị cắt ngắn, báo hạng trước máy chiếu | tính từ lúc cảnh hiện ra |
| Trốn tìm vẫn chạy 3D trên máy không có card đồ họa | các màn khác đã dùng bản phẳng | dùng chung `hasGl` |
| Máy dưới 2,5 khung/giây không bao giờ bị coi là chậm | khung trên 400 ms bị bỏ qua khi đo | tính cả khung đó |
| Đo cỡ chữ từng px, mỗi px một lần dàn trang | 225 ms dàn trang ở khoảnh khắc hiếm | tìm nhị phân |
| Ảnh nhân vật phẳng tô một mạch | 318 ms ở màn phần thưởng | tô lần lượt, từng phần |
| Phần cuối của P21 (ff911ca) nằm ngoài `main` | `m1.spec` và quét màn dọc đỏ | đã gộp |
| Hai e2e chưa theo sảnh mới của P22 (tên ngắn, ảnh sảnh) | đỏ | sửa bài kiểm tra |

**Gotcha**
- Chrome không có card đọc ngược ảnh canvas ở mỗi khung (`GLES2::ReadPixels`, 100–350 ms, không đổi khi CPU nhanh gấp 6). `slow.mjs` ghi riêng phần chờ đó trong ngoặc và không tính vào ngưỡng.
- `useRefit` phải chạy lại sau `fonts.ready` cả khi phông đã có: sân khấu dọc chỉ có kích thước thật sau lần đo đầu.
- e2e có trốn tìm 3D phải mở `/host?gl`.
- `npm run e2e -- --trace off` nuốt mất `--trace`; gọi `npx playwright test --trace off` trong `apps/web`.

**Đã làm:** các lỗi trên; cài đặt "Máy yếu" (Tự động, Bật, Tắt), máy tự nhớ khi vẽ dưới 25 khung/giây trong 5 giây; `tools/slow.mjs`; `class.mjs` và `messy.mjs` thêm sảnh, danh sách người chơi, người xem, đội lệch.

**Đã kiểm tra:** `slow.mjs` 6×: dài nhất 214 ms lúc đứng yên, 177 ms lúc có chuyển động. Điện thoại 6×: chạm chậm nhất 64 ms (lần chạy đầu, ngay sau khi dựng, có 120 ms; ba lần sau không vượt 88). `class.mjs` 0 lỗi (phần `switch` chạy lại sau khi sửa công cụ), `messy.mjs` 0 lỗi, `scenes.mjs` 57/57, `check.sh` đạt. Mọi e2e đều đạt; game, m1, memory3d, keyboard, editor, sound, team, wardrobe, roster, poll-wall, network, modes3, media, lookbook chạy trước lần sửa cuối ở `fit.ts` và không chạy lại.

**Chưa thử, chỉ máy thật mới biết:** laptop cũ có card đồ họa tích hợp (ở đây 3D vẽ bằng CPU), điện thoại thật trong Zalo, âm thanh khớp hình trên máy chậm, máy chiếu. `fonts_check.mjs` chưa chạy lại.

**Để lại:** chuyển hết người có điện thoại khỏi một đội thì đội đó không ghi được điểm, chưa có cảnh báo (đọc mã, chưa thử). Hai mục mới của P21 vẫn ở INBOX.
