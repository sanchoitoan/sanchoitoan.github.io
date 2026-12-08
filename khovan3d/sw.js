/* Kho Vận 3D — service worker (v7.3): cho phép cài game như ứng dụng và chơi khi không có mạng.
   - Trang game (index.html): ưu tiên tải từ mạng để luôn có bản mới nhất; mất mạng hoặc mạng quá chậm thì dùng bản đã lưu trên máy.
   - Biểu tượng, manifest: dùng bản đã lưu.
   - Nhạc nền (thư mục nhac/): bản nào đã nghe một lần thì lưu lại, lần sau phát ngay và phát được cả khi mất mạng.
   - Không đụng tới các yêu cầu gửi ra máy chủ khác (Google Sheets nhận kết quả của học sinh).
   Khi thay biểu tượng hoặc manifest, hãy đổi chuỗi VER bên dưới để điện thoại tải lại.
   Khi THAY TỆP NHẠC (chép đè tệp .mp3 cùng tên), hãy tăng NHAC_VER (vd. '1' → '2') để máy học sinh bỏ nhạc cũ, tải nhạc mới. */
const VER = 'khovan3d-v7.3-20261206';
const NHAC_VER = '1';
const NHAC = 'khovan3d-nhac-' + NHAC_VER;
const PAGE = ['./', './index.html'];
const FILES = ['./manifest.webmanifest', './icons/icon-192.png', './icons/icon-512.png', './icons/icon-maskable-512.png', './icons/apple-touch-icon.png'];
const WAIT_MS = 6000;   // chờ mạng tối đa 6 giây rồi dùng bản đã lưu

self.addEventListener('install', e => {
  e.waitUntil((async () => {
    const c = await caches.open(VER);
    try { const r = await fetch(new Request('./', { cache: 'reload' })); if (r.ok) { await c.put('./', r.clone()); await c.put('./index.html', r); } } catch (err) { }
    await Promise.all(FILES.map(u => fetch(new Request(u, { cache: 'reload' })).then(r => r.ok ? c.put(u, r) : null).catch(() => null)));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', e => {
  e.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter(k => k.startsWith('khovan3d-') && k !== VER && k !== NHAC).map(k => caches.delete(k)));
    await self.clients.claim();
  })());
});

async function fromCache(req) {
  const c = await caches.open(VER);
  return (await c.match(req, { ignoreSearch: true })) || (await c.match('./index.html')) || (await c.match('./'));
}

async function pageFirst(req) {
  const c = await caches.open(VER);
  const net = fetch(req).then(r => { if (r && r.ok && r.type === 'basic') { c.put('./', r.clone()); c.put('./index.html', r.clone()); } return r; });
  net.catch(() => { });                                  // tránh báo lỗi thừa khi đã trả bản lưu
  const timer = new Promise(res => setTimeout(() => res(null), WAIT_MS));
  try {
    const r = await Promise.race([net, timer]);
    if (r) return r;                                   // mạng trả lời kịp
    const hit = await fromCache(req); if (hit) return hit;   // mạng chậm: dùng bản đã lưu (bản mới vẫn được lưu khi tải xong)
    return await net;
  } catch (err) {
    const hit = await fromCache(req); if (hit) return hit;   // mất mạng
    return Response.error();
  }
}

/* nhạc nền: lưu trọn tệp (không lưu phần tải dở / yêu cầu Range) */
async function music(req) {
  const c = await caches.open(NHAC);
  const hit = await c.match(req, { ignoreSearch: true });
  if (hit) return hit;
  const r = await fetch(req);
  if (r && r.status === 200 && r.type === 'basic') { try { await c.put(req, r.clone()); } catch (err) { } }
  return r;
}

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url), scope = new URL(self.registration.scope);
  if (url.origin !== scope.origin || !url.pathname.startsWith(scope.pathname)) return;   // máy chủ khác: để trình duyệt tự xử lý
  const rel = url.pathname.slice(scope.pathname.length);
  if (req.mode === 'navigate' || rel === '' || rel === 'index.html') { e.respondWith(pageFirst(req)); return; }
  if (rel.startsWith('nhac/')) { if (req.headers.has('range')) return; e.respondWith(music(req)); return; }
  e.respondWith(caches.open(VER).then(c => c.match(req, { ignoreSearch: true }).then(hit => hit || fetch(req).then(r => {
    if (r && r.ok && r.type === 'basic') c.put(req, r.clone());
    return r;
  }))));
});
