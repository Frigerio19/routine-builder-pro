// Minimal Service Worker for Juli Vigano App.
// It enables installability and push notifications without caching JS/CSS.
// Avoiding script caches prevents installed apps from getting stuck on stale builds.

self.addEventListener("install", (event) => {
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const names = await caches.keys();
      await Promise.all(names.map((n) => caches.delete(n)));
      await self.clients.claim();
    })()
  );
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;

  const url = new URL(req.url);

  // Never touch cross-origin requests (Supabase, fonts CDNs, etc.)
  if (url.origin !== self.location.origin) return;

  // Never cache HTML / navigations — always network-first, fall back to a
  // simple offline message only if the network truly fails.
  const accept = req.headers.get("accept") || "";
  const isHTML = req.mode === "navigate" || accept.includes("text/html");
  if (isHTML) {
    event.respondWith(
      fetch(req).catch(
        () =>
          new Response(
            "<h1>Sin conexión</h1><p>Volvé a intentar cuando tengas internet.</p>",
            { headers: { "content-type": "text/html; charset=utf-8" }, status: 503 }
          )
      )
    );
    return;
  }

  // All static assets go directly to the network. This avoids stale module chunks
  // after a publish, which is what can leave the installed app on the splash screen.
});

// ─────────── Web Push ───────────
self.addEventListener("push", (event) => {
  let data = {};
  try { data = event.data ? event.data.json() : {}; } catch { data = { title: "Juli Vigano", body: event.data ? event.data.text() : "" }; }
  const title = data.title || "Juli Vigano";
  const options = {
    body: data.body || "",
    icon: "/app-icon.svg",
    badge: "/app-icon.svg",
    tag: data.tag || "default",
    data: { url: data.url || "/" },
    vibrate: [80, 40, 80],
  };
  event.waitUntil(self.registration.showNotification(title, options));
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const targetUrl = (event.notification.data && event.notification.data.url) || "/";
  event.waitUntil((async () => {
    const all = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    for (const c of all) {
      try {
        const u = new URL(c.url);
        if (u.origin === self.location.origin) {
          await c.focus();
          if ("navigate" in c) await c.navigate(targetUrl);
          return;
        }
      } catch {}
    }
    if (self.clients.openWindow) await self.clients.openWindow(targetUrl);
  })());
});
