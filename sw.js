// Increase the shell version whenever a bundled file changes. A new worker
// activates after existing windows close, so an edit never forces a reload.
const prefix='paste-been:'+self.registration.scope+':';
const version=prefix+'shell-7';
const shell=[
  './', 'index.html', 'style.css', 'motion.css', 'icon.svg', 'manifest.webmanifest',
  'format.js', 'art.js', 'library.js', 'views.js', 'app.js', 'install.js',
  'assets/marked.umd.js', 'assets/purify.min.js', 'assets/icons.js',
  'assets/dm-sans.woff2', 'assets/jetbrains-mono.woff2', 'assets/newsreader.woff2',
  'assets/apple-touch-icon.png', 'assets/icon-192.png', 'assets/icon-512.png', 'assets/maskable-512.png'
].map(path=>new URL(path,self.registration.scope).href);

self.addEventListener('install',event=>{
  event.waitUntil(caches.open(version).then(cache=>
    cache.addAll(shell.map(url=>new Request(url,{cache:'reload'})))
  ));
});
self.addEventListener('activate',event=>{
  event.waitUntil((async()=>{
    const obsolete=(await caches.keys()).filter(key=>key.startsWith(prefix) && key!==version);
    await Promise.all(obsolete.map(key=>caches.delete(key)));
    await self.clients.claim();
  })());
});
self.addEventListener('fetch',event=>{
  const request=event.request;
  if(request.method!=='GET') return;
  const url=new URL(request.url);
  // Request URLs keep any #fragment, which never names a different file.
  url.hash='';
  if(request.mode==='navigate') url.search='';
  // Cache only our own application files, never templates or external links.
  if(!shell.includes(url.href)) return;
  event.respondWith(caches.open(version).then(async cache=>
    (await cache.match(url.href)) || fetch(request)
  ));
});
