// Standard PWA service worker for XSPY Trader
// Keeps API calls, authentication, and live prices network-only so data is never stale.

const CACHE_NAME = "xspy-pwa-v4";
const STATIC_ASSETS = [
  "/icons/xspy-3d-192.png",
  "/icons/xspy-3d-512.png",
  "/icons/xspy-3d-180.png",
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) => cache.addAll(STATIC_ASSETS))
      .catch(() => {})
  );
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((key) => key !== CACHE_NAME)
          .map((key) => caches.delete(key))
      )
    )
  );
  self.clients.claim();
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const targetUrl = event.notification?.data?.url || "/dashboard";
  event.waitUntil(
    self.clients
      .matchAll({ type: "window", includeUncontrolled: true })
      .then((clientList) => {
        for (const client of clientList) {
          if ("focus" in client) {
            client.focus();
            if ("navigate" in client) {
              return client.navigate(targetUrl);
            }
            return client;
          }
        }
        return self.clients.openWindow(targetUrl);
      })
  );
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  // Never intercept API, auth, or Next.js data requests
  if (
    url.pathname.startsWith("/api/") ||
    url.pathname.startsWith("/auth/") ||
    url.pathname.startsWith("/_next/")
  ) {
    return;
  }

  // Network-first for static app icons so updated icons appear immediately
  if (url.pathname.startsWith("/icons/")) {
    event.respondWith(
      fetch(request)
        .then((res) => {
          if (res.ok) {
            const copy = res.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(request, copy)).catch(() => {});
          }
          return res;
        })
        .catch(() => caches.match(request))
    );
    return;
  }

  // Network-first for navigation pages with clean offline fallback
  if (request.mode === "navigate") {
    event.respondWith(
      fetch(request).catch(
        () =>
          new Response(
            `<!doctype html><html lang="en"><head><meta charset="utf-8"/><meta name="viewport" content="width=device-width,initial-scale=1"/><title>XSPY Trader - Offline</title><style>body{margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;background:#050b18;color:#f8fafc;font-family:system-ui,-apple-system,sans-serif;text-align:center;padding:24px}.card{max-width:360px;padding:28px;border-radius:16px;background:rgba(15,23,42,.9);border:1px solid rgba(56,189,248,.25)}h1{font-size:20px;margin:0 0 10px}p{font-size:14px;color:#94a3b8;margin:0 0 20px}button{background:#2563eb;color:#fff;border:0;padding:12px 20px;border-radius:10px;font-weight:600;cursor:pointer}</style></head><body><div class="card"><h1>No Internet Connection</h1><p>Please check your connection and try again to access XSPY Trader.</p><button onclick="location.reload()">Retry</button></div></body></html>`,
            {
              status: 503,
              headers: { "Content-Type": "text/html; charset=utf-8" },
            }
          )
      )
    );
  }
});
