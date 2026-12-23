import { useEffect, useState } from "react";
import { resolveTheme, type Quiz } from "@harre/core";
import { Cover } from "../host/home/Cover";
import { go } from "../host/shell/nav";
import { Ctl, Sec, Shell } from "../host/shell/Shell";
import { t } from "../text/t";
import s from "./editor.module.css";

/** /q/<id> share page: cover, title, question count, play, copy to edit. */
export function View({ quizId }: { quizId: string }) {
  const [quiz, setQuiz] = useState<Quiz | null | "none">(null);
  const [msg, setMsg] = useState<string | null>(null);
  useEffect(() => {
    fetch(`/api/quiz/${quizId}`).then(async (r) => setQuiz(r.ok ? ((await r.json()) as Quiz) : "none"), () => setQuiz("none"));
  }, [quizId]);
  const play = async () => {
    setMsg(t("editor.starting"));
    const res = await fetch("/api/rooms", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ quizId }) }).catch(() => null);
    if (!res?.ok) return setMsg(t("host.errCreate"));
    try { localStorage.setItem("harre.host.room", JSON.stringify({ ...((await res.json()) as object), quizId })); } catch { return setMsg(t("host.errCreate")); }
    go("/host");
  };
  const ok = quiz !== null && quiz !== "none";
  return (
    <Shell menuOpen={false} onMenu={() => {}} menuLabel="" strip={<span role="status">{msg}</span>}>
      <main className={s.share} tabIndex={0}>
        {quiz === "none" && <h1 role="alert">{t("editor.errLoad")}</h1>}
        {ok && (
          <>
            <div className={s.pic} style={{ viewTransitionName: "scene" }}><Cover id={quizId} theme={resolveTheme(quiz.theme, quizId)} two /></div>
            <h1>{quiz.title}</h1>
            <p>{t("editor.viewQuestions", { n: quiz.questions.length })}</p>
          </>
        )}
      </main>
      {ok ? <Ctl primary={{ label: t("editor.play"), onClick: () => void play() }}><Sec onClick={() => go(`/host?copy=${quizId}`)}>{t("editor.duplicate")}</Sec></Ctl>
        : quiz === "none" && <Ctl primary={{ label: t("editor.back"), onClick: () => go("/host") }} />}
    </Shell>
  );
}
