// Checkout Pro Peru. Both callbacks require independent validation against Mercado Pago.
const env=(s:string)=>Deno.env.get(s)||''
const refOK=(s:string)=>/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(s)
const enc=new TextEncoder()
async function signed(req:Request,id:string,secret:string){
 const rid=req.headers.get('x-request-id')
 const h=Object.fromEntries((req.headers.get('x-signature')||'').split(',').map(pair=>pair.trim().split('=')))
 if(!rid||!/^\d{10,13}$/.test(h.ts)||!/^[a-f0-9]{64}$/i.test(h.v1)||!/^\d+$/.test(id))return false
 const time=Number(h.ts)*(h.ts.length===10?1000:1)
 if(Math.abs(Date.now()-time)>300000)return false
 const key=await crypto.subtle.importKey('raw',enc.encode(secret),{name:'HMAC',hash:'SHA-256'},false,['verify'])
 const tag=Uint8Array.from(h.v1.match(/../g)!,b=>parseInt(b,16))
 return crypto.subtle.verify('HMAC',key,tag,enc.encode('id:'+id+';request-id:'+rid+';ts:'+h.ts+';'))
}
Deno.serve(async(req:Request)=>{
 const url=new URL(req.url),origin=req.headers.get('origin')||''
 const hook=url.searchParams.has('data.id')||req.headers.has('x-signature')
 if(!hook&&!['https://appassets.androidplatform.net','https://app.motodriver.lat'].includes(origin))return new Response(null,{status:403})
 const headers={'Cache-Control':'no-store','Access-Control-Allow-Origin':hook?'null':origin,'Access-Control-Allow-Headers':'authorization,apikey,content-type','Access-Control-Allow-Methods':'POST, OPTIONS','Vary':'Origin'}
 const reply=(b:unknown={},status=200)=>Response.json(b,{headers,status})
 if(req.method==='OPTIONS')return new Response(null,{headers})
 if(req.method!=='POST')return reply({},405)
 const base=env('SUPABASE_URL'),token=env('MP_ACCESS_TOKEN'),secret=env('MP_WEBHOOK_SECRET')
 const service=env('SUPABASE_SERVICE_ROLE_KEY')
 const ready=token.startsWith('APP_USR-')&&secret.length>=16&&!!service
 const mp=async(path:string,data?:unknown)=>{
  const r=await fetch('https://api.mercadopago.com'+path,{method:data?'POST':'GET',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:data?JSON.stringify(data):undefined,redirect:'error',signal:AbortSignal.timeout(8000)})
  if(!r.ok)throw Error('provider')
  return r.json()
 }
 async function settle(id:string,expected?:string){
  if(!/^\d+$/.test(id))return false
  const p=await mp('/v1/payments/'+id)
  if(String(p.id)!==id||p.live_mode!==true||p.status!=='approved'||p.currency_id!=='PEN'||p.transaction_amount_refunded!==0||typeof p.transaction_amount!=='number')return false
  const ref=p.external_reference
  if(!refOK(ref)||expected&&expected!==ref)return false
  const cents=Math.round(p.transaction_amount*100)
  if(cents<1000||cents>50000||cents/100!==p.transaction_amount)return false
  const owner=await mp('/users/me')
  if(!owner.id||String(owner.id)!==String(p.collector_id))return false
  const r=await fetch(base+'/rest/v1/rpc/moto_credit_live',{method:'POST',headers:{apikey:service,Authorization:'Bearer '+service,'Content-Type':'application/json'},body:JSON.stringify({ref,paid:cents,payment_id:id})})
  if(!r.ok)throw Error('ledger')
  return (await r.json())===true
 }
 try{
  if(hook){
   const id=url.searchParams.get('data.id')||''
   if(!ready||!await signed(req,id,secret))return reply({},401)
   const event=await req.json()
   if(event.type==='payment'&&String(event.data?.id)===id)await settle(id)
   return reply({received:true})
  }
  const authorization=req.headers.get('authorization')||''
  if(!authorization.startsWith('Bearer '))return reply({},401)
  const auth={authorization,apikey:env('SUPABASE_ANON_KEY'),'Content-Type':'application/json'}
  const user=await fetch(base+'/auth/v1/user',{headers:auth})
  if(!user.ok)return reply({},401)
  const {id}=await user.json()
  if(!id)return reply({},401)
  const {ref,cents,confirm}=await req.json()
  if(!ready)return reply({enabled:false})
  if(ref?!refOK(ref):(!Number.isInteger(cents)||cents<1000||cents>50000||confirm!==true))return reply({},400)
  const rpc=await fetch(base+'/rest/v1/rpc/moto_market',{method:'POST',headers:auth,body:JSON.stringify(ref?{op:'live_status',data:{ref}}:{op:'live_order',data:{cents}})})
  if(!rpc.ok)return reply({restricted:true})
  const order=await rpc.json()
  if(order.driver!==id||!refOK(order.id))return reply({},403)
  if(ref){
   if(order.payment_id)return reply({paid:true})
   const search=await mp('/v1/payments/search?external_reference='+encodeURIComponent(ref))
   for(const p of search.results||[])if(p.status==='approved'&&await settle(String(p.id),ref))return reply({paid:true})
   return reply({paid:false})
  }
  const back='https://app.motodriver.lat/recarga.html'
  const pref=await mp('/checkout/preferences',{external_reference:order.id,items:[{id:order.id,title:'Moto Driver · Recarga de saldo',quantity:1,currency_id:'PEN',unit_price:order.cents/100}],
   back_urls:{success:back,pending:back,failure:back},auto_return:'approved',expires:true,expiration_date_to:new Date(Date.now()+1800000).toISOString()})
  const target=new URL(pref.init_point),key=target.searchParams.get('pref_id')
  if(target.origin!=='https://www.mercadopago.com.pe'||target.pathname!=='/checkout/v1/redirect'||!key||!/^[a-zA-Z0-9_-]+$/.test(key))return reply({},502)
  return reply({url:target.origin+target.pathname+'?pref_id='+key,ref:order.id})
 }catch{return reply({},502)}
})
