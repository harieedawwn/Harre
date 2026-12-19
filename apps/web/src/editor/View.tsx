import { useEffect, useState } from "react";
import type { Quiz } from "@harre/core";
import { t } from "../text/t";

/** /q/<id> share page: title, question count, play, copy-to-edit. */
export function View({ quizId }: { quizId: string }) {
  const [quiz, setQuiz] = useState<Quiz | null | "none">(null);
  const [msg, setMsg] = useState<string | null>(null);
  useEffect(() => {
    void fetch(`/api/quiz/${quizId}`).then(async (r) => setQuiz(r.ok ? ((await r.json()) as Quiz) : "none"));
  }, [quizId]);
  const play = async () => {
    setMsg(t("editor.starting"));
    const res = await fetch("/api/rooms", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ quizId }) });
    if (!res.ok) return setMsg(t("host.errCreate"));
    localStorage.setItem("harre.host.room", JSON.stringify(await res.json()));
    location.href = "/host";
  };
  if (quiz === null) return <main style={{ padding: 24 }}>{t("editor.starting")}</main>;
  if (quiz === "none") return <main style={{ padding: 24 }}>{t("editor.errLoad")}</main>;
  return (
    <main style={{ maxWidth: 640, margin: "0 auto", padding: 24, display: "grid", gap: 12 }}>
      <h1 style={{ margin: 0 }}>{quiz.title}</h1>
      <p>{t("editor.viewQuestions", { n: quiz.questions.length })}</p>
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
        <button onClick={() => void play()}>{t("editor.play")}</button>
        <a href={`/host?copy=${quizId}`}>{t("editor.duplicate")}</a>
        <a href="/host">{t("editor.back")}</a>
      </div>
      <p role="status">{msg}</p>
    </main>
  );
}
