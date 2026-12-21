import { createRoot } from "react-dom/client";
import App from "./App.tsx";
import "./index.css";

const isStandalone = (() => {
  if (typeof window === "undefined") return false;
  return (
    window.matchMedia?.("(display-mode: standalone)")?.matches ||
    // @ts-expect-error iOS standalone
    window.navigator.standalone === true
  );
})();

if (typeof window !== "undefined") {
  const savedClientPath = window.localStorage.getItem("client-portal-start-path");
  const currentPath = `${window.location.pathname}${window.location.search}${window.location.hash}`;
  const isRootOrCoachLogin = currentPath === "/" || currentPath === "" || currentPath.startsWith("/login");

  // In standalone (installed PWA), never show the coach login as the first screen.
  // Old installed icons may still be pinned to "/" or "/login", so send them to
  // the client portal login when no client token was saved yet.
  if (isStandalone && isRootOrCoachLogin) {
    window.history.replaceState(null, "", savedClientPath || "/portal-login");
  } else if (savedClientPath && currentPath.startsWith("/open")) {
    window.history.replaceState(null, "", savedClientPath);
  }
}

// ---------- Service Worker registration ----------
// Only register in production, not in local dev or iframes.
if (typeof window !== "undefined" && "serviceWorker" in navigator) {
  const host = window.location.hostname;
  const isLocalhost = host === "localhost" || host === "127.0.0.1";
  const inIframe = (() => {
    try { return window.self !== window.top; } catch { return true; }
  })();

  if (isLocalhost || inIframe) {
    // Defensive cleanup: if a SW was ever registered here, remove it so the
    // preview/dev experience stays fresh.
    navigator.serviceWorker.getRegistrations().then((regs) => {
      regs.forEach((r) => r.unregister());
    });
  } else {
    window.addEventListener("load", () => {
      navigator.serviceWorker.register("/sw.js").catch(() => {});
    });
  }
}

createRoot(document.getElementById("root")!).render(<App />);

// Señal para el watchdog inline del HTML: si este módulo cargó, React ya puede tomar control.
(window as Window & { __jvAppMounted?: boolean }).__jvAppMounted = true;

// Ocultar splash inicial una vez que React montó
requestAnimationFrame(() => {
  const splash = document.getElementById("app-splash");
  if (!splash) return;
  splash.classList.add("hide");
  setTimeout(() => splash.remove(), 400);
});
