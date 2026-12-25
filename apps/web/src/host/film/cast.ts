/** Made-up pupils and games for /cine.html and the tools: every scene with any number of people. */
import type { Moment, RaceHostView, TugHostView } from "@harre/core";
import type { Story, StoryId } from "./story";
import { t } from "../../text/t";

export interface Pupil { id: string; code: string; name: string }
/** everyday, áo dài, tall hats, wide hats, long hair, a costume; short and long names */
export const PEOPLE: readonly Pupil[] = [
  { id: "a", code: "01000000", name: "Nguyễn Gia Huy" }, { id: "b", code: "11b06000", name: "Trần Khánh Linh" }, { id: "c", code: "02310f00", name: "Lê Đức Duy" },
  { id: "d", code: "10d19100", name: "Phạm Thị Phương Uyên" }, { id: "e", code: "0320cd30", name: "Võ An" }, { id: "f", code: "13h2ia00", name: "Huỳnh Nguyễn Hoàng Phương Quyên" },
  { id: "g", code: "0041pe00", name: "Đặng Bảo Khánh" }, { id: "h", code: "1160x000", name: "Bùi Thuỳ Dương" }, { id: "i", code: "0080qi01", name: "Christopher" },
];
const GIVEN = "Minh Châu,Tiến Đạt,Hương Giang,Gia Hân,Trung Hiếu,Khánh Hoà,Quốc Khánh,Đăng Khoa,Tuấn Kiệt,Thanh Lam,Phương Linh,Hoàng Long,Xuân Mai,Nhật Minh,Trà My,Hoài Nam,Kim Ngân,Bảo Ngọc,Thảo Nguyên,Yến Nhi,Tấn Phát,Hồng Phúc,Minh Quân,Diễm Quỳnh,Thái Sơn,Anh Tài,Thu Thảo,Minh Thư,Quang Trí,Bảo Trân,Anh Tuấn,Quang Vinh,Tường Vy,Như Ý,Cẩm Tiên,Thanh Trúc".split(",");
const D = "0123456789abcdefghijklmnopqrstuvwxyz";
/** `first` = who of PEOPLE is number one */
export function pupils(n: number, first = 0): Pupil[] {
  return Array.from({ length: n }, (_, i) => PEOPLE[i < PEOPLE.length ? (i + first) % PEOPLE.length : -1] ?? { id: `x${i}`, code: `${i % 2}${(i * 3) % 5}${D[i % 2 ? 10 + ((i * 7) % 10) : (i * 7) % 10]}${(i * 5) % 8}${D[(i * 11) % 36]}${D[i % 3 ? 0 : (i * 7) % 20]}${i % 4 ? 0 : (i * 3) % 10}${i % 5 ? 0 : D[(i * 5) % 12]}`, name: `Lê ${GIVEN[i % GIVEN.length]}` });
}
const SCORE = [9800, 8900, 8100];
export function storyFor(id: StoryId | "even", all: readonly Pupil[]): Story {
  const act = (place: number, name: string, people: Pupil[], score: string) => ({ place, name, people, score }), pts = (n: number) => t("film.points", { n });
  if (id === "team") {
    const teams = [0, 1, 2].map((k) => all.filter((_, i) => i % 3 === k)).filter((x) => x.length);
    return { id, acts: teams.map((x, i) => act(i + 1, t("team.name", { n: i + 1 }), x.slice(0, 3), String(SCORE[i]))), rest: teams.flatMap((x) => x.slice(3)), line: "", draw: false };
  }
  const tie = id === "none", acts = all.slice(0, 3).map((p, i) => act(tie || (id === "even" && i < 2) ? 1 : i + 1, p.name, [p], tie ? "0" : String(SCORE[i])));
  const line = { close: t("film.close", { n: pts(20) }), even: t("film.even"), comeback: t("film.comeback", { n: 45 }), runaway: t("film.runaway", { n: pts(3500) }), classic: "", none: "" }[id];
  return { id: id === "even" ? "close" : id, even: id === "even", acts, rest: all.slice(3), line, draw: false };
}
const settings = { phoneResult: "atBoard" } as never;
export function viewFor(all: readonly Pupil[]) {
  const players = all.map((p, i) => ({ id: p.id, name: p.name, avatar: p.code, score: SCORE[i] ?? Math.max(0, 8000 - i * 170), connected: true }));
  return { phase: "awards", code: "000000", qi: 2, players, settings, awards: all.slice(0, 5).map((p, i) => ({ id: (["fastest", "streak", "comeback", "accurate", "calm"] as const)[i]!, playerId: p.id, name: p.name, value: 1 })) } as never;
}
export const tugFor = (all: readonly Pupil[], over: Partial<TugHostView>) => {
  const members = (k: number) => all.filter((_, i) => i % 2 === k).map((p) => ({ id: p.id, name: p.name, avatar: p.code, connected: true }));
  return { mode: "tug", phase: "intro", code: "000000", qi: 0, players: viewFor(all)["players"], teams: [0, 1].map((index) => ({ index, score: 0, delta: 0, rank: 1, members: members(index) })), pos: 0, right: [0, 0], winner: null, paused: null, openAt: 0, closesAt: 180_000, ...over } as unknown as TugHostView;
};
export function raceFor(all: readonly Pupil[], end: boolean): RaceHostView {
  const run = (i: number) => (end ? (i < 3 ? { from: 88 - i * 3, pos: 100, done: true } : { from: Math.max(0, 70 - i * 6), pos: Math.max(4, 82 - i * 6), done: false }) : { from: 0, pos: Math.max(0, 16 - ((i * 5) % 7) * 2), done: false });
  const lanes = all.slice(0, 12), n = all.length - lanes.length;
  return { ...(viewFor(all) as object), mode: "race", phase: "board", qi: 0, runners: lanes.map((p, i) => ({ id: p.id, name: p.name, place: i + 1, ...run(i) })), crowd: { n, from: end ? 20 : 0, pos: end ? 30 : 8 } } as unknown as RaceHostView;
}
export const rareFor = (id: string, all: readonly Pupil[]): Moment => ({ id, playerId: all[0]!.id, name: all[0]!.name, n: { jump: 4, lastUp: 12, close: 20, streak: 5 }[id] ?? 0, rare: true, ...(id === "close" && all[1] ? { rivalId: all[1].id, rival: all[1].name } : {}), ...(id === "noneRight" || id === "allRight" ? { playerId: undefined, name: undefined } : {}) }) as unknown as Moment;
