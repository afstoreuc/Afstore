import fs from 'node:fs';
const base='https://www.aftopups.com', api='https://exeafeygfhvgqoapqipl.supabase.co';
const key='sb_publishable_T12SO9BUUivsJDrdrZ3w3Q_jrerOzP6';
async function read(path){const r=await fetch(api+'/rest/v1/'+path,{headers:{apikey:key}});if(!r.ok)throw Error('Catalog fetch '+r.status);return r.json()}
const [games,packs]=await Promise.all([read('af_games?select=game,title,mode,poster&mode=neq.off'),read('af_game_packs?select=id,game,label,price,picture,manual_unavailable&active=eq.true&order=price')]);
if(!games.length||!packs.length)throw Error('Empty catalog; refusing to publish');
const esc=s=>String(s??'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/"/g,'&quot;');
const slug=s=>String(s).toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'');
const image=p=>!p.picture?'':p.picture.startsWith('af-media/')?base+'/'+p.picture:api+'/storage/v1/object/public/af-community-media/'+p.picture.split('/').map(encodeURIComponent).join('/');
const template=fs.readFileSync('free-fire-35-diamonds/index.html','utf8');
const sitemap=fs.readFileSync('sitemap.xml','utf8');
const old=[...sitemap.matchAll(/<loc>https:\/\/www\.aftopups\.com\/([^<]+)\/<\/loc>/g)].map(m=>m[1]);
const urls=new Set(), used=new Set();
if(!games.some(g=>slug(g.game)==='yalla-ludo'))games.push({game:'Yalla Ludo',mode:'off'});
function serviceHeading(html,src){
 if(!src)return html;
 const clean=html.replace(/<div class="service-heading"><img [^>]*>(<h1>.*?<\/h1>)<\/div>/,'$1');
 return clean.replace('/seo-store.css?v=storetheme3','/seo-store.css?v=service4').replace(/<h1>.*?<\/h1>/,h=>'<div class="service-heading"><img src="'+src+'" alt="" width="96" height="96" fetchpriority="high" onerror="this.hidden=true">'+h+'</div>');
}
function write(path,s){fs.mkdirSync(path,{recursive:true});fs.writeFileSync(path+'/index.html',s)}
function enrich(s,game,name,amount,available,base){
 if(!['pubg-mobile','free-fire','yalla-ludo'].includes(game))return s;
 const ff=game==='free-fire',label=game==='yalla-ludo'?'Yalla Ludo':ff?'Free Fire':'PUBG Mobile',url=base+'/'+game+'/';
 const json=x=>JSON.stringify(x).replace(/</g,'\\u003c');
 const text=x=>x.replaceAll('&','&amp;').replaceAll('"','&quot;').replaceAll('<','&lt;');
 const price=Number(amount).toLocaleString('en-PK',{maximumFractionDigits:2});
 const desc=name+' in Pakistan'+(available?' costs PKR '+price+' before discounts.':' is currently unavailable.')+' Compare packs and check JazzCash or Easypaisa payment options.';
 const check=game==='yalla-ludo'?'This pack contains '+(/diamonds?/i.test(name)?'Diamonds':'Gold')+' only. Confirm your Yalla Ludo Player ID and the pack quantity before paying.':ff?'Check your Free Fire UID, region and redemption instructions for this pack.':'Confirm your numeric PUBG Mobile Player ID and in-game name before payment.';
 return s.replace(/<meta name="description" content="[^"]*">/,()=>'<meta name="description" content="'+text(desc)+'">')
 .replace(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g,(tag,data)=>{
 const item=JSON.parse(data);if(item['@type']==='BreadcrumbList')return '';if(item['@type']!=='Product')return tag;
 item.description=desc;item.offers.seller={'@type':'Organization',name:'AF TOP-UPS',url:base+'/'};
 const trail={'@context':'https://schema.org','@type':'BreadcrumbList',itemListElement:[{'@type':'ListItem',position:1,name:'AF TOP-UPS',item:base+'/'},{'@type':'ListItem',position:2,name:label,item:url},{'@type':'ListItem',position:3,name}]};
 return [item,trail].map(x=>'<script type="application/ld+json">'+json(x)+'</script>').join('');
 }).replace(/<article><a [^>]*>.*?<\/a>/,()=>'<article><a href="/">AF TOP-UPS</a> › <a href="/'+game+'/">'+label+' packages</a>')
 .replace(/<p>(?:Listed base price\.|Confirm current price)[\s\S]*?<\/article>/,()=>'<p>'+check+' Review the final PKR total at checkout.</p><h2>Payment and order tracking</h2><p>See <a href="/'+game+'/#payment">how to pay for '+label+' with JazzCash or Easypaisa</a>. Keep the order number to track your purchase.</p><a href="/'+game+'/">Compare all '+label+' packs</a></article>');
}
for(const g of games){const game=slug(g.game);if(!game)continue;const list=packs.filter(p=>p.game===g.game&&g.mode==='live');const cards=[],entries=[];
const serviceImage=esc(image({picture:g.poster}));
if(game==='yalla-ludo')list.sort((a,b)=>Number(/gold/i.test(a.label))-Number(/gold/i.test(b.label))||Number(a.price)-Number(b.price));
for(const p of list){let path=game+'-'+slug(p.label);if(used.has(path))path+='-'+p.id;used.add(path);const displayLabel=game==='yalla-ludo'?p.label.replace(/^\d+/,qty=>Number(qty).toLocaleString('en-PK')):p.label;
const name=game==='pubg-mobile'&&/^PUBG Prime/.test(displayLabel)?displayLabel:g.game+' '+displayLabel,im=image(p),price=Number(p.price);if(!Number.isFinite(price)||price<0)throw Error('Invalid price');const buy='/?buy_pack='+encodeURIComponent(p.id);const schema={'@context':'https://schema.org','@type':'Product',name,sku:p.id,image:im||undefined,offers:{'@type':'Offer',url:base+'/'+path+'/',priceCurrency:'PKR',price,availability:'https://schema.org/'+(p.manual_unavailable?'OutOfStock':'InStock')}};let s=template.replace(/<title>.*?<\/title>/,()=>'<title>'+esc(name)+' Price in Pakistan | AF TOP-UPS</title>').replace(/<meta name="description" content="[^"]*">/,()=>'<meta name="description" content="'+esc('Buy '+name+' with Easypaisa or JazzCash in Pakistan.')+'">').replace(/<link rel="canonical" href="[^"]*">/,()=>'<link rel="canonical" href="'+base+'/'+path+'/">').replace(/<meta property="og:image" content="[^"]*">/,()=>'<meta property="og:image" content="'+esc(im)+'">').replace(/<script type="application\/ld\+json">[\s\S]*?<\/script>/,()=>'<script type="application/ld+json">'+JSON.stringify(schema).replace(/</g,'\\u003c')+'</script>').replace(/<article>[\s\S]*?<\/article>/,()=>'<article><a href="/'+game+'/">‹ All packages</a><h1>'+esc(name)+'</h1>'+(im?'<img class="detail-art" src="'+esc(im)+'" alt="'+esc(name)+'">':'')+'<h2 class="price">Rs. '+price.toLocaleString('en-PK')+'</h2>'+(p.manual_unavailable?'<p>Currently unavailable</p>':'<a class="cta" href="'+buy+'">BUY NOW</a>')+'<p>Confirm current price and availability in checkout.</p><h2>Pay with Easypaisa or JazzCash</h2><p>Choose an available payment option in checkout. UPaisa and Zindigi (Zindagi) are not currently listed as direct options; contact support before transferring.</p></article>');s=enrich(s,game,name,price,!p.manual_unavailable,base);
entries.push({'@type':'ListItem',position:entries.length+1,url:base+'/'+path+'/',name});
write(path,serviceHeading(s,serviceImage));urls.add(path);cards.push('<section class="pack">'+(im?'<img src="'+esc(im)+'" alt="'+esc(name)+'" loading="lazy">':'')+'<div><h3>'+esc(displayLabel)+'</h3><p>PKR '+price.toLocaleString('en-PK')+'</p>'+(p.manual_unavailable?'<p>Unavailable</p>':'<a class="cta" href="'+buy+'">BUY NOW</a>')+'<a href="/'+path+'/">Package details</a></div></section>')}
const file=game+'/index.html';if(fs.existsSync(file)){let s=fs.readFileSync(file,'utf8');if(game==='yalla-ludo'&&!cards.length)cards.push('<section class="pack"><p>No packs currently available.</p></section>');s=s.replace(/<div class="catalog">[\s\S]*?<\/section><\/div>/,()=>'<div class="catalog">'+cards.join('')+'</div>');if(!s.includes('class="catalog"')&&cards.length)s=s.replace('</article>','<div class="catalog">'+cards.join('')+'</div></article>');if(['pubg-mobile','free-fire','yalla-ludo'].includes(game)){
 s=s.replace(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g,(tag,data)=>{
  const schema=JSON.parse(data);
  if(schema['@type']!=='ItemList')return tag;
  schema.itemListElement=entries;
  return '<script type="application/ld+json">'+JSON.stringify(schema).replace(/</g,'\\u003c')+'</script>';
 });
}
write(game,serviceHeading(s,serviceImage));urls.add(game)}
}

// Build comparisons from the exact offers used in checkout links, including changed availability.
const categories = [
 ['pubg-mobile','PUBG Mobile UC',/\bUC\b/i],
 ['free-fire','Free Fire Diamonds',/diamonds?/i],
 ['yalla-ludo','Yalla Ludo Diamonds',/diamonds?/i],
 ['yalla-ludo','Yalla Ludo Gold',/gold/i]
];
const formatPKR=n=>'Rs. '+Number(n).toLocaleString('en-PK',{maximumFractionDigits:2});
function replaceBlock(html,id,marker,body){
 const start='<!--'+id+'-->', end='<!--/'+id+'-->';
 const a=html.indexOf(start), b=html.indexOf(end);
 const block=start+body+end;
 if(a>=0&&b>a)return html.slice(0,a)+block+html.slice(b+end.length);
 return html.replace(marker,()=>block+marker);
}
const hub=[];
for(const [game,title,match] of categories){
 const items=[];
 for(const path of used){
  if(!path.startsWith(game+'-'))continue;
  const html=fs.readFileSync(path+'/index.html','utf8');
  const data=JSON.parse(html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1]);
  if(data['@type']!=='Product'||!match.test(data.name)||!data.offers.availability.endsWith('/InStock'))continue;
  const label=data.name.replace(/^(PUBG Mobile|Free Fire|Yalla Ludo) /,'');
  items.push({path,label,html,price:Number(data.offers.price)});
 }
 items.sort((a,b)=>a.price-b.price);
 if(!items.length)continue;
 const link=o=>'<a href="/'+o.path+'/">'+esc(o.label)+'</a> — '+formatPKR(o.price);
 hub.push('<li><a href="/'+game+'/"><strong>'+title+'</strong></a><br>'+link(items[0])+'</li>');
 items.forEach((item,i)=>{
  const others=items.filter(x=>x!==item).sort((a,b)=>Math.abs(a.price-item.price)-Math.abs(b.price-item.price)).slice(0,2).sort((a,b)=>a.price-b.price);
  const next=items[i+1];
  const difference=next&&next.price>item.price?'<p>For '+formatPKR(next.price-item.price)+' more, you can choose '+esc(next.label)+' instead of '+esc(item.label)+'.</p>':'';
  const section=others.length?'<section><h2>Compare '+title+' prices</h2>'+difference+'<ul>'+others.map(o=>'<li>'+link(o)+'</li>').join('')+'</ul></section>':'';
  write(item.path,replaceBlock(item.html,'related-packs','</article>',section));
 });
}
if(fs.existsSync('game-topups/index.html')){
 const html=fs.readFileSync('game-topups/index.html','utf8');
 const compare=hub.length?'<h2>Starting prices in Pakistan</h2><p>Compare the lowest priced available packs before discounts. Select a pack to see its details.</p><ul>'+hub.join('')+'</ul>':'';
 write('game-topups',replaceBlock(html,'compare-games','<h2>How to get started</h2>',compare));
}

const fixed=['pubg-mobile','free-fire','yalla-ludo','ludo-king','game-topups','reseller-program'];for(const p of fixed)if(fs.existsSync(p+'/index.html'))urls.add(p);
for(const p of old)if(!urls.has(p)&&!fixed.includes(p)&&/^[a-z0-9-]+$/.test(p)&&fs.existsSync(p+'/index.html')){const s=fs.readFileSync(p+'/index.html','utf8');if(s.includes('"@type":"Product"'))write(p,'<!doctype html><meta name="robots" content="noindex"><title>Package unavailable</title><p>This package is no longer available.</p><a href="/">Browse current packages</a>')}
const retained=sitemap.replace(/<url>\s*<loc>https:\/\/www\.aftopups\.com\/[^<]+\/<\/loc>[\s\S]*?<\/url>/g,'');fs.writeFileSync('sitemap.xml',retained.replace('</urlset>',[...urls].sort().map(p=>'  <url><loc>'+base+'/'+p+'/</loc></url>').join('\n')+'\n</urlset>'));
console.log('Generated '+used.size+' product pages');
