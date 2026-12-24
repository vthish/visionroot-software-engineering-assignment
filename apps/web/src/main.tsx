import { createRoot } from "react-dom/client";
import { App } from "./app/App";
import "@fontsource-variable/inter";
import "./styles/style.css";
createRoot(document.getElementById("root") as HTMLElement).render(<App />);
