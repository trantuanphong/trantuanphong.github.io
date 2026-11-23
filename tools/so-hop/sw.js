// Service worker của Sổ Họp: lưu giao diện ứng dụng để mở được khi không có mạng.
// Mô hình AI và bộ chạy WASM KHÔNG đi qua đây — ứng dụng tự quản lý trong Cache Storage "sohop-models-v1"
// (người dùng xem/xoá được trong mục Dữ liệu).
const VERSION = "4.1.0-9c267313";
const APP_CACHE = "sohop-app-" + VERSION;
const SHELL = ["./","index.html","manifest.webmanifest","lib/app.js","lib/notes.js","lib/segmenter.js","lib/pcm-worklet.js","lib/engine-worker.js","lib/bench-worker.js","icons/icon-192.png","icons/icon-512.png","icons/maskable-512.png","icons/apple-touch-icon.png"];
self.addEventListener("install", (e) => { e.waitUntil(caches.open(APP_CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting())); });
self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k.startsWith("sohop-app-") && k !== APP_CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== "GET" || url.origin !== location.origin) return;
  if (url.pathname.includes("/models/") || url.pathname.endsWith(".wasm")) return; // do ứng dụng tự quản lý
  if (e.request.mode === "navigate") { // trang: ưu tiên bản mới trên mạng, mất mạng thì dùng bản đã lưu
    e.respondWith(fetch(e.request).then((r) => { const c = r.clone(); caches.open(APP_CACHE).then((x) => x.put("./", c)); return r; })
      .catch(() => caches.match("./", { ignoreSearch: true }).then((r) => r || caches.match("index.html"))));
    return;
  }
  e.respondWith(caches.match(e.request, { ignoreSearch: true }).then((hit) => hit || fetch(e.request)));
});
