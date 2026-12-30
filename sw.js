// Offline support. Also adds the two headers that let the speech engine use several processor cores.
const V = 'speaking-coach-app-v4', TOOLS = 'speaking-coach-tools-v1';
const SHELL = ['./', 'index.html', 'style.css', 'manifest.webmanifest', 'fonts/bricolage.woff2', 'fonts/figtree.woff2', 'icons/icon-192.png', 'icons/icon.svg', 'audio/clips.json',
  ...['app', 'ui', 'db', 'audio', 'engine', 'signal', 'analysis', 'defaults', 'mouth', 'providers', 'practice', 'groq', 'connect', 'train', 'plan', 'passages', 'voice', 'sounds', 'result', 'progress', 'settings', 'miccheck'].map(f => `js/${f}.js`)];
self.addEventListener('install', e => e.waitUntil((async () => {
  const c = await caches.open(V);
  await c.addAll(SHELL.map(f => new Request(f, { cache: 'reload' })));
  await self.skipWaiting();
})()));
self.addEventListener('activate', e => e.waitUntil((async () => {
  // Only ever touch this app's own caches: other sites share this address.
  for (const k of await caches.keys()) if (k.startsWith('speaking-coach-') && k !== V && k !== TOOLS) await caches.delete(k);
  await self.clients.claim();
})()));
const wrap = r => {
  if (!r || r.type === 'opaque' || r.status === 0) return r;
  const h = new Headers(r.headers);
  h.set('Cross-Origin-Opener-Policy', 'same-origin'); h.set('Cross-Origin-Embedder-Policy', 'require-corp'); h.set('Cross-Origin-Resource-Policy', 'same-origin');
  return new Response(r.body, { status: r.status, statusText: r.statusText, headers: h });
};
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin || !u.href.startsWith(self.registration.scope)) return;
  const path = u.href.slice(self.registration.scope.length).split(/[?#]/)[0];
  e.respondWith((async () => {
    if (/^(models|vendor)\//.test(path)) return wrap(await (await caches.open(TOOLS)).match(e.request, { ignoreSearch: true }) || await fetch(e.request));
    const c = await caches.open(V);
    const hit = await c.match(e.request.mode === 'navigate' ? './' : e.request, { ignoreSearch: true });
    if (/^(audio\/.+\.mp3|fonts\/)/.test(path)) {
      if (hit) return wrap(hit);
      const r = await fetch(e.request); if (r.status === 200) c.put(e.request, r.clone()); return wrap(r);
    }
    // App files come from one saved version, so old and new never mix. Raise V to publish a change.
    return wrap(hit || await fetch(e.request));
  })());
});
