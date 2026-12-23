/** Rare moments before the board: they leave by themselves or on Space, with and without 3D; and the cues of every mode. */
import { test, expect } from "@playwright/test";
import { HOST, context, open } from "./states";
import { boardCues, hostCues } from "../src/sound/viewCues";
import vi from "../src/text/vi.json" with { type: "json" };

type V = Parameters<typeof boardCues>[0];
const view = (k: string, x: object = {}) => ({ ...HOST[k]!(), ...x }) as unknown as V;
const ids = (c: { id: string }[]) => c.map((x) => x.id);

for (const query of ["", "?gl"])
  test(`a rare moment has the screen, then the board (${query || "flat allowed"})`, async ({ browser }) => {
    const ctx = await context(browser, { width: 1280, height: 720, motion: query ? "high" : "off" }, true);
    const { page, push } = await open(ctx, "host", HOST.reveal ?? HOST.board!, query);
    const rare = page.getByTestId("rare"), board = page.getByRole("heading", { name: vi["board.title"] });
    await expect(page.getByTestId("rare").or(page.locator("[data-prompt]"))).toBeVisible();
    await page.waitForTimeout(300);
    push(view("rare_streak"));
    await expect(rare).toContainText("8 câu đúng liên tiếp");
    await expect(board).toHaveCount(0);
    await expect(rare).toHaveCount(0, { timeout: 9000 });
    await expect(board).toBeVisible();
    // the next one is skipped with Space, which must not also leave the board
    const sent: string[] = [];
    page.on("websocket", (ws) => ws.on("framesent", (f) => sent.push(String(f.payload))));
    push(view("rare_noneRight"));
    await expect(rare).toBeVisible();
    await page.keyboard.press("Space");
    await expect(rare).toHaveCount(0, { timeout: 1500 });
    await expect(board).toBeVisible();
    expect(sent.join()).not.toContain('"next"');
    // a common one is only the line on the board
    push(view("board"));
    await expect(rare).toHaveCount(0);
    await ctx.close();
  });

test("cues: question sounds in every quiz mode, each board its own", () => {
  const as = (k: string, x: object) => view(k, { phase: "closed", ...x });
  for (const k of ["board", "tugBoard", "race", "cup32"]) expect(ids(hostCues(as(k, { phase: "open" }), as(k, {}), 1)), k).toContain("q.timeup");
  const board = (k: string, x: object = {}) => ids(boardCues(view(k, { phase: "board", moment: null, ...x }), 1));
  expect(board("board")).toEqual(["board.shuffle"]);
  expect(board("board", { board: { hidden: true, top: [], climbers: [] } })).toEqual([]);
  expect(board("tugBoard", { move: 20 })).toEqual(["tug.strain", "tug.creak"]);
  expect(board("race")).toContain("race.run");
  expect(board("cup32", { asked: 0 })).toEqual(["cup.flip", "cup.flip", "cup.flip"]);
  expect(board("cup32", { asked: 1 })).toEqual([]);
  // a rare moment holds the board's own cues back
  expect(ids(hostCues(view("rare_noneRight", { phase: "reveal" }), view("rare_noneRight"), 1))).toEqual(["moment.none"]);
  const end = (k: string, x: object) => ids(hostCues(view(k, { phase: "board" }), view(k, { phase: "podium", ...x }), 1));
  expect(end("tugBoard", { winner: 1 })).toEqual(["tug.strain", "tug.tumble", "end.winner"]);
  expect(end("tugBoard", { winner: "draw" })).toEqual([]);
  expect(end("cupEnd", {})).toEqual(["cup.win"]);
});
