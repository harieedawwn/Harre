/** Names of shops that pupils type: short, and no bad words. What gets past this list the host sees before the class does (docs/spec/tea.md). */
import { cleanName, cleanText, stripDiacritics } from "../../text-normalize.js";
import { SHOP_NAME_MAX } from "./rules.js";

/** Bad with their marks; without them most are harmless words ("lon", "các", "bưởi"), so these are compared as typed. */
const MARKED = ["địt", "đụ", "đéo", "đĩ", "đếch", "lồn", "cặc", "buồi", "dái", "cứt", "ỉa", "đái", "chó đẻ", "óc chó", "mẹ mày", "bố mày", "con mẹ", "phò", "điếm", "chịch", "nứng", "ngu", "khốn nạn", "súc vật", "vãi"];
/** Bad when written without marks. */
const PLAIN = ["dm", "dmm", "dkm", "dcm", "dcmm", "vcl", "vkl", "vl", "vloz", "clgt", "cmm", "cmnr", "cl", "loz", "cak", "cac", "lon", "dit", "deo", "djt", "ditme", "dume", "fuck", "fuk", "shit", "bitch", "dick", "sex", "porn", "pussy", "cunt", "nigga", "nigger", "xxx"];
const has = (words: readonly string[], bad: string) => ` ${words.join(" ")} `.includes(` ${bad} `);

/** null = refused (empty, or a bad word) */
export function cleanShop(raw: string): string | null {
  const name = [...cleanText(cleanShopChars(raw))].slice(0, SHOP_NAME_MAX).join("").trim();
  if (!/\p{L}|\p{N}/u.test(name)) return null;
  const low = name.toLocaleLowerCase("vi");
  const words = low.split(/[^\p{L}\p{N}]+/u).filter(Boolean);
  // "đ.ị.t": single letters with something between them are read as one word
  const spelled = words.length > 1 && words.every((w) => [...w].length === 1) ? [...words, words.join("")] : words;
  if (MARKED.some((b) => has(spelled, b))) return null;
  // in a name that uses marks "lon" is a can and "deo" a typing slip; without any mark nobody can tell
  const marked = low !== stripDiacritics(low);
  const plain = spelled.filter((w) => w === stripDiacritics(w) && !(marked && (w === "lon" || w === "deo")));
  return PLAIN.some((b) => plain.includes(b)) ? null : name;
}
/** "#3" on the wire means the safe name 3, so nobody may type one; control characters go the way they do in names */
const cleanShopChars = (raw: string) => [...raw.replace(/[#<>]/g, " ")].map((c) => cleanName(c) || " ").join("");
