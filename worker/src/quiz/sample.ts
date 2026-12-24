/** The built-in quiz: rooms without a quiz id play it, and `switch` reaches it as "sample". */
import { parseQuiz, type Quiz } from "@harre/core";
import sample from "@harre/core/quiz/samples/sample-vi.json";

export function sampleQuiz(): Quiz {
  const r = parseQuiz(sample);
  if (!r.ok) throw new Error("sample quiz invalid");
  return r.quiz;
}
