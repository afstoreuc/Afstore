// AF TOP-UPS / Gamers Pay connection check. Read-only: never creates an order.
const API = "https://api.gamerspay.app/api/v1";
const allowedOrigins = new Set(["https://www.aftopups.com","https://aftopups.com","https://afstoreuc.github.io"]);
const env=(key:string)=>Deno.env.get(key)||"";
Deno.serve(async (req:Request) => {
  const origin=req.headers.get("origin")||"";
  const headers:Record<string,string>={"Content-Type":"application/json","Cache-Control":"no-store","Vary":"Origin","Access-Control-Allow-Methods":"POST, OPTIONS","Access-Control-Allow-Headers":"authorization, apikey, content-type, x-client-info"};
  if(allowedOrigins.has(origin))headers["Access-Control-Allow-Origin"]=origin;
  const respond=(body:unknown,status=200)=>new Response(JSON.stringify(body),{status,headers});
  if(req.method==="OPTIONS")return new Response(null,{status:allowedOrigins.has(origin)?204:403,headers});
  if(req.method!=="POST")return respond({ok:false,message:"Method not allowed."},405);
  if(origin&&!allowedOrigins.has(origin))return respond({ok:false,message:"Origin not allowed."},403);
  const token=req.headers.get("authorization")||"";
  if(!/^Bearer [^\s]+$/.test(token))return respond({ok:false,message:"Admin login required."},401);
  try {
    const u=env("SUPABASE_URL").replace(/\/$/,"");
    const anon=env("SUPABASE_ANON_KEY");
    if(!u||!anon)return respond({ok:false,message:"Server authentication is not configured."},503);
    const authHeaders={apikey:anon,authorization:token,"Content-Type":"application/json"};
    const auth=await fetch(u+"/auth/v1/user",{headers:authHeaders,signal:AbortSignal.timeout(8000)});
    if(!auth.ok)return respond({ok:false,message:"Admin login required."},401);
    const role=await fetch(u+"/rest/v1/rpc/af_manager",{method:"POST",headers:authHeaders,body:"{}",signal:AbortSignal.timeout(8000)});
    if(!role.ok||await role.json()!==true)return respond({ok:false,message:"Owner or authorized admin access required."},403);
    const body=await req.json().catch(()=>null);
    const action=body?.action;
    if(action!=="balance"&&action!=="catalog")return respond({ok:false,message:"Only read-only balance and catalog checks are available."},400);
    const key=env("GAMERSPAY_API_KEY").trim();
    if(!/^[a-fA-F0-9]{64}$/.test(key))return respond({ok:false,message:"GAMERSPAY_API_KEY is missing or is not a 64-character hexadecimal key."},503);
    const path=action==="balance"?"/account/balance":"/products";
    const upstream=await fetch(API+path,{method:"GET",headers:{"X-API-Key":key,"Accept":"application/json"},signal:AbortSignal.timeout(12000),redirect:"error"});
    if(!upstream.ok){
      const status=upstream.status;
      return respond({ok:false,message:status===401?"Gamers Pay rejected the API key.":status===403?"Gamers Pay denied access. Check API access and IP filter.":"Gamers Pay returned an error.",supplier_http_status:status},502);
    }
    const d=await upstream.json();
    if(d?.success===false)return respond({ok:false,message:"Gamers Pay reported an unsuccessful request."},502);
    if(action==="balance"){
      const numeric=(v:unknown)=>typeof v==="number"&&Number.isFinite(v)||typeof v==="string"&&/^\d+(\.\d+)?$/.test(v);
      const v=d?.balance??d?.data?.balance??d?.available_balance??d?.data?.available_balance;
      const currency=d?.currency??d?.data?.currency??"USD";
      return respond({ok:true,connected:true,balance:numeric(v)?Number(v):null,currency:typeof currency==="string"&&/^[A-Z]{3}$/.test(currency)?currency:"USD"});
    }
    if(!Array.isArray(d?.games))return respond({ok:false,message:"Gamers Pay returned an unrecognized catalog."},502);
    const games=d.games.filter((g:any)=>typeof g?.game==="string"&&Array.isArray(g.items)).map((g:any)=>({game:g.game,display_name:String(g.display_name||g.game),items:g.items.filter((x:any)=>typeof x?.sku==="string").map((x:any)=>({sku:x.sku,display:String(x.display||x.sku),price:Number.isFinite(Number(x.price))&&x.price!==null&&x.price!==""?Number(x.price):null,in_stock:x.in_stock===true}))}));
    return respond({ok:true,connected:true,games});
  } catch {
    return respond({ok:false,message:"Connection check failed. Please retry later."},502);
  }
});