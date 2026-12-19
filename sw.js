self.addEventListener('install',event=>event.waitUntil(self.skipWaiting()));
self.addEventListener('activate',event=>event.waitUntil(self.clients.claim()));
self.addEventListener('fetch',event=>{
 const r=event.request;
 if(r.mode==='navigate'&&new URL(r.url).origin===self.location.origin){
 event.respondWith(fetch(r).catch(()=>new Response('<meta name="viewport" content="width=device-width"><h2>AF STORE</h2><p>Internet connect karke dobara try karein. Payment dobara na karein.</p><a href="./">Retry</a>',{headers:{'Content-Type':'text/html;charset=utf-8'}})));
 }
});
