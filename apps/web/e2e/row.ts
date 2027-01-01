/** Runs in the page: what stands under the buttons that stay when the bar is folded (words, pictures with a name, clocks, other buttons). */
export const under = (): string[] => {
  const row = [...document.querySelectorAll<HTMLElement>("footer button"), ...document.querySelectorAll<HTMLElement>("[class*=unfold]")].filter((b) => b.checkVisibility()).map((b) => b.getBoundingClientRect());
  const box = { l: Math.min(...row.map((r) => r.left)), t: Math.min(...row.map((r) => r.top)), r: Math.max(...row.map((r) => r.right)), b: Math.max(...row.map((r) => r.bottom)) };
  const hit = (r: DOMRect) => r.width > 0 && r.height > 0 && r.left < box.r && r.right > box.l && r.top < box.b && r.bottom > box.t;
  const out = new Set<string>(), view = document.querySelector("[data-view]")!, range = document.createRange(), walk = document.createTreeWalker(view, NodeFilter.SHOW_TEXT);
  const seen = (el: Element) => el.checkVisibility({ opacityProperty: true, visibilityProperty: true }) && !el.closest("[inert],[data-testid=paused],script,style");
  /** a list that scrolls can bring what is under the row out of it */
  const scrolls = (el: Element | null): boolean => !!el && el !== view && ((/auto|scroll/.test(getComputedStyle(el).overflowY) && el.scrollHeight > el.clientHeight + 1) || scrolls(el.parentElement));
  for (let n = walk.nextNode(); n; n = walk.nextNode()) {
    const el = n.parentElement!;
    if (!n.textContent!.trim() || !seen(el) || scrolls(el) || getComputedStyle(el).clipPath.startsWith("inset(50%")) continue;
    range.selectNodeContents(n);
    if ([...range.getClientRects()].some(hit)) out.add(`"${n.textContent!.trim().slice(0, 30)}" .${el.className}`);
  }
  for (const el of view.querySelectorAll("button,[role=timer],[data-tile],img:not([alt=''])")) if (seen(el) && !scrolls(el) && hit(el.getBoundingClientRect())) out.add(`<${el.tagName.toLowerCase()}> .${el.getAttribute("class")}`);
  return [...out];
};
