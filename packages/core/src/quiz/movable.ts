/** May the answers of a question change their letters? Not when one of them speaks about the others ("Cả A và B", "Tất cả các đáp án trên"). */
import type { Question } from "./schema.js";

const THING = "(dap an|phuong an|lua chon|y kien|y|cau|dieu|truong hop|khang dinh|menh de|phat bieu|nhan dinh)";
const NUM = "(hai|ba|bon|nam|2|3|4|5)";
/** on lower-case text without marks */
const WHOLE = [
  `\\b(tat ca|toan bo|ca) (cac |nhung )?(${NUM} )?${THING}\\b`,
  `\\b(tat ca|ca|ca ${NUM}) (deu|dung|sai)\\b`,
  `^(tat ca|ca ${NUM}|khong co)$`,
  `\\b${THING} (o |ben |phia )?(tren|duoi|con lai|kia|khac|vua neu|da neu)\\b`,
  `\\bkhong (co |phai )?${THING} (nao|dung)\\b`,
  "\\b(all|none|both|neither|any) of (the|these|them)\\b",
  "\\bca [a-f] (va|lan|voi)\\b",
].map((x) => new RegExp(x));
/** letters of other answers: capitals standing alone, in the text as it is written */
const LETTERS = [
  /(^|[^\p{L}\p{N}])[A-F]\s*(,|;|&|\/|\+|và|hoặc|lẫn|với|cùng|and|or|nor)\s*[A-F](?![\p{L}\p{N}])/u,
  /(^|[^\p{L}])([Cc]hỉ|[Cc]hỉ có|[Cc]ả|[Cc]âu|[Ýý]|[Đđ]áp án|[Pp]hương án|[Ll]ựa chọn|[Oo]nly|[Nn]ot)\s+[A-F](?![\p{L}\p{N}])/u,
  /^[A-F]\s+(đúng|sai|đều)/u,
];

export function speaksOfOthers(answer: string): boolean {
  const text = answer.normalize("NFC").replace(/[$*]/g, "").replace(/\s+/g, " ").trim();
  const bare = text.normalize("NFD").replace(/\p{M}/gu, "").replace(/đ/gi, "d").toLowerCase().replace(/[.!,;:]+$/, "");
  return WHOLE.some((r) => r.test(bare)) || LETTERS.some((r) => r.test(text));
}

/** Choice and multi only: the other types have no letters, or a shuffle of their own (`order`). */
export function movable(q: Question): boolean {
  if (q.type !== "choice" && q.type !== "multi") return false;
  // a picture that carries the answers: "A", "B", "C" under it mean themselves
  if (q.choices.every((c, i) => c.text.trim().toLowerCase() === "abcdef"[i])) return false;
  return !q.choices.some((c) => speaksOfOthers(c.text));
}
