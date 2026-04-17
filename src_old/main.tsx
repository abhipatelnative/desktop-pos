import { createRoot } from "react-dom/client";
import App from "./App.tsx";
import "./index.css";

// Prevent accidental value changes on number inputs via mouse wheel.
window.addEventListener(
  "wheel",
  (event) => {
    const activeElement = document.activeElement;
    if (
      activeElement instanceof HTMLInputElement &&
      activeElement.type === "number" &&
      event.target === activeElement
    ) {
      activeElement.blur();
    }
  },
  { capture: true },
);

createRoot(document.getElementById("root")!).render(<App />);
