// AF TOP-UPS: explicit approved PUBG fulfillment. No trigger schedules paid requests.
const GP="https://api.gamerspay.app/api/v1";
const origins=new Set(["https://www.aftopups.com","https://aftopups.com","https://afstoreuc.github.io"]);
const env=(k:string)=>Deno.env.get(k)||"";
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const allowedGame=(g:unknown)=>g==="pubg"||g==="pubg_mobile";
const number=(v:unknown)=>typeof v==="number"&&Number.isFinite(v)?v:typeof v==="string"&&/^\d+(\.\d+)?$/.test(v)?Number(v):null;
class SafeError extends Error{}
const fail=(m:string):never=>{throw new SafeError(m)};
const normal=(s:unknown)=>String(s||"").toLowerCase().replace(/[_-]+/g," ").replace(/[^a-z0-9 ]/g," ").replace(/\s+/g," ").trim();
function safeSupplierId(s:unknown):string|null{return typeof s==="string"&&/^[A-Za-z0-9_-]{5,100}$/.test(s)?s:null}
function ucAmount(s:unknown):number|null {
 const m=String(s||"").replace(/,/g,"").trim().match(/^(?:PUBG(?: Mobile)?\s*[-:–]?\s*)?(\d+)\s*UC(?:\s*Pack)?$/i);
 return m?Number(m[1]):null;
}
function supplierUC(s:any):number|null{
 const m=String(s.sku||"").match(/^(\d+)_uc$/i);const shown=ucAmount(s.display);
 if(m&&shown!==null&&Number(m[1])!==shown)return null;return m?Number(m[1]):shown;
}
function serviceMatch(name:string,p:any):boolean{
 const query=normal(name).replace(/\b(pubg|mobile|pack)\b/g," ").replace(/\s+/g," ").trim();
 const text=normal(p.sku+" "+p.display);const plus=/\bprime\s*plus\b|\bprimeplus\b/;
 if(plus.test(query))return plus.test(text);
 if(/\bprime\b/.test(query))return /\bprime\b/.test(text)&&!plus.test(text);
 const tokens=query.split(" ").filter(t=>t.length>1&&t!=="the"&&t!=="and");return tokens.length>0&&tokens.every(t=>text.includes(t));
}
const terminal=(s:string)=>["completed","failed","manual_release"].includes(s);
Deno.serve(async(req:Request)=>{
 const origin=req.headers.get("origin")||"";
 const headers:Record<string,string>={"Content-Type":"application/json","Cache-Control":"no-store","Vary":"Origin","Access-Control-Allow-Methods":"POST, OPTIONS","Access-Control-Allow-Headers":"authorization, apikey, content-type, x-client-info"};
 if(origins.has(origin))headers["Access-Control-Allow-Origin"]=origin;
 const reply=(x:unknown,status=200)=>new Response(JSON.stringify(x),{headers,status});
 if(req.method==="OPTIONS")return new Response(null,{status:origins.has(origin)?204:403,headers});
 if(req.method!=="POST")return reply({ok:false,message:"Method not allowed."},405);
 if(origin&&!origins.has(origin))return reply({ok:false,message:"Origin not allowed."},403);
 const token=req.headers.get("authorization")||"";
 if(!/^Bearer [^\s]+$/.test(token))return reply({ok:false,message:"Admin login required."},401);
 const u=env("SUPABASE_URL").replace(/\/$/,""),anon=env("SUPABASE_ANON_KEY"),service=env("SUPABASE_SERVICE_ROLE_KEY"),key=env("GAMERSPAY_API_KEY").trim();
 if(!u||!anon||!service)return reply({ok:false,message:"Backend authentication not configured."},503);
 const ah={apikey:anon,authorization:token,"Content-Type":"application/json"};
 const sh={apikey:service,authorization:"Bearer "+service,"Content-Type":"application/json"};
 async function db(path:string,body?:unknown){
  const r=await fetch(u+"/rest/v1/"+path,{method:body===undefined?"GET":"POST",headers:sh,body:body===undefined?undefined:JSON.stringify(body),signal:AbortSignal.timeout(10000)});
  if(!r.ok){const j=await r.json().catch(()=>null);if(typeof j?.message==="string"&&/Order must|Order changed|Refund request|attempt already exists|Review state|Order not found|state changed/.test(j.message))fail(j.message);throw new Error("Database operation failed")}
  return r.json();
 }
 const gp=async(path:string,body?:unknown)=>{
  if(!/^[a-fA-F0-9]{64}$/.test(key))fail("Gamers Pay API key is not configured.");
  const r=await fetch(GP+path,{method:body===undefined?"GET":"POST",headers:{"X-API-Key":key,"Accept":"application/json","Content-Type":"application/json"},body:body===undefined?undefined:JSON.stringify(body),redirect:"error",signal:AbortSignal.timeout(body===undefined?12000:20000)});
  return {ok:r.ok,status:r.status,data:await r.json().catch(()=>null)};
 };
 async function loadOrder(id:string){const o=(await db("orders?select=id,order_number,status,items,player_id,approved_at,delivered_at,refund_status,order_origin,user_id,customer_email&id=eq."+encodeURIComponent(id)))?.[0];if(!o)fail("Order not found.");return o}
 async function loadJob(id:string){return (await db("af_gamerspay_jobs?select=*&order_id=eq."+encodeURIComponent(id)))?.[0]||null}
 async function eligible(o:any){
  if(o.status!=="approved"||!o.approved_at||o.delivered_at||o.refund_status&&o.refund_status!=="rejected")fail("Only approved, undelivered orders without an active refund are eligible.");
  if(!Array.isArray(o.items)||o.items.length!==1)fail("Multi-item orders require manual delivery.");
  const item=o.items[0],name=String(item.name||item.label||"").trim(),qty=Number(item.qty);
  if(!name||!Number.isInteger(qty)||qty<1||qty>10||!/^\d{4,20}$/.test(String(o.player_id||"")))fail("Unsupported order quantity or PUBG Player ID.");
  const game=normal(item.game);
  if(game&&game!=="pubg"&&game!=="pubg mobile")fail("Gamers Pay is enabled only for PUBG Mobile.");
  if(!game){
   const params=new URLSearchParams({select:"label,game",game:"eq.PUBG Mobile",label:"eq."+name,limit:"1"});
   const mapped=await db("af_game_packs?"+params);
   if(!Array.isArray(mapped)||!mapped.length)fail("This order could not be verified as a PUBG Mobile product. Use manual delivery.");
  }
  return {item,name,qty,player_id:String(o.player_id)};
 }
 async function options(o:any){
  const e=await eligible(o),r=await gp("/products");
  if(!r.ok||!Array.isArray(r.data?.games))fail("Gamers Pay catalog unavailable (HTTP "+r.status+"). No order was sent.");
  const basic=ucAmount(e.name),gift=Number(e.item.gift_uc||0);
  if(gift!==0&&(!((basic===300&&gift===25)||(basic===600&&gift===60))||Number(e.item.delivery_uc)!==basic+gift))fail("The saved gift UC amount could not be verified. Use manual delivery.");
  const target=basic===null?null:basic+gift,found=[];
  for(const g of r.data.games){
   if(!allowedGame(g.game)||!Array.isArray(g.items))continue;
   for(const p of g.items){
    const price=number(p.price);
    if(typeof p.sku!=="string"||!p.sku||p.sku.length>128||p.in_stock!==true||price===null||price<=0)continue;
    let q=0;
    if(target!==null&&g.game==="pubg"){
     const units=supplierUC(p);if(!units||!Number.isInteger(units))continue;
     q=target*e.qty/units;if(!Number.isInteger(q)||q<1||q>10)continue;
    }else if(target===null&&g.game==="pubg_mobile"&&e.qty===1&&serviceMatch(e.name,p))q=1;
    else continue;
    found.push({game:g.game,sku:p.sku,display:String(p.display||p.sku).slice(0,160),quantity:q,price,total:Number((price*q).toFixed(6))});
   }
  }
  found.sort((a,b)=>a.total-b.total||a.quantity-b.quantity||a.sku.localeCompare(b.sku));return {e,found};
 }
 async function save(id:string,supplier:string|null,state:string,amount:number|null,message:string){
  return await db("rpc/af_gamerspay_result",{p_order_id:id,p_supplier_id:supplier,p_state:state,p_amount:amount,p_message:message});
 }
 async function email(o:any){
  if(o.order_origin==="guest"||!o.customer_email||!o.user_id)return;
  try{await fetch(u+"/functions/v1/send-delivery-email",{method:"POST",headers:ah,body:JSON.stringify({order_number:o.order_number}),signal:AbortSignal.timeout(7000)})}catch(_){}
 }
 async function verifyResult(o:any,j:any){
  if(terminal(j.state))return j;
  if(!j.supplier_order_id){
   if(j.state==="sending"&&Date.now()-Date.parse(j.created_at)<45000)return j;
   try{
    const r=await gp("/orders?"+new URLSearchParams({player_id:j.player_id,limit:"100"}));
    const exact=Array.isArray(r.data?.orders)?r.data.orders.filter((x:any)=>x.client_reference_id===j.reference_id):[];
    const sid=exact.length===1?safeSupplierId(exact[0].order_id):null;
    if(!sid)return await save(o.id,null,"review",null,"Supplier order ID not confirmed. Check Gamers Pay history before manual release; never retry automatically.");
    j=await save(o.id,sid,"processing",null,"Supplier order linked by exact client reference.");
   }catch(_){return await save(o.id,null,"review",null,"Supplier result uncertain. Check history; never retry automatically.")}
  }
  try{
   const r=await gp("/orders/"+encodeURIComponent(j.supplier_order_id)),d=r.data;
   if(!r.ok||!d||d.order_id!==j.supplier_order_id||d.game!==j.game||d.sku!==j.sku||String(d.player_id)!==j.player_id)
    return await save(o.id,j.supplier_order_id,"review",null,"Supplier status could not be verified. Recheck before manual delivery.");
   const amt=number(d.amount_charged);
   if(d.status==="completed"){
    const allDelivered=j.game==="pubg"?Array.isArray(d.data?.codes)&&d.data.codes.length===j.quantity:j.quantity===1;
    if(d.success!==true||!allDelivered||amt===null||amt<=0||amt>Number(j.max_price)*j.quantity+0.000001)
     return await save(o.id,j.supplier_order_id,"review",amt,"Supplier completed but full quantity or charge could not be confirmed. Reconcile before manual delivery.");
    const done=await save(o.id,j.supplier_order_id,"completed",amt,"Gamers Pay confirmed full delivery.");
    if(done.state==="completed"&&j.state!=="completed")await email(o);
    return done;
   }
   if(d.status==="failed"&&amt===0)return await save(o.id,j.supplier_order_id,"failed",0,"Supplier confirmed failure and wallet refund. Manual delivery is available.");
   if(d.status==="failed")return await save(o.id,j.supplier_order_id,"review",amt,"Supplier failed but refund is not yet verified.");
   if(["pending","processing"].includes(d.status))return await save(o.id,j.supplier_order_id,"processing",amt,"Gamers Pay is processing. Do not deliver manually.");
   return await save(o.id,j.supplier_order_id,"review",amt,"Unrecognized supplier state. Manual reconciliation required.");
  }catch(_){return await save(o.id,j.supplier_order_id,"review",null,"Supplier status check interrupted. Do not send another top-up.")}
 }
 try{
  const auth=await fetch(u+"/auth/v1/user",{headers:ah,signal:AbortSignal.timeout(8000)});
  if(!auth.ok)return reply({ok:false,message:"Admin login required."},401);
  const role=await fetch(u+"/rest/v1/rpc/af_manager",{method:"POST",headers:ah,body:"{}",signal:AbortSignal.timeout(8000)});
  if(!role.ok||await role.json()!==true)return reply({ok:false,message:"Owner or authorized admin required."},403);
  const b=await req.json().catch(()=>null);
  if(!b||!uuid.test(String(b.order_id||""))||!["preview","submit","status","release"].includes(b.action))return reply({ok:false,message:"Invalid order action."},400);
  const o=await loadOrder(b.order_id),existing=await loadJob(o.id);
  if(b.action==="status"){
   if(!existing)fail("No Gamers Pay attempt exists.");return reply({ok:true,job:await verifyResult(o,existing)});
  }
  if(b.action==="release"){
   if(b.confirm!==true||!existing||existing.state!=="review")fail("Review and explicit confirmation required.");
   return reply({ok:true,job:await db("rpc/af_gamerspay_release",{p_order_id:o.id})});
  }
  if(existing)return reply({ok:true,job:existing});
  if(b.action==="preview"){
   const {e,found}=await options(o);return reply({ok:true,order_number:o.order_number,player_id:e.player_id,item:e.name+(Number(e.item.gift_uc)>0?" + "+Number(e.item.gift_uc)+" Gift UC":""),order_quantity:e.qty,options:found});
  }
  if(b.confirm!==true||!allowedGame(b.game)||typeof b.sku!=="string"||!Number.isInteger(b.quantity))fail("Confirm the exact PUBG supplier product and cost first.");
  const quote=number(b.max_price);if(quote===null||quote<=0)fail("Invalid price cap.");
  const {e,found}=await options(o),p=found.find(x=>x.game===b.game&&x.sku===b.sku&&x.quantity===b.quantity);
  if(!p||p.price>quote+0.0000001)fail("Product, stock or price changed. Reopen Auto Top-Up and confirm again. No charge.");
  let j=await db("rpc/af_gamerspay_claim",{p_order_id:o.id,p_player_id:e.player_id,p_item:e.item,p_game:p.game,p_sku:p.sku,p_display:p.display,p_quantity:p.quantity,p_max_price:Math.min(quote,p.price)});
  try{
   const r=await gp("/orders",{game:j.game,sku:j.sku,player_id:j.player_id,quantity:j.quantity,max_price:Number(j.max_price),client_reference_id:j.reference_id});
   const sid=safeSupplierId(r.data?.order_id);
   if(!sid){j=await save(o.id,null,"review",null,"Supplier did not return an order ID (HTTP "+r.status+"). Check supplier history; never send twice.");return reply({ok:true,job:j})}
   j=await save(o.id,sid,"processing",null,"Supplier order ID received. Checking delivery.");
   return reply({ok:true,job:await verifyResult(o,j)});
  }catch(_){j=await save(o.id,j.supplier_order_id||null,"review",null,"Submission interrupted; the supplier may have accepted it. Check status before manual release.");return reply({ok:true,job:j})}
 }catch(e){return reply({ok:false,message:e instanceof SafeError?e.message:"Gamers Pay operation could not be confirmed. Refresh order status before trying another delivery."},409)}
});