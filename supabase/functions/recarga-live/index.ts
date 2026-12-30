// Checkout Pro Peru. Both callbacks require independent validation against Mercado Pago.
const minimum=()=>Date.now()>=Date.parse('2026-12-30T05:00:00Z')&&Date.now()<Date.parse('2026-12-31T05:00:00Z')?200:1000
const env=(s:string)=>Deno.env.get(s)||''
const refOK=(s:string)=>/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(s)
const appId='3179654895939475'
const validOrder=(id:string)=>/^ORD(?!TST)[A-Z0-9]{20,50}$/.test(id)
const enc=new TextEncoder()
async function signed(req:Request,id:string,secret:string){
 const rid=req.headers.get('x-request-id')
 const h=Object.fromEntries((req.headers.get('x-signature')||'').split(',').map(pair=>pair.trim().split('=')))
 if(!rid||!/^\d{10,13}$/.test(h.ts)||!/^[a-f0-9]{64}$/i.test(h.v1)||!validOrder(id))return false
 const time=Number(h.ts)*(h.ts.length===10?1000:1)
 if(Math.abs(Date.now()-time)>300000)return false
 const key=await crypto.subtle.importKey('raw',enc.encode(secret),{name:'HMAC',hash:'SHA-256'},false,['verify'])
 const tag=Uint8Array.from(h.v1.match(/../g)!,b=>parseInt(b,16))
 return crypto.subtle.verify('HMAC',key,tag,enc.encode('id:'+id.toLowerCase()+';request-id:'+rid+';ts:'+h.ts+';'))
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
 const mp=async(path:string,data?:unknown,key?:string)=>{
  const r=await fetch('https://api.mercadopago.com'+path,{method:data?'POST':'GET',headers:{...(key?{'X-Idempotency-Key':key}:{}),Authorization:'Bearer '+token,'Content-Type':'application/json'},body:data?JSON.stringify(data):undefined,redirect:'error',signal:AbortSignal.timeout(8000)})
  if(!r.ok)throw Error('provider')
  return r.json()
 }
 async function ledger(op:string,args:unknown){
  const r=await fetch(base+'/rest/v1/rpc/'+op,{method:'POST',headers:{apikey:service,Authorization:'Bearer '+service,'Content-Type':'application/json'},body:JSON.stringify(args)})
  if(!r.ok)throw Error('ledger')
  return (await r.json())===true
 }
 async function settle(id:string,expected?:string){
  if(!validOrder(id))return false
  const p=await mp('/v1/orders/'+id)
  if(p.id!==id||p.live_mode===false||p.status!=='processed'||p.status_detail!=='accredited'||
    p.currency!=='PEN'||p.country_code!=='PER'||String(p.integration_data?.application_id)!==appId||
    Number(p.total_refunded_amount??0)!==0||p.transactions?.refunds?.length)return false
  const ref=p.external_reference
  if(!refOK(ref)||expected&&expected!==ref)return false
  const cents=Math.round(Number(p.total_amount)*100)
  if(!Number.isInteger(cents)||cents<200||cents>50000||cents/100!==Number(p.total_amount)||cents/100!==Number(p.total_paid_amount))return false
  const owner=await mp('/users/me')
  if(!owner.id||String(owner.id)!==String(p.user_id))return false
  return ledger('moto_credit_live',{ref,paid:cents,payment_id:id})
 }
 try{
  if(hook){
   const id=(url.searchParams.get('data.id')||'').toUpperCase()
   if(!ready||!await signed(req,id,secret))return reply({},401)
   const event=await req.json()
   if(event.type==='order'&&event.live_mode===true&&String(event.data?.id).toUpperCase()===id)await settle(id)
   return reply({received:true})
  }
  const authorization=req.headers.get('authorization')||''
  if(!authorization.startsWith('Bearer '))return reply({},401)
  const auth={authorization,apikey:env('SUPABASE_ANON_KEY'),'Content-Type':'application/json'}
  const user=await fetch(base+'/auth/v1/user',{headers:auth})
  if(!user.ok)return reply({},401)
  const {id,email}=await user.json()
  if(!id)return reply({},401)
  const {ref,cents,confirm}=await req.json()
  if(!ready)return reply({enabled:false})
  if(ref?!refOK(ref):(!Number.isInteger(cents)||cents<minimum()||cents>50000||confirm!==true))return reply({},400)
  const rpc=await fetch(base+'/rest/v1/rpc/moto_market',{method:'POST',headers:auth,body:JSON.stringify(ref?{op:'live_status',data:{ref}}:{op:'live_order',data:{cents}})})
  if(!rpc.ok)return reply({restricted:true})
  const order=await rpc.json()
  if(order.driver!==id||!refOK(order.id))return reply({},403)
  if(ref){
   if(order.payment_id)return reply({paid:true})
   return reply({paid:!!order.mp_order_id&&await settle(order.mp_order_id,ref)})
  }
  if(!email||order.cents!==cents)return reply({},400)
  const back='https://app.motodriver.lat/recarga.html'
  const amount=(order.cents/100).toFixed(2)
  const created=await mp('/v1/orders',{
   type:'online',processing_mode:'manual',total_amount:amount,external_reference:order.id,
   payer:{email},items:[{title:'Moto Driver · Recarga de saldo',quantity:1,unit_price:amount}],
   config:{online:{success_url:back,pending_url:back,failure_url:back,auto_return:'approved'}}
  },order.id)
  const link='https://www.mercadopago.com.pe/checkout/v1/redirect?order_id='+created.id
  if(!validOrder(created.id)||created.checkout_url!==link||created.external_reference!==order.id||
     created.currency!=='PEN'||String(created.integration_data?.application_id)!==appId)return reply({},502)
  if(!await ledger('moto_bind_order',{ref:order.id,provider_id:created.id}))return reply({},502)
  return reply({url:link,ref:order.id})
 }catch{return reply({},502)}
})
