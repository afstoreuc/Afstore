// AF TOP-UPS checkout name validation only. This function cannot place a supplier order.
const GP="https://api.gamerspay.app/api/v1";
const origins=new Set(["https://www.aftopups.com","https://aftopups.com","https://afstoreuc.github.io"]);
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const map={"PUBG Mobile":"pubg","Free Fire":"ff_pk","Yalla Ludo":null};
const env=(key)=>Deno.env.get(key)||"";
const normal=(v)=>String(v||"").toLowerCase().replace(/[^a-z0-9]+/g," ").trim();
Deno.serve(async(req)=>{
 const origin=req.headers.get("origin")||"";
 const headers={"Content-Type":"application/json","Cache-Control":"no-store","Vary":"Origin","Access-Control-Allow-Methods":"POST, OPTIONS","Access-Control-Allow-Headers":"authorization, apikey, content-type, x-client-info"};
 if(origins.has(origin))headers["Access-Control-Allow-Origin"]=origin;
 const reply=(data,status=200)=>new Response(JSON.stringify(data),{headers,status});
 const result=(code)=>reply({ok:false,code});
 if(req.method==="OPTIONS")return new Response(null,{status:origins.has(origin)?204:403,headers});
 if(req.method!=="POST")return reply({ok:false,code:"METHOD_NOT_ALLOWED"},405);
 if(origin&&!origins.has(origin))return reply({ok:false,code:"ORIGIN_NOT_ALLOWED"},403);
 const token=req.headers.get("authorization")||"";
 if(!/^Bearer [^\s]+$/.test(token))return reply({ok:false,code:"LOGIN_REQUIRED"},401);
 const u=env("SUPABASE_URL").replace(/\/$/,""),anon=env("SUPABASE_ANON_KEY"),service=env("SUPABASE_SERVICE_ROLE_KEY"),key=env("GAMERSPAY_API_KEY").trim();
 if(!u||!anon||!service||!/^[a-fA-F0-9]{64}$/.test(key))return result("UNAVAILABLE");
 const sh={apikey:service,authorization:"Bearer "+service,"Content-Type":"application/json"};
 const db=async(path,body,requestHeaders=sh)=>{
  const r=await fetch(u+"/rest/v1/"+path,{method:body===undefined?"GET":"POST",headers:requestHeaders,body:body===undefined?undefined:JSON.stringify(body),signal:AbortSignal.timeout(7000)});
  if(!r.ok){console.warn("UID_CHECK_DB",path.split("?")[0],r.status);throw Error("Database unavailable")}
  return await r.json();
 };
 const supplier=async(path,body)=>{
  // Paths are hardcoded by this function, never supplied by the caller.
  const r=await fetch(GP+path,{method:body===undefined?"GET":"POST",headers:{"X-API-Key":key,"Accept":"application/json","Content-Type":"application/json"},body:body===undefined?undefined:JSON.stringify(body),redirect:"error",signal:AbortSignal.timeout(12000)});
  return {ok:r.ok,status:r.status,data:await r.json().catch(()=>null)};
 };
 try {
  const auth=await fetch(u+"/auth/v1/user",{headers:{apikey:anon,authorization:token},signal:AbortSignal.timeout(7000)});
  if(!auth.ok)return reply({ok:false,code:"LOGIN_REQUIRED"},401);
  const user=await auth.json();
  if(!uuid.test(String(user.id||"")))return reply({ok:false,code:"LOGIN_REQUIRED"},401);
  if(Number(req.headers.get("content-length")||0)>2048)return result("INVALID_REQUEST");
  const raw=await req.text();if(raw.length>2048)return result("INVALID_REQUEST");
  let b;try{b=JSON.parse(raw)}catch{return result("INVALID_REQUEST")}
  if(!b||typeof b!=="object"||typeof b.game!=="string"||!Object.hasOwn(map,b.game)||typeof b.player_id!=="string"||!uuid.test(String(b.pack_id||"")))return result("INVALID_REQUEST");
  const game=b.game,pid=b.player_id.trim();
  if(!(game==="PUBG Mobile"?/^\d{5,20}$/:/^\d{3,24}$/).test(pid))return result("INVALID_UID");
  const packs=await db("af_game_packs?"+new URLSearchParams({select:"game,active,manual_unavailable",id:"eq."+b.pack_id,limit:"1"}));
  if(!Array.isArray(packs)||packs[0]?.game!==game||packs[0]?.active!==true||packs[0]?.manual_unavailable===true)return result("INVALID_PACK");
  // Game mode is public catalogue metadata. Use the already verified caller (service_role has restricted columns).
  const games=await db("af_games?"+new URLSearchParams({select:"mode",game:"eq."+game,limit:"1"}),undefined,{apikey:anon,authorization:token,"Content-Type":"application/json"});
  if(games?.[0]?.mode!=="live")return result("UNAVAILABLE");
  // Includes verified customers and authenticated device guests; persistent, atomic limits.
  if(await db("rpc/af_uid_check_gate",{p_caller:user.id})!==true)return result("RATE_LIMIT");
  let code=map[game];
  if(game==="Yalla Ludo"){
   const cached=await db("rpc/af_uid_check_yalla_catalog",{p_code:null});
   if(typeof cached?.code==="string"&&/^[a-zA-Z0-9_ -]{1,64}$/.test(cached.code))code=cached.code;
   else if(cached?.refresh===true){
    // Resolve from supplier's live catalogue once per cache window, not on every click.
    const cat=await supplier("/products");
    if(!cat.ok||!Array.isArray(cat.data?.games))return result("UNAVAILABLE");
    const all=cat.data.games.filter(g=>typeof g?.game==="string"&&/^[a-zA-Z0-9_ -]{1,64}$/.test(g.game)&&/^yalla ludo(?:\b|$)/.test(normal(g.display_name)));
    const exact=all.filter(g=>normal(g.display_name)==="yalla ludo");
    const match=exact.length===1?exact[0]:all.length===1?all[0]:null;
    if(!match)return result("UNAVAILABLE");
    code=match.game;
    await db("rpc/af_uid_check_yalla_catalog",{p_code:code});
   }else return result("UNAVAILABLE");
  }
  if(!code)return result("UNAVAILABLE");
  const r=await supplier("/validate",{game:code,player_id:pid});
  console.info("UID_CHECK_SUPPLIER",game,r.status,r.data?.success===true?"success":"not_verified");
  if(r.ok&&r.data?.success===true&&typeof r.data.player_name==="string"){
   const name=r.data.player_name.trim();
   if(name&&name.length<=80&&!/[<>\x00-\x1f]/.test(name))return reply({ok:true,player_name:name});
   return result("UNAVAILABLE");
  }
  const detail=r.data?.detail;
  const err=[r.data?.code,r.data?.error_code,detail?.code,detail?.error_code,typeof detail==="string"?detail:"",typeof r.data?.error==="string"?r.data.error:""].filter(x=>typeof x==="string").join(" ").toUpperCase();
  if(r.status===400&&err.includes("REGION_MISMATCH"))return result("REGION_MISMATCH");
  if(r.status===429)return result("RATE_LIMIT");
  if((r.status===400||r.status===404)&&/\b(?:INVALID_PLAYER_ID|PLAYER_NOT_FOUND|INVALID_UID|PLAYER_ID_NOT_FOUND)\b/.test(err))return result("INVALID_UID");
  return result("UNAVAILABLE");
 }catch(e){console.warn("UID_CHECK_FAILURE",e instanceof Error?e.name:"Error");return result("UNAVAILABLE")}
});