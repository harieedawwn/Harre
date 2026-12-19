// share links /q/<id> belong to the host app: hand over before loading anything else
const share = location.pathname.match(/^\/q\/([0-9A-Za-z]{8})\/?$/);
if (share) location.replace(`/host?view=${share[1]}`);

import { createRoot } from "react-dom/client";
import "../ui/plain.css";
import "../ui/fonts-play";
import { App } from "./App";

createRoot(document.getElementById("root")!).render(<App />);
