// Yape Checkout API + legacy Checkout Pro Peru. Both callbacks require independent validation against Mercado Pago.
const minimum=()=>Date.now()>=Date.parse('2026-12-30T05:00:00Z')&&Date.now()<Date.parse('2027-01-02T05:00:00Z')?200:1000
const env=(s:string)=>Deno.env.get(s)||''
const refOK=(s:string)=>/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(s)
const appId='3179654895939475'
const validOrder=(id:string)=>/^ORD(?!TST)[A-Z0-9]{20,50}$/.test(id)
const numericId=(s:string)=>/^[1-9][0-9]{0,19}$/.test(s)
const prefOK=(s:string)=>/^[0-9]{1,20}-[a-f0-9-]{36}$/.test(s)
const enc=new TextEncoder()
async function signed(req:Request,id:string,secret:string){
 const rid=req.headers.get('x-request-id')
 const h=Object.fromEntries((req.headers.get('x-signature')||'').split(',').map(pair=>pair.trim().split('=')))
 if(!rid||!/^\d{10,13}$/.test(h.ts)||!/^[a-f0-9]{64}$/i.test(h.v1)||(!validOrder(id)&&!numericId(id)))return false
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
  if(!r.ok){
   const category=r.status===401||r.status===403?'access':r.status===429?'limit':r.status>=500?'network':'request'
   console.warn('checkout',data?'create':'verify',r.status,category)
   throw Error(category)
  }
  return r.json()
 }
 async function ledger(op:string,args:unknown){
  const r=await fetch(base+'/rest/v1/rpc/'+op,{method:'POST',headers:{apikey:service,Authorization:'Bearer '+service,'Content-Type':'application/json'},body:JSON.stringify(args)})
  if(!r.ok)throw Error('ledger')
  return (await r.json())===true
 }
 async function creditPayment(id:string,expected?:string){
  if(!numericId(id))return false
  const p=await mp('/v1/payments/'+id)
  const ref=p.external_reference,merchant=String(p.order?.id),cents=Math.round(Number(p.transaction_amount)*100)
  if(String(p.id)!==id||!refOK(ref)||(expected&&expected!==ref)||!numericId(merchant)||
     p.live_mode!==true||p.status!=='approved'||p.status_detail!=='accredited'||p.currency_id!=='PEN'||
     !Number.isSafeInteger(cents)||cents<200||cents>50000||Number(p.transaction_amount)!==cents/100||
     Number(p.transaction_amount_refunded??0)!==0||p.refunds?.length)return false
  const order=await mp('/merchant_orders/'+merchant)
  const preference=order.preference_id
  if(!prefOK(preference)||order.external_reference!==ref||String(order.id)!==merchant||
    !order.payments?.some((item:{id:number,status:string})=>String(item.id)===id&&item.status==='approved'))return false
  const owner=await mp('/users/me')
  if(!owner.id||String(owner.id)!==String(p.collector_id)||!preference.startsWith(owner.id+'-'))return false
  return ledger('moto_credit_preference',{ref,preference,paid:cents,provider_payment:id})
 }
 async function settle(id:string,expected?:string,current?:Awaited<ReturnType<typeof mp>>){
  if(!validOrder(id))return false
  const p=current??await mp('/v1/orders/'+id)
  if(p.id!==id||p.live_mode===false||p.status!=='processed'||p.status_detail!=='accredited'||
    p.currency!=='PEN'||p.country_code!=='PER'||String(p.integration_data?.application_id)!==appId||
    Number(p.total_refunded_amount??0)!==0||p.transactions?.refunds?.length)return false
  const ref=p.external_reference
  if(!refOK(ref)||expected&&expected!==ref)return false
  const cents=Math.round(Number(p.total_amount)*100)
  if(!Number.isInteger(cents)||cents<200||cents>50000||cents/100!==Number(p.total_amount)||cents/100!==Number(p.total_paid_amount))return false
  const owner=await mp('/users/me')
  if(!owner.id||String(owner.id)!==String(p.user_id))return false
  const leg=p.transactions?.payments?.[0]
  if(p.processing_mode==='automatic'){
   if(p.transactions?.payments?.length!==1||leg?.payment_method?.id!=='yape'||leg.status!=='processed'||
     leg.status_detail!=='accredited'||Number(leg.paid_amount)!==cents/100)return false
   // A signed notification may arrive before the response to POST, or after a timeout.
   if(!expected)await ledger('moto_bind_order',{ref,provider_id:id})
  }
  return ledger('moto_credit_live',{ref,paid:cents,payment_id:id})
 }
 try{
  if(hook){
   const id=(url.searchParams.get('data.id')||'').toUpperCase()
   if(!ready||!await signed(req,id,secret))return reply({},401)
   const event=await req.json()
   if(event.type==='payment'&&event.live_mode===true&&String(event.data?.id)===id)await creditPayment(id)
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
  const {ref,cents,confirm,checkout,phone,yapeToken}=await req.json()
  const yape=checkout==='yape'
  const publicKey=env('MP_PUBLIC_KEY')||''
  if(yape){
   if(!ready||!/^APP_USR-[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(publicKey))return reply({error:'configuration'})
   if(!email||confirm!==true||!Number.isInteger(cents)||cents<minimum()||cents>50000)return reply({error:'amount'})
   if(ref&&(typeof phone!=='string'||!/^9[0-9]{8}$/.test(phone)||typeof yapeToken!=='string'||!/^[a-zA-Z0-9_-]{16,128}$/.test(yapeToken)))return reply({error:'invalid'})
  }
  if(!ready)return reply({enabled:false})
  if(ref?!refOK(ref):(!Number.isInteger(cents)||cents<minimum()||cents>50000||confirm!==true))return reply({},400)
  const rpc=await fetch(base+'/rest/v1/rpc/moto_market',{method:'POST',headers:auth,body:JSON.stringify(ref?{op:'live_status',data:{ref}}:{op:'live_order',data:{cents}})})
  if(!rpc.ok){
   const err=await rpc.json().catch(()=>({}))
   if(err.code==='42501')return reply({restricted:true})
   return reply({error:err.code==='P0001'?'limit':'ledger'})
  }
  const order=await rpc.json()
  if(order.driver!==id||!refOK(order.id))return reply({},403)
  if(yape&&!ref)return reply({ref:order.id,publicKey})
  if(yape){
   if(order.payment_id)return reply({paid:true})
   if(order.mp_order_id||order.mp_preference)return reply({pending:true})
   const age=Date.now()-Date.parse(order.created_at)
   if(order.cents!==cents||!Number.isFinite(age)||age< -5000||age>120000)return reply({error:'expired'})
   const amount=(cents/100).toFixed(2)
   const created=await mp('/v1/orders',{
    type:'online',processing_mode:'automatic',total_amount:amount,external_reference:ref,
    payer:{email,phone:{area_code:'51',number:phone}},
    transactions:{payments:[{amount,payment_method:{id:'yape',type:'debit_card',token:yapeToken}}]}
   },ref)
   if(!validOrder(created.id)||created.external_reference!==ref)return reply({pending:true})
   if(!await ledger('moto_bind_order',{ref,provider_id:created.id}))return reply({pending:true})
   if(created.status==='failed'||created.status==='cancelled')return reply({declined:true})
   return reply({paid:await settle(created.id,ref)})
  }
  if(ref){
   if(order.payment_id)return reply({paid:true})
   if(order.mp_preference){
    const results=await mp('/v1/payments/search?external_reference='+encodeURIComponent(ref)+'&status=approved&limit=5')
    for(const payment of results.results||[])if(await creditPayment(String(payment.id),ref))return reply({paid:true})
    return reply({paid:false})
   }
   if(!order.mp_order_id){
    // Reconcile an interrupted POST without submitting the debit a second time.
    const start=Date.parse(order.created_at)
    if(!Number.isFinite(start))return reply({pending:true})
    const filters=new URLSearchParams({type:'online',external_reference:ref,
     begin_date:new Date(start-60000).toISOString(),end_date:new Date(Math.min(Date.now()-1000,start+600000)).toISOString()})
    const found=await mp('/v1/orders?'+filters)
    const match=found.data?.find((item:{external_reference:string})=>item.external_reference===ref)
    if(!match){
     if(Array.isArray(found.data)&&found.data.length===0&&Date.now()-start>600000)return reply({absent:true})
     return reply({pending:true})
    }
    if(!validOrder(match.id)||String(match.integration_data?.application_id)!==appId||Number(match.total_amount)!==order.cents/100)return reply({pending:true})
    if(!await ledger('moto_bind_order',{ref,provider_id:match.id}))return reply({pending:true})
    order.mp_order_id=match.id
   }
   const current=await mp('/v1/orders/'+order.mp_order_id)
   if(current.id===order.mp_order_id&&current.external_reference===ref&&['failed','cancelled','expired'].includes(current.status))return reply({declined:true})
   return reply({paid:await settle(order.mp_order_id,ref,current)})
  }
  if(!email||order.cents!==cents)return reply({},400)
  const back='https://app.motodriver.lat/recarga.html'
  const amount=(order.cents/100).toFixed(2)
  if(checkout==='preference'){
   const pref=await mp('/checkout/preferences',{
    external_reference:order.id,
    items:[{id:order.id,title:'MotoDriver · Recarga de saldo',currency_id:'PEN',quantity:1,unit_price:order.cents/100}],
    back_urls:{success:back,pending:back,failure:back},auto_return:'approved',
    notification_url:base+'/functions/v1/recarga-live?source_news=webhooks',
    expires:true,expiration_date_to:new Date(Date.now()+30*60000).toISOString()
   },order.id)
   const target=new URL(pref.init_point)
   const permitted=target.origin==='https://www.mercadopago.com.pe'&&['/checkout/v1/redirect','/checkout/v1/redirect/','/mpe/checkout/start'].includes(target.pathname)||
    target.origin==='https://www.mercadopago.com'&&target.pathname==='/mpe/checkout/start'
   if(!permitted||target.username||target.password||target.search!=='?pref_id='+pref.id||target.hash||
      !prefOK(pref.id)||pref.external_reference!==order.id||!pref.collector_id||!pref.id.startsWith(pref.collector_id+'-')||
      (pref.site_id&&pref.site_id!=='MPE'))return reply({error:'link'})
   if(!await ledger('moto_bind_preference',{ref:order.id,preference:pref.id}))return reply({error:'ledger'})
   return reply({url:target.href,ref:order.id})
  }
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
 }catch(err){
  if(hook)return reply({},502)
  const code=err instanceof Error?err.message:'network'
  return reply({error:['access','limit','request','ledger'].includes(code)?code:'network'})
 }
})
