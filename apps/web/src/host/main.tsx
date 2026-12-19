import { lazy, Suspense } from "react";
import { createRoot } from "react-dom/client";
import "../ui/plain.css";
import "../ui/fonts-host";
import { App } from "./App";

const Editor = lazy(() => import("../editor/Editor").then((m) => ({ default: m.Editor })));
const View = lazy(() => import("../editor/View").then((m) => ({ default: m.View })));

// /host            projector
// /host?edit[=id]  editor (new / saved quiz)   /host?copy=id  copy of a shared quiz   /host?view=id  share page
const q = new URLSearchParams(location.search);
const page = q.has("edit") || q.has("copy") ? <Editor quizId={q.get("edit") || q.get("copy") || null} copy={q.has("copy")} /> : q.get("view") ? <View quizId={q.get("view")!} /> : <App />;

createRoot(document.getElementById("root")!).render(<Suspense fallback={null}>{page}</Suspense>);
