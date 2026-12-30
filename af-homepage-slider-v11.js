/* AF TOP-UPS: independent homepage slider; no customer/order data is written. */
(() => {
  'use strict';
  const ART={"pubg-light":"af-media/slider-v11-pubg-light.webp","freefire-light":"af-media/slider-v11-freefire-light.webp","yalla-light":"af-media/slider-v11-yalla-light.webp","ludoking-light":"af-media/slider-v11-ludoking-light.webp","pubg-dark":"af-media/slider-v11-pubg-dark.webp","freefire-dark":"af-media/slider-v11-freefire-dark.webp","yalla-dark":"af-media/slider-v11-yalla-dark.webp","ludoking-dark":"af-media/slider-v11-ludoking-dark.webp"};
  const reduce=matchMedia('(prefers-reduced-motion: reduce)');
  const baseGames=[
    {key:'pubg',game:'PUBG Mobile',name:'PUBG MOBILE',sub:'UC TOP-UPS',en:'Choose your PUBG Mobile UC package.',ur:'Apna PUBG Mobile UC package select karein.',mode:'live'},
    {key:'freefire',game:'Free Fire',name:'FREE FIRE',sub:'DIAMOND TOP-UPS',en:'Choose your Free Fire Diamonds package.',ur:'Apna Free Fire Diamonds package select karein.',mode:'live'},
    {key:'yalla',game:'Yalla Ludo',name:'YALLA LUDO',sub:'GOLD TOP-UPS',en:'Choose your Yalla Ludo Gold package.',ur:'Apna Yalla Ludo Gold package select karein.',mode:'soon'},
    {key:'ludoking',game:'Ludo King',name:'LUDO KING',sub:'COIN TOP-UPS',en:'Choose your Ludo King Coins package.',ur:'Apna Ludo King Coins package select karein.',mode:'soon'}
  ];
  const sparkSpecs=[[9,73,2,30],[16,92,3,-25],[24,56,2,32],[31,82,4,23],[39,96,2,-35],[45,60,3,41],[52,87,2,-26],[61,70,4,28],[69,94,3,-38],[77,48,2,20],[82,82,3,28],[93,93,2,-24],[91,65,2,15],[58,43,2,-19],[34,38,2,34],[73,28,2,-16]];
  let hero,root,controls,dots,pauseButton,layer,slides=[],options={},active=0,seconds=6,playing=!reduce.matches,timer,transition,touch,lastKey='',lastTheme='',lastLanguage='',preloaded=[],focusTimer=0;
  const clampDuration=value=>Number.isInteger(Number(value))&&Number(value)>=3&&Number(value)<=30?Number(value):6;
  const isUr=()=>document.documentElement.lang.toLowerCase().startsWith('ur');
  const isDark=()=>!document.body.classList.contains('light');
  const make=(tag,cls,content)=>{const e=document.createElement(tag);if(cls)e.className=cls;if(content!==undefined)e.textContent=content;return e};
  const text=(en,ur)=>isUr()?ur:en;
  const welcome=()=>({key:'welcome',name:text('WELCOME TO','KHUSH AAMDEED'),sub:'AF TOP-UPS',welcome:true,src:hero.querySelector('.heroPoster').src,en:'Choose Free Fire Diamonds, PUBG Mobile UC or another game service.',ur:'Free Fire Diamonds, PUBG Mobile UC aur doosri services ke liye apni game chunein.'});
  function models(){
    const list=Array.isArray(options.games)?options.games:null;
    const games=baseGames.flatMap(g=>{
      const row=list?.find(r=>r.game===g.game);
      if(list&&(!row||row.mode==='off'))return [];
      const mode=row?.mode||g.mode;
      return [{...g,mode:options.maintenance&&mode==='live'?'maintenance':mode}];
    });
    return [welcome(),...games,...(options.extraSlides||[]).map((src,i)=>({key:'extra'+i,welcome:true,name:text('WELCOME TO','KHUSH AAMDEED'),sub:'AF TOP-UPS',src,en:'Choose Free Fire Diamonds, PUBG Mobile UC or another game service.',ur:'Free Fire Diamonds, PUBG Mobile UC aur doosri services ke liye apni game chunein.'}))];
  }
  function artwork(g){return g.src||ART[g.key+'-'+(isDark()?'dark':'light')]}
  function makeFx(){
    const fx=make('div','afV11Fx');fx.setAttribute('aria-hidden','true');fx.append(make('div','afV11Glow'),make('div','afV11Beam'));
    sparkSpecs.forEach(([x,y,size,drift],i)=>{
      const p=make('i','afV11Spark');
      for(const [k,v] of Object.entries({'--x':x+'%','--y':y+'%','--size':size+'px','--drift':drift+'px','--duration':(2.5+(i%5)*.41)+'s','--delay':-(i*.39%3.1)+'s'}))p.style.setProperty(k,v);
      fx.append(p);
    });
    return fx;
  }
  function payment(){
    const enabled=Array.isArray(options.paymentNames)?options.paymentNames:null;
    const wallets=[['JazzCash','jazz','jazzcash-official.png'],['Easypaisa','easy','easypaisa-official.png']].filter(([name])=>!enabled||enabled.some(v=>String(v).toLowerCase().includes(name.toLowerCase())));
    if(!wallets.length)return null;
    const box=make('div','afV11Payment');box.append(make('span','',text('Pay with','Payment karein')));
    const logos=make('div','afV11Logos');
    for(const [name,cls,file] of wallets){
      const row=make('div'),im=make('img',cls);im.alt=name;im.addEventListener('error',()=>row.classList.add('missing'),{once:true});im.src='af-media/'+file;row.append(im,make('span','fallback',name));logos.append(row);
    }
    box.append(logos);return box;
  }
  function charge(){
    const box=make('div','afV11Charge');
    const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('fill','none');svg.setAttribute('stroke','currentColor');svg.setAttribute('stroke-width','1.8');svg.setAttribute('aria-hidden','true');
    for(const d of ['M12 3l8 4v5c0 4-3 8-8 10-5-2-8-6-8-10V7z','m8 12 3 3 5-6']){const p=document.createElementNS(svg.namespaceURI,'path');p.setAttribute('d',d);svg.append(p)}
    const labels=make('div');labels.append(make('b','',text('NO HIDDEN CHARGES','KOI HIDDEN CHARGES NAHI')),make('small','',text('Pay only the price shown. No extra charges.','Jo price show ho, sirf wahi pay karein.')));
    box.append(svg,labels);return box;
  }
  function buildSlide(g){
    const node=make('div','afV11Layer motion-in');node.dataset.game=g.key;node.setAttribute('aria-roledescription','slide');
    node.setAttribute('aria-label',(active+1)+' / '+slides.length+' · '+g.name);
    const im=make('img','afV11Artwork');im.alt=g.welcome?'AF TOP-UPS featured gaming banner':g.name+' artwork';im.src=artwork(g);im.draggable=false;
    const copy=make('div','afV11Copy'),heading=make('h1','afV11Title');
    const soon=g.mode==='soon',paused=g.mode==='maintenance';
    heading.append(document.createTextNode(g.name),make('span','',soon?'COMING SOON':paused?text('ORDERS PAUSED','ORDERS BAND'):g.sub));
    const desc=g.welcome?text(g.en,g.ur):soon?text(g.game+' top-ups are coming soon.',g.game+' top-ups jald aa rahe hain.'):paused?text('Orders are temporarily paused.','Orders filhal band hain.'):text(g.en,g.ur);
    copy.append(make('div','afV11Eyebrow',g.welcome?text('MULTI-GAME TOP-UPS IN PAKISTAN','PAKISTAN MEIN MULTI-GAME TOP-UPS'):'AF TOP-UPS · PAKISTAN'),heading,make('p','afV11Desc',desc));
    if(!g.welcome&&!soon&&!paused){const pay=payment();copy.append(charge());if(pay)copy.append(pay)}
    if((options.heroShopEnabled!==false&&!soon&&!paused)||(g.welcome&&options.heroWhatsAppEnabled===true)){
      const actions=make('div','afV11Actions');
      if(options.heroShopEnabled!==false&&!soon&&!paused){
        const a=make('a','afV11Shop',text('SHOP NOW ↓','ABHI KHAREEDEIN ↓'));a.href='#games';actions.append(a);
        if(!g.welcome)a.addEventListener('click',e=>{if(typeof options.chooseGame==='function'&&options.chooseGame(g.game)){e.preventDefault()}});
      }
      if(g.welcome&&options.heroWhatsAppEnabled===true){
        const a=make('a','afV11Shop secondary',options.whatsappTitle||text('WHATSAPP SUPPORT','WHATSAPP PAR RABTA'));a.href='https://wa.me/'+options.whatsappNumber;a.target='_blank';a.rel='noopener';actions.append(a);
      }
      copy.append(actions);
    }
    node.append(im,makeFx(),copy);return node;
  }
  function freeze(old){for(const el of old.querySelectorAll('.afV11Artwork,.afV11Fx *, .afV11Copy > *')){
    const val=getComputedStyle(el);const t=val.transform,o=val.opacity,c=val.clipPath;el.style.animation='none';el.style.transform=t;el.style.opacity=o;el.style.clipPath=c;
  }}
  function settle(){if(!transition)return;const t=transition;transition=null;t.animations.forEach(a=>a.cancel());t.old.remove()}
  function syncControls(){
    if(!dots)return;
    if(dots.childElementCount!==slides.length){
      dots.replaceChildren(...slides.map((g,i)=>{const b=make('button');b.type='button';b.setAttribute('aria-label',g.name+' slide');b.onclick=()=>go(i);return b}));
    }
    [...dots.children].forEach((b,i)=>{b.setAttribute('aria-current',String(i===active));b.setAttribute('aria-label',slides[i].name+' slide')});
    pauseButton.textContent=playing?'❚❚':'▶';pauseButton.setAttribute('aria-label',playing?'Pause automatic slides':'Play automatic slides');root.classList.toggle('motion-paused',!playing);
    controls.hidden=slides.length<2;
  }
  function restart(){clearTimeout(timer);if(playing&&slides.length>1&&!document.hidden)timer=setTimeout(()=>go(active+1),seconds*1000)}
  function go(index){
    if(!root||!slides.length)return;settle();
    const next=(index+slides.length)%slides.length;
    if(next===active){restart();return}
    const dir=index===active-1?-1:index===active+1?1:(next-active+slides.length)%slides.length<=slides.length/2?1:-1;
    const old=layer;active=next;layer=buildSlide(slides[active]);root.insertBefore(layer,controls);
    if(!reduce.matches&&typeof layer.animate==='function'){
      freeze(old);old.classList.add('outgoing');old.inert=true;old.setAttribute('aria-hidden','true');
      const timing={duration:820,easing:'cubic-bezier(.19,.74,.22,1)',fill:'both'};
      const exit=old.animate([{transform:'translateX(0%)',opacity:1},{transform:'translateX('+(-dir*100)+'%)',opacity:.78}],timing);
      const enter=layer.animate([{transform:'translateX('+(dir*100)+'%)'},{transform:'translateX(0%)'}],timing);
      const t={old,animations:[exit,enter]};transition=t;enter.finished.then(()=>{if(transition===t)settle()}).catch(()=>{});
    }else old.remove();
    syncControls();restart();
  }
  function redraw(){
    settle();const old=layer;const current=slides[active];layer=buildSlide(current);root.insertBefore(layer,controls);if(old)old.remove();syncControls();restart();
  }
  function preload(){
    const mode=isDark()?'dark':'light';preloaded=baseGames.map(g=>{const im=new Image();im.src=ART[g.key+'-'+mode];return im});
  }
  function refresh(){
    if(!root)return;
    const currentKey=slides[active]?.key||'welcome',theme=isDark()?'dark':'light',language=isUr()?'ur':'en';
    const fresh=models(),signature=JSON.stringify(fresh.map(g=>[g.key,g.mode,g.src||'']))+'|'+String(options.heroShopEnabled)+'|'+String(options.heroWhatsAppEnabled)+'|'+String(options.whatsappNumber)+'|'+String(options.whatsappTitle)+'|'+JSON.stringify(options.paymentNames);
    const changed=signature!==lastKey||theme!==lastTheme||language!==lastLanguage;
    slides=fresh;active=Math.max(0,slides.findIndex(g=>g.key===currentKey));
    if(theme!==lastTheme)preload();
    lastKey=signature;lastTheme=theme;lastLanguage=language;
    if(changed||!layer)redraw();else syncControls();
  }
  function setDuration(value){
    const next=clampDuration(value);
    if(next!==seconds){seconds=next;if(root){root.style.setProperty('--af-v11-duration',seconds+'s');restart()}}
    return seconds;
  }
  function create(){
    hero=document.querySelector('.hero');if(!hero||!hero.querySelector('.heroPoster'))return false;
    const ui=make('div','afHomeV11');ui.setAttribute('role','region');ui.setAttribute('aria-label','AF TOP-UPS homepage slider');ui.setAttribute('aria-roledescription','carousel');ui.tabIndex=0;
    controls=make('div','afV11Controls');
    const prev=make('button','afV11Arrow','‹'),next=make('button','afV11Arrow','›');
    pauseButton=make('button','afV11Pause','❚❚');dots=make('div','afV11Dots');
    for(const [button,label,action] of [[prev,'Previous slide',()=>go(active-1)],[next,'Next slide',()=>go(active+1)],[pauseButton,'Pause automatic slides',()=>{playing=!playing;syncControls();restart()}]]){button.type='button';button.setAttribute('aria-label',label);button.onclick=action}
    controls.append(prev,dots,pauseButton,next);ui.append(controls);root=ui;root.style.setProperty('--af-v11-duration',seconds+'s');
    ui.addEventListener('touchstart',e=>{touch=[e.changedTouches[0].clientX,e.changedTouches[0].clientY]},{passive:true});
    ui.addEventListener('touchend',e=>{if(!touch)return;const dx=e.changedTouches[0].clientX-touch[0],dy=e.changedTouches[0].clientY-touch[1];touch=null;if(Math.abs(dx)>40&&Math.abs(dx)>Math.abs(dy))go(active+(dx<0?1:-1))},{passive:true});
    ui.addEventListener('touchcancel',()=>{touch=null},{passive:true});
    ui.addEventListener('keydown',e=>{if(e.key==='ArrowLeft'||e.key==='ArrowRight'){e.preventDefault();go(active+(e.key==='ArrowRight'?1:-1))}});
    // Attach the enhanced slider only after its first layer has been built successfully.
    try{refresh();hero.append(ui);hero.classList.add('afV11Active')}catch(e){clearTimeout(timer);ui.remove();root=null;layer=null;throw e}
    document.addEventListener('visibilitychange',()=>{if(document.hidden){clearTimeout(timer)}else{restart();refreshDuration()}});
    if(typeof reduce.addEventListener==='function')reduce.addEventListener('change',()=>{playing=!reduce.matches;settle();redraw()});
    return true;
  }
  async function refreshDuration(){
    if(typeof options.readDuration!=='function'||Date.now()-focusTimer<60000)return;
    focusTimer=Date.now();try{const value=await options.readDuration();if(value!=null)setDuration(value)}catch(_){}
  }
  function install(settings){
    options={...settings};if(settings.duration!=null){setDuration(settings.duration);focusTimer=Date.now()}
    if(!root)return create();refresh();return true;
  }
  window.AFHeroV11={install,refresh,setDuration};
  if(typeof window.afHeroV11Ready==='function')window.afHeroV11Ready();
})();
