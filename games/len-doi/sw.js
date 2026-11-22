/* Lên Đời — service worker: chơi được khi mạng yếu. Không bao giờ cache lời gọi tới máy chấm. */
const VERSION = "len-doi-v1.3.0";
const SHELL = ["./", "index.html", "config.js", "css/app.css", "js/app.js", "js/chart.js", "js/fx.js", "js/grader-core.js", "js/select.js", "js/lunar.js", "giapha/index.html",
  "data/bank.json", "manifest.webmanifest", "icons/icon.svg", "icons/icon-192.png", "icons/icon-512.png"];
self.addEventListener("install", (e) => { e.waitUntil(caches.open(VERSION).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting())); });
self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== VERSION).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener("fetch", (e) => {
  const req = e.request, url = new URL(req.url);
  if (req.method !== "GET") return;                                   // POST tới máy chấm: luôn đi mạng
  if (/script\.google(usercontent)?\.com$/.test(url.hostname)) return;
  if (/fonts\.(googleapis|gstatic)\.com$/.test(url.hostname)) {       // font: cache dần
    e.respondWith(caches.open(VERSION + "-fonts").then(async (c) => (await c.match(req)) || fetch(req).then((r) => { c.put(req, r.clone()); return r; })));
    return;
  }
  if (url.origin !== location.origin) return;
  if (url.pathname.endsWith("config.js")) {                           // cấu hình: ưu tiên mạng
    e.respondWith(fetch(req).then((r) => { caches.open(VERSION).then((c) => c.put(req, r.clone())); return r; }).catch(() => caches.match(req)));
    return;
  }
  e.respondWith(caches.match(req, { ignoreSearch: true }).then((hit) => hit || fetch(req).then((r) => {
    if (r.ok && r.type === "basic") { const cp = r.clone(); caches.open(VERSION).then((c) => c.put(req, cp)); }
    return r;
  }).catch(() => caches.match("index.html"))));
});
