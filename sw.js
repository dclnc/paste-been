// Increase the shell version whenever a bundled file changes. A new worker
// activates after existing windows close, so an edit never forces a reload.
const prefix='paste-been:'+self.registration.scope+':';
const version=prefix+'shell-9';
const shell=[
  './', 'index.html', 'style.css', 'motion.css', 'icon.svg', 'manifest.webmanifest',
  'format.js', 'art.js', 'library.js', 'views.js', 'app.js', 'install.js',
  'assets/marked.umd.js', 'assets/purify.min.js', 'assets/icons.js',
  'assets/dm-sans.woff2', 'assets/jetbrains-mono.woff2', 'assets/newsreader.woff2'
].map(path=>new URL(path,self.registration.scope).href);
const shellFiles=new Set(shell);
// The PNG icons are left out: only the browser's installer reads them, while online.

self.addEventListener('install',event=>{
  // Revalidate rather than download again: files the page has just loaded come
  // back as 304, and a new release still never picks up a stale copy.
  event.waitUntil(caches.open(version).then(cache=>
    cache.addAll(shell.map(url=>new Request(url,{cache:'no-cache'})))
  ));
  // Where supported, the browser reads these exact addresses from the cache
  // itself, without starting this worker first. Others still use fetch below.
  if(event.addRoutes && self.URLPattern) {
    event.waitUntil(event.addRoutes(shell.map(url=>{
      const {protocol,hostname,port,pathname}=new URL(url);
      return {
        condition:{urlPattern:new URLPattern({protocol,hostname,port,pathname,search:''}),requestMethod:'get'},
        source:{cacheName:version}
      };
    })).catch(()=>{}));
  }
});
self.addEventListener('activate',event=>{
  event.waitUntil((async()=>{
    const obsolete=(await caches.keys()).filter(key=>key.startsWith(prefix) && key!==version);
    await Promise.all(obsolete.map(key=>caches.delete(key)));
    await self.clients.claim();
  })());
});
let opened;
const openCache=()=>opened??=caches.open(version).catch(error=>{opened=undefined;throw error;});
self.addEventListener('fetch',event=>{
  const request=event.request;
  if(request.method!=='GET') return;
  const url=new URL(request.url);
  // Request URLs keep any #fragment, which never names a different file.
  url.hash='';
  if(request.mode==='navigate') url.search='';
  // Cache only our own application files, never templates or external links.
  if(!shellFiles.has(url.href)) return;
  event.respondWith(openCache().then(async cache=>
    (await cache.match(url.href)) || fetch(request)
  ));
});
