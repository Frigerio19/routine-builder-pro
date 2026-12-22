// Service Worker for Juli Vigano App.
// Caches hashed static assets for offline use while keeping HTML network-first.

const CACHE_NAME = "jv-static-v1";

self.addEventListener("install", (event) => {
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const names = await caches.keys();
      await Promise.all(names.filter((n) => n !== CACHE_NAME).map((n) => caches.delete(n)));
      await self.clients.claim();
    })()
  );
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;

  const url = new URL(req.url);

  if (url.origin !== self.location.origin) return;

  const accept = req.headers.get("accept") || "";
  const isHTML = req.mode === "navigate" || accept.includes("text/html");
  if (isHTML) {
    event.respondWith(
      fetch(req).catch(
        () =>
          caches.match("/index.html").then((cached) =>
            cached ||
            new Response(
              "<h1>Sin conexión</h1><p>Volvé a intentar cuando tengas internet.</p>",
              { headers: { "content-type": "text/html; charset=utf-8" }, status: 503 }
            )
          )
      )
    );
    return;
  }

  // Hashed assets (Vite adds content hashes like .abc123.js/.css) — cache-first.
  // Unhashed assets (manifest.json, icons, og-preview) — network-first with cache fallback.
  const isHashed = /\.[a-f0-9]{8,}\.(js|css|woff2?|png|jpg|svg|webp)(\?|$)/.test(url.pathname);

  if (isHashed) {
    event.respondWith(
      caches.match(req).then((cached) =>
        cached ||
        fetch(req).then((res) => {
          if (res.ok) {
            const clone = res.clone();
            caches.open(CACHE_NAME).then((c) => c.put(req, clone));
          }
          return res;
        }).catch(() => new Response("", { status: 503 }))
      )
    );
  } else {
    event.respondWith(
      fetch(req).then((res) => {
        if (res.ok) {
          const clone = res.clone();
          caches.open(CACHE_NAME).then((c) => c.put(req, clone));
        }
        return res;
      }).catch(() => caches.match(req).then((c) => c || new Response("", { status: 503 })))
    );
  }
});

// ─────────── Web Push ───────────
self.addEventListener("push", (event) => {
  let data = {};
  try { data = event.data ? event.data.json() : {}; } catch { data = { title: "Juli Vigano", body: event.data ? event.data.text() : "" }; }
  const title = data.title || "Juli Vigano";
  const options = {
    body: data.body || "",
    icon: "/app-icon-192.png",
    badge: "/app-icon-192.png",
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
