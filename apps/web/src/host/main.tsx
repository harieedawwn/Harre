import "../text/host"; // before everything that says something
import { lazy, Suspense } from "react";
import { createRoot } from "react-dom/client";
import "../ui/plain.css";
import "../ui/fonts-host.css";
import { App } from "./App";
import { useSearch } from "./shell/nav";

const Editor = lazy(() => import("../editor/Editor").then((m) => ({ default: m.Editor })));
const CinePage = lazy(() => import("./film/page").then((m) => ({ default: m.CinePage })));
const View = lazy(() => import("../editor/View").then((m) => ({ default: m.View })));

// /host            projector
// /cine.html       one cutscene alone, to look at closely
// /host?edit[=id]  editor (new / saved quiz)   /host?copy=id  copy of a shared quiz   /host?view=id  share page
function Root() {
  const q = new URLSearchParams(useSearch());
  if (location.pathname.startsWith("/cine")) return <CinePage />;
  if (q.has("edit") || q.has("copy")) return <Editor key={q.toString()} quizId={q.get("edit") || q.get("copy") || null} copy={q.has("copy")} />;
  return q.get("view") ? <View quizId={q.get("view")!} /> : <App />;
}
createRoot(document.getElementById("root")!).render(<Suspense fallback={null}><Root /></Suspense>);
