import { useState } from "react";
import { RefreshCw } from "lucide-react";
import { toast } from "sonner";

/**
 * Forces the PWA to reload with fresh code and data:
 *  - clears sessionStorage (portal cache)
 *  - clears CacheStorage (service worker caches)
 *  - unregisters app service workers (keeps messaging workers)
 *  - hard reloads
 */
async function hardRefreshApp() {
  try {
    sessionStorage.clear();
  } catch {}
  try {
    if ("caches" in window) {
      const names = await caches.keys();
      await Promise.allSettled(names.map((n) => caches.delete(n)));
    }
  } catch {}
  try {
    if ("serviceWorker" in navigator) {
      const regs = await navigator.serviceWorker.getRegistrations();
      await Promise.allSettled(
        regs
          .filter((r) => {
            const url = r.active?.scriptURL || r.installing?.scriptURL || r.waiting?.scriptURL || "";
            // Do not touch messaging workers (Firebase, OneSignal, etc.)
            return !/firebase-messaging|OneSignal/i.test(url);
          })
          .map((r) => r.unregister())
      );
    }
  } catch {}
  // Bust HTTP cache with a query param.
  const url = new URL(window.location.href);
  url.searchParams.set("_r", Date.now().toString());
  window.location.replace(url.toString());
}

export default function RefreshAppButton() {
  const [loading, setLoading] = useState(false);

  const onClick = async () => {
    if (loading) return;
    setLoading(true);
    toast.loading("Actualizando app...", { id: "refresh-app" });
    await new Promise((r) => setTimeout(r, 200));
    await hardRefreshApp();
  };

  return (
    <button
      type="button"
      onClick={onClick}
      disabled={loading}
      title="Actualizar aplicación y limpiar caché viejo"
      aria-label="Actualizar aplicación y limpiar caché viejo"
      className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-full text-[11px] font-semibold text-muted-foreground hover:text-primary hover:bg-primary/10 transition disabled:opacity-50"
    >
      <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
      <span>Actualizar</span>
    </button>
  );
}
