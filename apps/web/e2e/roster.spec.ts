/** From hide-and-seek into a team battle with the people who were caught; and every character hides where its phone said. */
import { expect, test, type Page } from "@playwright/test";
import { Bot, clickNextUntil, createRoom, hostPage, rejoin, vi, watch } from "./m1.helpers";

const press = (p: Page, key: keyof typeof vi) => p.getByRole("button", { name: vi[key], exact: true }).click();
const hide = (b: Bot, spot: number | null) => b.ws.send(JSON.stringify({ t: "hide", spot }));
const until = (b: Bot, f: (v: any) => boolean) => expect.poll(() => f(b.view), { timeout: 20_000 }).toBe(true);

test("catch 4 of 6, send them into teams of 3 + 1, one question; the other two watch", async ({ browser }) => {
  const errors: string[] = [];
  const room = await createRoom({ mode: "picker", settings: { catches: 4, durationMs: 6000 } });
  const bots = ["An", "Bình", "Chi", "Dũng", "Giang", "Hà"].map((n, i) => new Bot(room.code, n, "right", i));
  for (const b of bots) await b.connect();
  const host = await hostPage(browser, room);
  watch(host, "host", errors);
  await press(host, "lobby.hostStart");
  for (const [i, b] of bots.entries()) { await until(b, (v) => v.phase === "hiding"); hide(b, i); }
  await expect(host.getByTestId("hidden")).toContainText("6/6");
  await press(host, "picker.hostSeek");
  await expect(host.getByTestId("pile")).toContainText(vi["roster.caught"].replace("{n}", "4"), { timeout: 30_000 });
  await press(host, "roster.go");
  const sheet = host.getByRole("dialog");
  await expect(sheet.locator("input[type=checkbox]:checked")).toHaveCount(4);
  const size = (p: Page) => p.getByTestId("team-size").allTextContents();
  await expect.poll(() => size(host)).toEqual(["2", "2"]);
  await sheet.getByRole("button", { name: vi["team.more"].replace("{team}", vi["team.name"].replace("{n}", "1")) }).click();
  expect(await size(host)).toEqual(["3", "1"]);
  await sheet.getByRole("button", { name: vi["roster.start"] }).click();

  // the lobby: the same teams; a portrait is dragged over and pressed back
  await expect(host.getByTestId("code")).toBeVisible();
  await expect.poll(() => size(host)).toEqual(["3", "1"]);
  await host.waitForTimeout(600); // the screens have changed places
  const team = (n: number) => host.locator(`section[data-team="${n}"]`);
  const chip = team(0).locator("li button").first(), name = (await chip.textContent())!;
  const a = (await chip.boundingBox())!, b = (await team(1).boundingBox())!;
  await host.mouse.move(a.x + a.width / 2, a.y + a.height / 2);
  await host.mouse.down();
  await host.mouse.move(b.x + b.width / 2, b.y + b.height * 0.8, { steps: 6 });
  await host.mouse.up();
  await expect(team(1)).toContainText(name);
  await expect.poll(() => size(host)).toEqual(["2", "2"]);
  await team(1).getByRole("button", { name, exact: true }).focus();
  await host.keyboard.press("Enter");
  await team(0).getByRole("button", { name: vi["team.moveHere"] }).focus();
  await host.keyboard.press("Enter");
  await expect(team(0)).toContainText(name);
  await expect.poll(() => size(host)).toEqual(["3", "1"]);

  const playing = bots.filter((x) => !x.view.watch), rest = bots.filter((x) => x.view.watch);
  expect([playing.length, rest.length]).toEqual([4, 2]);
  await press(host, "lobby.hostStart");
  await clickNextUntil(host, async () => (await host.getByText(vi["board.title"]).isVisible()), 60_000);
  for (const x of playing) await until(x, (v) => v.phase === "board" && v.you?.points > 0);
  for (const x of rest) {
    await until(x, (v) => v.phase === "board" && v.watch.top.length === 2);
    expect(x.view.you).toBeNull();
    expect(x.frames.some((f) => f.includes('"qid":"q2","type"'))).toBe(false); // no pads for them
  }
  const counts = await host.locator("ol li").count();
  expect(counts).toBe(2);
  bots.forEach((x) => x.close());
  expect(errors).toEqual([]);
});

test("computer seeker, three rounds: every character stands at the place its phone sent, also after a change of mind", async ({ browser }) => {
  const errors: string[] = [];
  const room = await createRoom({ mode: "picker", settings: { durationMs: 6000 } });
  const bots = ["An", "Bình", "Chi", "Dũng", "Giang"].map((n, i) => new Bot(room.code, n, "silent", i));
  for (const b of bots) await b.connect();
  const host = await hostPage(browser, room, { motion: "high" }, { width: 640, height: 420 });
  await host.goto("/host?gl");
  await rejoin(host);
  watch(host, "host", errors);
  await expect(host.locator("[data-ready=true]")).toBeVisible({ timeout: 30_000 });
  /** where the characters are: [player, place, metres from it, out of sight] */
  const stand = () => host.evaluate(() => {
    const w = (window as any).__picker;
    return Object.fromEntries([...w.actors.values()].map((a: any) => {
      const s = a.spot === null ? null : w.map.data.spots[a.spot].hide;
      return [a.id, { spot: a.st === "gone" ? a.spot : a.st, off: s && a.st === "gone" ? Math.hypot(a.av.root.position.x - s.x, a.av.root.position.z - s.z) : 0 }];
    }));
  });
  for (let round = 1; round <= 3; round++) {
    await press(host, round === 1 ? "lobby.hostStart" : "picker.hostAgain");
    const want: Record<string, unknown> = {};
    for (const [i, b] of bots.entries()) {
      await until(b, (v) => v.phase === "hiding" && v.round === round);
      if (i === 4) { want[b.playerId] = { spot: "yard", off: 0 }; continue; } // has not chosen: stays in the yard
      const spot = (i * 2 + round) % 6;
      hide(b, spot);
      want[b.playerId] = { spot, off: 0 };
    }
    const tidy = async () => Object.fromEntries(Object.entries(await stand()).map(([id, x]: any) => [id, { spot: x.spot === "idle" || x.spot === "walk" ? "yard" : x.spot, off: Math.round(x.off * 10) / 10 }]));
    await expect.poll(tidy, { timeout: 30_000 }).toEqual(want);
    hide(bots[0]!, 5);
    want[bots[0]!.playerId] = { spot: 5, off: 0 };
    await host.waitForTimeout(150);
    await expect.poll(tidy, { timeout: 30_000 }).toEqual(want);
    await press(host, "picker.hostSeek");
    await expect(host.getByRole("button", { name: vi["picker.hostAgain"] })).toBeVisible({ timeout: 30_000 });
  }
  bots.forEach((b) => b.close());
  expect(errors).toEqual([]);
});
