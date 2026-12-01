/* Simple hisab — Service Worker (অফলাইন সাপোর্ট)
   নতুন ভার্সন দিলে নিচের CACHE নামের সংখ্যা বাড়িয়ে দিন। */
const CACHE = 'amar-hisab-v30-24';
const FONT_CACHE = 'amar-hisab-fonts-v1';
const SHELL = [
  './',
  './index.html',
  './manifest.json',
  './icon-192.png',
  './icon-512.png',
  './icon-maskable-512.png'
];
const FONT_HOSTS = ['fonts.googleapis.com', 'fonts.gstatic.com'];

self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(CACHE)
      .then(cache => Promise.all(SHELL.map(u => cache.add(u).catch(() => {}))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys
        .filter(k => k !== CACHE && k !== FONT_CACHE)
        .map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

function staleWhileRevalidate(request, cacheName) {
  return caches.open(cacheName).then(cache =>
    cache.match(request, { ignoreSearch: true }).then(hit => {
      const net = fetch(request).then(res => {
        if (res && (res.ok || res.type === 'opaque')) cache.put(request, res.clone());
        return res;
      }).catch(() => hit);
      return hit || net;
    })
  );
}

self.addEventListener('fetch', event => {
  const req = event.request;
  if (req.method !== 'GET') return;               // ব্যাকআপ (POST) ইত্যাদি স্পর্শ করা হবে না
  const url = new URL(req.url);

  // Google Fonts: একবার লোড হলে অফলাইনেও থাকবে
  if (FONT_HOSTS.includes(url.hostname)) {
    event.respondWith(staleWhileRevalidate(req, FONT_CACHE));
    return;
  }

  // অন্য সব বাইরের সাইট (যেমন Google Apps Script) সরাসরি নেটওয়ার্কে যাবে
  if (url.origin !== self.location.origin) return;

  // পেজ খোলা: আগে নেটওয়ার্ক (সর্বদা নতুন ভার্সন), না পেলে সংরক্ষিত কপি
  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req).then(res => {
        if (res && res.ok) {
          const copy = res.clone();
          caches.open(CACHE).then(c => c.put('./index.html', copy));
        }
        return res;
      }).catch(() =>
        caches.match('./index.html', { ignoreSearch: true })
          .then(r => r || caches.match('./', { ignoreSearch: true }))
      )
    );
    return;
  }

  // আইকন, manifest ইত্যাদি
  event.respondWith(staleWhileRevalidate(req, CACHE));
});

/* ---- v47: রিমাইন্ডার (পিরিয়ডিক সিঙ্ক + নোটিশে ট্যাপ) ---- */
function kvGet(key){return new Promise(res=>{try{const r=indexedDB.open('ahRemind',1);r.onupgradeneeded=()=>r.result.createObjectStore('kv');r.onerror=()=>res(null);r.onsuccess=()=>{try{const q=r.result.transaction('kv','readonly').objectStore('kv').get(key);q.onsuccess=()=>res(q.result||null);q.onerror=()=>res(null)}catch(e){res(null)}}}catch(e){res(null)}})}
function kvSet(key,val){return new Promise(res=>{try{const r=indexedDB.open('ahRemind',1);r.onupgradeneeded=()=>r.result.createObjectStore('kv');r.onerror=()=>res();r.onsuccess=()=>{try{const t=r.result.transaction('kv','readwrite');t.objectStore('kv').put(val,key);t.oncomplete=()=>res();t.onerror=()=>res()}catch(e){res()}}}catch(e){res()}})}
const p2=n=>(n<10?'0':'')+n;
function todayStr(){const d=new Date();return d.getFullYear()+'-'+p2(d.getMonth()+1)+'-'+p2(d.getDate())}
self.addEventListener('periodicsync', event => {
  if (event.tag !== 'ah-remind') return;
  event.waitUntil((async () => {
    const cfg = await kvGet('cfg'), done = await kvGet('ahRemindNotified');
    if (!cfg || !cfg.on || !cfg.last) return;
    const t = todayStr();
    if (done === t) return;
    const days = Math.round((new Date(t + 'T00:00:00') - new Date(cfg.last + 'T00:00:00')) / 864e5);
    if (days < (cfg.days || 2)) return;
    const bn = String(days).replace(/\d/g, d => '০১২৩৪৫৬৭৮৯'[d]);
    await self.registration.showNotification(cfg.en ? 'Simple hisab' : 'Simple hisab', {
      body: cfg.en ? 'Nothing added for ' + days + ' days \u2014 add today\u2019s expenses' : bn + ' দিন হিসাব লেখা হয়নি — আজকের খরচ লিখে ফেলুন',
      icon: './icon-192.png', badge: './icon-192.png', tag: 'ah-remind'
    });
    await kvSet('ahRemindNotified', t);
  })());
});
self.addEventListener('notificationclick', event => {
  event.notification.close();
  event.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(list => {
    for (const c of list) { if ('focus' in c) return c.focus(); }
    return self.clients.openWindow('./');
  }));
});
