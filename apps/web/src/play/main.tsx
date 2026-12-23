// share links /q/<id> belong to the host app: hand over before loading anything else
const share = location.pathname.match(/^\/q\/([0-9A-Za-z]{8})\/?$/);
if (share) location.replace(`/host?view=${share[1]}`);

import { createRoot } from "react-dom/client";
import "../ui/plain.css";
import "../ui/fonts.css";
import { parseHash } from "../net/token";
import { App } from "./App";

// a wide window without an invite gets the home page here too (quizzes, class tools, a code field); phones never load it
if (!share && innerWidth >= 900 && !parseHash(location.hash)) void import("../host/main");
else createRoot(document.getElementById("root")!).render(<App />);
