import { createRoot } from "react-dom/client";
import posthog from "posthog-js";
import App from "./App";
import "./index.css";

const POSTHOG_KEY = import.meta.env.VITE_POSTHOG_KEY as string | undefined;
const POSTHOG_HOST = (import.meta.env.VITE_POSTHOG_HOST as string | undefined) ?? "https://us.i.posthog.com";

if (POSTHOG_KEY) {
  posthog.init(POSTHOG_KEY, {
    api_host: POSTHOG_HOST,
    capture_pageview: true,
    session_recording: {
      maskAllInputs: false,
    },
  });

  window.onerror = (msg, src, line, col, err) => {
    posthog.capture("$exception", {
      message: String(msg),
      source: src,
      line,
      col,
      error: String(err),
    });
  };

  window.onunhandledrejection = (event) => {
    posthog.capture("$exception", {
      message: String(event.reason),
      type: "unhandledrejection",
    });
  };

  const origWarn = console.warn.bind(console);
  console.warn = (...args: unknown[]) => {
    posthog.capture("warning_logged", { message: args.join(" ") });
    origWarn(...args);
  };
}

createRoot(document.getElementById("root")!).render(<App />);
