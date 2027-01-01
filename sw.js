self.addEventListener('install',event=>event.waitUntil(self.skipWaiting()));
self.addEventListener('activate',event=>event.waitUntil(self.clients.claim()));
self.addEventListener('fetch',event=>{
 const r=event.request;
 if(r.mode==='navigate'&&new URL(r.url).origin===self.location.origin){
 event.respondWith(fetch(r).catch(()=>new Response('<meta name="viewport" content="width=device-width"><h2>AF TOP-UPS</h2><p>Internet connect karke dobara try karein. Payment dobara na karein.</p><a href="./">Retry</a>',{headers:{'Content-Type':'text/html;charset=utf-8'}})));
 }
});

function adminTarget(p){
 const kind=p?.kind||(p?.order?'order':''),id=p?.id||p?.order;
 if(!['order','chat','refund','reseller','supplier'].includes(kind)||typeof id!=='string')return;
 if(kind==='order'?!/^AF-\d{6,12}$/.test(id):!/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(id))return;
 return {kind,id};
}
self.addEventListener('notificationclick',event=>{
 const dest=adminTarget(event.notification.data);
 event.notification.close();if(!dest)return;
 event.waitUntil((async()=>{
  const url=new URL('./admin.html',self.registration.scope);
  url.searchParams.set(dest.kind,dest.id);
  const tabs=await self.clients.matchAll({type:'window',includeUncontrolled:true});
  const tab=tabs.find(t=>['/admin','/admin.html'].includes(new URL(t.url).pathname));
  if(tab){
   await tab.focus();
   const channel=new MessageChannel();
   const handled=new Promise(resolve=>{channel.port1.onmessage=()=>resolve(true);setTimeout(()=>resolve(false),1400)});
   tab.postMessage({type:'af-admin-open',...dest},[channel.port2]);
   if(await handled)return;
  }
  await self.clients.openWindow(url.href);
 })());
});
self.addEventListener('push',event=>{
 event.waitUntil((async()=>{
  let p;try{p=event.data?.json()}catch{return}
  const dest=adminTarget(p);if(!dest||p.type!=='admin-'+dest.kind)return;
  const tabs=await self.clients.matchAll({type:'window',includeUncontrolled:true});
  const active=tabs.some(t=>t.visibilityState==='visible'&&['/admin','/admin.html'].includes(new URL(t.url).pathname));
  await self.registration.showNotification(String(p.title||'AF TOP-UPS · New order'),{
   body:String(p.body||dest.id),icon:'./android-chrome-192x192.png?v=topups1',badge:'./favicon-96x96.png?v=topups1',
   tag:'af-admin-'+dest.kind+'-'+(p.event||dest.id),data:dest,...(active?{silent:true}:{vibrate:[220,120,220],silent:false})
  });
 })());
});
