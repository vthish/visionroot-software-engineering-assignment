import { createRoot } from "react-dom/client";
import "./style.css";
const root = createRoot(document.getElementById("root") as HTMLElement);
root.render(<main>Connecting to VisionRoot...</main>);
fetch("/api/health")
  .then((r) => r.json())
  .then((data) => {
    if (data.status !== "ok") throw Error();
    root.render(<main>VisionRoot is online</main>);
  })
  .catch(() =>
    root.render(
      <main role="alert">Service unavailable. Please refresh to retry.</main>,
    ),
  );
