/* Service Worker – Quản lí vi phạm (PWA) */
const CACHE = "quan-li-vi-pham-v76";

const ASSETS = [
  "./",
  "./index.html",
  "./login.html",
  "./login.css",
  "./style.css",
  "./theme.css",
  "./tailwind.css",
  "./theme-init.js",
  "./ui.js",
  "./app-auth.js",
  "./auth.js",
  "./student-data.js",
  "./excel.js",
  "./app-shell.js",
  "./profile.html",
  "./profile.js",
  "./admin.html",
  "./admin.js",
  "./danhsach.html",
  "./calendar.html",
  "./quanly-sv.html",
  "./gan-coso.html",
  "./firebase.js",
  "./sendfirebase.js",
  "./list.js",
  "./script.js",
  "./manifest.json",
  "./icon-192.png",
  "./icon-512.png",
  "./icon-512-maskable.png"
];

// Không cache file dữ liệu/công cụ nhạy cảm.
function isSensitive(url) {
  const name = url.pathname.split("/").pop();
  return name === "students.json" || name === "students1.json" ||
    name === "upload-students.html" || name === "xoa-students.html";
}

self.addEventListener("install", (e) => {
  e.waitUntil(
    caches.open(CACHE)
      .then((c) => Promise.allSettled(ASSETS.map((u) => c.add(u))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(
        keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))
      ))
      .then(() => self.clients.claim())
  );
});

function putIfCacheable(request, res) {
  if (!res) return;
  // Chỉ cache phản hồi thành công; bỏ qua opaque/redirect.
  if (res.ok && (res.type === "basic" || res.type === "cors")) {
    const copy = res.clone();
    caches.open(CACHE).then((c) => c.put(request, copy)).catch(() => {});
  }
}

self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET") return;

  let url;
  try {
    url = new URL(req.url);
  } catch {
    return;
  }

  // Dữ liệu sinh viên / tool nội bộ: luôn đi mạng, không cache.
  if (isSensitive(url)) {
    e.respondWith(fetch(req));
    return;
  }

  // HTML: network-first, offline trả đúng trang đã cache, rồi mới về index.
  if (req.mode === "navigate") {
    e.respondWith(
      fetch(req)
        .then((res) => {
          putIfCacheable(req, res);
          return res;
        })
        .catch(async () => {
          const cached = await caches.match(req) ||
            await caches.match(req, { ignoreSearch: true });
          return cached || (await caches.match("./index.html"));
        })
    );
    return;
  }

  // CSS/JS/font/module CDN: stale-while-revalidate.
  e.respondWith(
    caches.match(req).then((cached) => {
      const network = fetch(req)
        .then((res) => {
          putIfCacheable(req, res);
          return res;
        })
        .catch(() => cached);

      return cached || network;
    })
  );
});
