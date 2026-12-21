self.addEventListener('install',event=>event.waitUntil(self.skipWaiting()));
self.addEventListener('activate',event=>event.waitUntil(self.clients.claim()));
self.addEventListener('fetch',event=>{
 const r=event.request;
 if(r.mode==='navigate'&&new URL(r.url).origin===self.location.origin){
 event.respondWith(fetch(r).catch(()=>new Response('<meta name="viewport" content="width=device-width"><h2>AF TOP-UPS</h2><p>Internet connect karke dobara try karein. Payment dobara na karein.</p><a href="./">Retry</a>',{headers:{'Content-Type':'text/html;charset=utf-8'}})));
 }
});

self.addEventListener('notificationclick',event=>{
 const order=event.notification.data?.order;
 if(!/^AF-\d{6,12}$/.test(order||''))return;
 event.notification.close();
 event.waitUntil((async()=>{
  const url=new URL('./admin.html',self.registration.scope);
  url.searchParams.set('order',order);
  const tabs=await self.clients.matchAll({type:'window',includeUncontrolled:true});
  const tab=tabs.find(t=>new URL(t.url).pathname===url.pathname);
  if(tab){await tab.focus();tab.postMessage({type:'admin-order',order});return}
  await self.clients.openWindow(url.href)
 })());
});

self.addEventListener('push',event=>{
 event.waitUntil((async()=>{
  let p;try{p=event.data?.json()}catch{return}
  if(p?.type!=='admin-order'||!/^AF-\d{6,12}$/.test(p.order||''))return;
  await self.registration.showNotification('AF TOP-UPS · New order',{body:String(p.order)+' · Pending payment verification',icon:'./android-chrome-192x192.png?v=topups1',badge:'./favicon-96x96.png?v=topups1',tag:'af-admin-'+p.order,data:{order:p.order},vibrate:[220,120,220],silent:false});
 })())
});
