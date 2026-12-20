/* Cache public shell only. Never cache Supabase responses, auth, or user messages. */
const CACHE='polaris-public-v2';
const SHELL=['./','./index.html','./offline.html','./manifest.webmanifest','./CssMap/Messages.css','./CssMap/home.css','./CssMap/feed.css','./CssMap/primary.css','./CssMap/pastel.css','./CssMap/chat-theme-fixes.css','./CssMap/image-viewer.css','./Scripts/tWR.js','./Scripts/Feed.js','./Scripts/theme.js','./Scripts/push-notifications.js','./CDN/icon-192.png','./CDN/icon-512.png','./CDN/icon-maskable-512.png'];
self.addEventListener('install',e=>e.waitUntil(caches.open(CACHE).then(c=>Promise.allSettled(SHELL.map(u=>c.add(u)))).then(()=>self.skipWaiting())));
self.addEventListener('activate',e=>e.waitUntil(Promise.all([caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('polaris-public-')&&k!==CACHE).map(k=>caches.delete(k)))),self.clients.claim()])));
self.addEventListener('fetch',e=>{
 const r=e.request,u=new URL(r.url);if(r.method!=='GET'||u.origin!==location.origin||r.headers.has('authorization'))return;
 if(r.mode==='navigate'){e.respondWith(fetch(r).catch(async()=>await caches.match(r,{ignoreSearch:true})||await caches.match('./offline.html')));return;}
 const rel='./'+u.pathname.slice(new URL(self.registration.scope).pathname.length);
 if(!SHELL.includes(rel))return;
 e.respondWith(caches.match(r).then(cached=>cached||fetch(r)));
});
/* APPEND this code to the EXISTING Polaris sw.js. Do not load it as a page script. */
self.addEventListener('push', event => {
  let data = {};
  try { data = event.data?.json() || {}; } catch { /* empty push */ }
  if (data.title !== 'New message on Polaris') return;
  event.waitUntil(self.registration.showNotification('New message on Polaris', {
    body:'You have a new direct message.',
    icon:'./CDN/icon-192.png',
    badge:'./CDN/icon-192.png',
    tag:typeof data.tag === 'string' ? data.tag : 'polaris-message',
    data:{url:'./#messages'}
  }));
});
self.addEventListener('notificationclick', event => {
  event.notification.close();
  const target = new URL('./#messages',self.registration.scope).href;
  event.waitUntil((async () => {
    const clientsList = await self.clients.matchAll({type:'window',includeUncontrolled:true});
    for (const client of clientsList) {
      if (new URL(client.url).origin === self.location.origin) {
        await client.focus();
        client.postMessage({type:'POLARIS_OPEN_MESSAGES'});
        return;
      }
    }
    await self.clients.openWindow(target);
  })());
});
