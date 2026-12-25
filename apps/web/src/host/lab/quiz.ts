/** The quiz of the test page: every kind of question a phone can answer without a picture, every length with music, ×2 ×3 ×4. */
const pick = (prompt: string, right: string, wrong: string[], x: object = {}) => ({ type: "choice", prompt, choices: [wrong[0], right, ...wrong.slice(1)].map((text) => ({ text, correct: text === right })), ...x });
export const TEST_QUIZ = {
  harre: 1, title: "Bộ câu hỏi chơi thử", theme: { color: "sea", ground: "class" }, defaults: { timeSec: 10, points: "standard" },
  questions: [
    pick("Hành tinh nào gần Mặt Trời nhất?", "Sao Thuỷ", ["Sao Kim", "Trái Đất", "Sao Hoả"]),
    pick("12 × 12 bằng bao nhiêu?", "144", ["124", "142", "148"], { timeSec: 15 }),
    { type: "multi", prompt: "Chọn các số nguyên tố", timeSec: 15, choices: [{ text: "2", correct: true }, { text: "9" }, { text: "11", correct: true }, { text: "15" }] },
    { type: "order", prompt: "Xếp từ bé đến lớn", timeSec: 20, items: ["Hạt gạo", "Quả chanh", "Quả bóng đá", "Xe buýt"] },
    pick("Sông nào chảy qua Hà Nội?", "Sông Hồng", ["Sông Hương", "Sông Hàn", "Sông Tiền"], { points: "double", explain: { text: "Sông Hồng chảy từ Vân Nam qua Hà Nội rồi ra Vịnh Bắc Bộ." } }),
    { type: "text", prompt: "Thủ đô của nước Pháp là thành phố nào?", timeSec: 20, accept: ["Paris", "Pa-ri"] },
    pick("Nước sôi ở bao nhiêu độ C (áp suất thường)?", "100", ["90", "80", "120"]),
    pick("Nghiệm dương của $x^2 = 81$ là", "9", ["8", "18", "27"], { timeSec: 25 }),
    pick("Ai là tác giả “Truyện Kiều”?", "Nguyễn Du", ["Nguyễn Trãi", "Hồ Xuân Hương", "Tố Hữu"], { points: "triple" }),
    pick("Chất khí nào nhiều nhất trong không khí?", "Nitơ", ["Oxi", "Cacbonic", "Hiđro"]),
    pick("Hình lục giác có mấy cạnh?", "6", ["5", "7", "8"]),
    pick("Đỉnh núi cao nhất Việt Nam là", "Fansipan", ["Bà Đen", "Langbiang", "Tây Côn Lĩnh"], { timeSec: 30, points: "quadruple" }),
  ],
};
