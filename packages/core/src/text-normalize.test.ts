import { describe, expect, it } from "vitest";
import { answerMatches, cleanName, normalizeAnswer, stripDiacritics, uniqueName } from "./text-normalize.js";

describe("text normalise", () => {
  it("Hà Nội vs ha noi only matches with ignoreDiacritics", () => {
    expect(answerMatches("ha noi", ["Hà Nội"])).toBe(false);
    expect(answerMatches("ha noi", ["Hà Nội"], true)).toBe(true);
    expect(answerMatches("  HÀ   NỘI. ", ["Hà Nội"])).toBe(true);
  });
  it("NFD input equals NFC accept", () => {
    expect(answerMatches("Hà Nội".normalize("NFD"), ["Hà Nội"])).toBe(true);
  });
  it("strips đ and trailing punctuation", () => {
    expect(stripDiacritics("Đường Đại Cồ Việt")).toBe("Duong Dai Co Viet");
    expect(normalizeAnswer("x = 3!!")).toBe("x = 3");
  });
  it("empty answer never matches", () => {
    expect(answerMatches("  ", [""])).toBe(false);
  });
  it("names: control chars, length, dedupe", () => {
    expect(cleanName("  Nguyễn\u0000  Thị\u202e Minh Khai Phương Anh ")).toBe("Nguyễn Thị Minh Khai");
    expect(uniqueName("An", ["an", "An 2"])).toBe("An 3");
    expect([...uniqueName("Nguyễn Thị Minh Khai", ["Nguyễn Thị Minh Khai"])].length).toBeLessThanOrEqual(20);
  });
});
