import { test, expect } from "@playwright/test";
import { createRoom, hostPage, joinViaForm, vi, watch } from "./m1.helpers";

test("wardrobe: dress on the phone, the projector follows, the next room starts dressed", async ({ browser }) => {
  const errors: string[] = [];
  const room = await createRoom();
  const host = await hostPage(browser, room, { motion: "low" });
  const ctx = await browser.newContext({ viewport: { width: 360, height: 640 }, hasTouch: true, isMobile: true });
  const p = await ctx.newPage();
  watch(p, "phone", errors);
  const scripts: string[] = [];
  let sprites = 0;
  p.on("response", async (r) => {
    if (r.request().resourceType() === "script") scripts.push(r.url());
    if (r.url().includes("/3d/sprite/")) sprites += Number(r.headers()["content-length"] ?? 0) || (await r.body().catch(() => Buffer.alloc(0))).length;
  });
  await joinViaForm(p, room.code, "Lan");
  const me = p.getByTestId("wardrobe").locator("canvas");
  await expect(me).toHaveAttribute("data-ready", /^[0-9a-z]{8}$/);
  await p.waitForLoadState("networkidle");
  expect(sprites, "pictures of the first look and the first tab").toBeLessThan(150 * 1024);
  expect(scripts.join(), "no 3D engine on the phone").not.toMatch(/three|avatars|stage/i);

  await p.getByRole("tab", { name: vi["avatar.hat"] }).click();
  await p.getByRole("button", { name: `${vi["avatar.hat"]} 2`, exact: true }).click(); // the cone hat
  await p.getByRole("tab", { name: vi["avatar.body"] }).click();
  await p.getByRole("button", { name: `${vi["avatar.skin"]} 4`, exact: true }).click();
  await expect(me).toHaveAttribute("data-ready", /^.3...1..$/);
  const code = (await me.getAttribute("data-ready"))!;
  await expect(host.locator(`[data-avatar="${code}"]`).first()).toBeAttached();
  await p.reload();
  await expect(me).toHaveAttribute("data-ready", code);
  await p.getByRole("button", { name: vi["avatar.random"] }).click();
  await expect(me).not.toHaveAttribute("data-ready", code);
  const last = (await me.getAttribute("data-avatar"))!;

  const next = await createRoom();
  await joinViaForm(p, next.code, "Lan");
  await expect(me).toHaveAttribute("data-ready", last);
  expect(errors).toEqual([]);
});
