Status: DONE
Needs: none
Touches: packages/core/src/**, worker/src/**, apps/web/src/host/** (not home/), apps/web/src/play/** (not wardrobe/), apps/web/src/ui/**, apps/web/src/text/vi.json, apps/web/e2e/**, tools/**, docs/spec/**
Model: Opus 5.6 · medium — rules that cross core, worker and both screens
Chain: no
Deploy: yes
Read: docs/spec/modes.md, docs/spec/protocol.md, docs/DESIGN.md

# P21 · Người bị bắt vào trận, chia đội theo ý, sửa trốn tìm và phông chữ

May run at the same time as P20 (other files). Push small and often.

## Goal
The teacher catches 16 pupils in hide-and-seek, presses one button, and those 16 are in a team battle with the teams the teacher wants, while the rest watch.

## Fixed: who plays
- The picker keeps everybody caught since the room opened or the list was cleared, each once ("Đã bắt: 16"), across rounds. The panel shows them as portraits; "Cho vào trận" opens a sheet: tick marks (all on), mode, quiz, teams. From a split the same button takes its teams along.
- `switch` accepts a roster and optional teams. People outside it stay in the room as watchers: their phone says so plainly and shows the game's progress, they aren't counted in "đã trả lời", boards, moments or the film, and late joiners become watchers too. The next switch starts with everybody unless the host picks again.
- Names the host typed (no phone) can be put into a team and shown, never waited for.
- Modes that need a minimum say how many are missing before the button works.

## Fixed: teams
- Lobby of every team mode has one team panel for the host: number of teams, size of each with − and +, "Chia đều", "Xáo lại", and a portrait can be moved to another team (drag, or tap then tap; works with a mouse, a finger and a keyboard). Changing one size keeps the total: the others give or take one by one.
- Teams of different size are fair: a team's points are per member who could answer. Check what tug and cup do today and state the rule in modes.md.
- Setting "Cho học sinh tự đổi đội", off by default. On: phones show the teams with free places and change with one tap until the game starts; a full team can't be entered; the host's sizes always win. Off: the phone only shows its team.

## Fixed: hide-and-seek
- Reported: after the first round a character runs somewhere else than the spot its owner tapped (the real spot is right). Cause: while hiding, `world.ts` sends everyone to a staged spot (`staged * 5 + round`), so that the screen gives nothing away. Players read it as a bug.
- Computer seeker (it picks by `planSeek`, nobody can cheat): the character runs to the spot its owner chose, in every round, and hides there; a new choice makes it move there.
- Seeker played by the teacher: the secret matters. Nobody runs to a wrong place: when the hiding time ends all vanish together (everyone turns into the same shadow and scatters at once behind a short dark moment), as the shadows of the seeking step need anyway.
- While hiding, only the owner's phone shows the choice. A test proves that the host view carries spots for the computer seeker only.

## Fixed: fonts
- Reported: some labels ("game tips" or a similar text in a mode) are drawn in a font that fits nothing. `node tools/fonts_check.mjs` (new, build + server on :8787) finds no foreign font in the 83 mock states, so look at what the mocks miss: menu, settings, dialogs, toasts, wardrobe, name tags in 3D, rare moments, film, picker panels, first seconds on a slow line. Add those states to the check.
- Two likely causes to rule out: text shown in the system font before the files arrive (preload the four main files; give the fallback matching metrics with `size-adjust`; decide per role whether to wait), and the wide display face used in the middle of normal text. One rule in DESIGN.md: display face for titles, numbers and letters only, never inside a sentence, a hint or a button; one sheet shows every text role side by side.
- `docs/INBOX.md` may hold a screenshot note from the user by then: read it first.

## Fixed: small
- A player's phone shows the final rank only after the film has shown it (host says so, with a time limit in the reducer in case the host is gone).

## Checks, and how many pictures
Budget: 6 sheets, critic included.

## Done when
- [x] core tests: caught list over rounds, roster in every mode, watchers never counted, late joiner, typed names, team sizes (sum, minimum, uneven score), self change on and off and when full, rank held back until the film ends
- [x] e2e: 6 bots, catch 4, "Cho vào trận", teams 3 + 1, play one question, the two others watch
- [x] e2e: picker, three rounds, computer seeker: every character stands at the spot its phone sent
- [x] `fonts_check.mjs` with the new states reports 0, also with the font files delayed by 3 s (after they arrive)
- [x] sweep has 0 overflow for the new panels at 1366×768 and 360×640

## Not now
- the hall (P22), new modes

## Log
**Đã làm**
- Trốn tìm có danh sách "Đã bắt: n" cộng dồn qua các lượt và các ván. Nút "Cho vào trận" mở bảng chọn người, chế độ, bộ câu hỏi, đội; kết quả chia nhóm cũng có nút này và mang đội theo. Bộ câu hỏi mẫu giờ chọn được ngay trong phòng cũ.
- Người ngoài danh sách và người vào muộn chỉ xem: không bị đếm, chờ, xếp hạng. Tên gõ tay đứng được trong đội.
- Phòng chờ đấu đội, kéo co: − và + từng đội, "Chia đều", "Xáo lại", kéo hoặc bấm để chuyển người, công tắc cho học sinh tự đổi đội.
- Trốn tìm: máy tìm thì nhân vật chạy đúng chỗ chủ nó chọn; giáo viên tìm thì cả lớp cùng biến mất sau một nhịp tối.
- Điện thoại chỉ hiện hạng cuối sau khi phim trên bảng xong (chậm nhất 45 giây).
- Chữ: tải trước 4 file phông, phông dự phòng cùng bề rộng, phông rộng chỉ còn ở tiêu đề, số và chữ cái.

**Đã kiểm tra**
- `scripts/check.sh` đạt. `roster.test.ts` có 24 test cho các luật mới.
- e2e đạt: bắt 4 trong 6, đội 3 + 1, một câu, hai người xem; ba lượt trốn tìm, mọi nhân vật đúng chỗ.
- `tools/class.mjs` (6 phần: team, tug, cup, switch, picker, split): 0 lỗi. `fonts_check.mjs`: 0 phông lạ trong 109 trạng thái, cả khi file phông đến muộn 3 giây.
- Các bảng mới không tràn ở 1600×900, 1366×768, 1024×768, 360×640. Mở 3 tờ ảnh; các vai chữ nằm trong tờ thứ hai (ảnh tạm, không lưu vào repo).

**Chưa thử được / đã giả định**
- Chưa thử trên điện thoại thật và trong Zalo. Không chạy lượt critic, không quét lại đủ 9 cỡ màn × 2 giao diện.
- "Tự đổi đội": ai chưa tự chọn thì có thể bị hoán đổi khi bạn khác vào đội đó, nhờ vậy cỡ đội luôn giữ nguyên.
- Số tối thiểu: đấu đội, kéo co, đấu loại cần 2 điện thoại; cổ điển, đường đua cần 1.
- Phông lạ được báo nhiều khả năng là chú thích nổi khi rê chuột lên thẻ chế độ (hệ điều hành vẽ). Nó nằm ở `host/home/`, thuộc P20 đang chạy, nên chưa sửa; đã ghi ở INBOX.

**Lưu ý cho phiên sau**
- Build lại khi `wrangler dev` đang chạy có thể làm trang trả 404: khởi động lại server.
- `film.spec.ts` có một lần chọn nhầm chuyện phim khi chạy 3 bài song song, chạy riêng thì đạt.
- JS điện thoại 87.9 / 90 KB: P22 gần như hết chỗ, phải tải lười.
