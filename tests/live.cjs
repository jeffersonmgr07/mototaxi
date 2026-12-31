const assert=require('node:assert/strict'), cryptoNode=require('node:crypto')
const env={SUPABASE_URL:'https://db',SUPABASE_ANON_KEY:'demo',SUPABASE_SERVICE_ROLE_KEY:'fake',MP_ACCESS_TOKEN:'APP_USR-fake',MP_WEBHOOK_SECRET:'a'.repeat(32)}
let handler,credits=0
const ref='11111111-1111-1111-1111-111111111111'
global.Deno={serve:f=>handler=f,env:{get:k=>env[k]}}
require('node:vm').runInThisContext(require('esbuild').buildSync({entryPoints:['supabase/functions/recarga-live/index.ts'],write:false}).outputFiles[0].text)
const oid='ORD01JQ4S4KY8HWQ6NA5PXB65B3D3'
const payment={id:oid,external_reference:ref,status:'processed',status_detail:'accredited',user_id:12,currency:'PEN',country_code:'PER',total_amount:'10.00',total_paid_amount:'10.00',live_mode:true,integration_data:{application_id:'3179654895939475'}}
let unbound=false,submitted=0,lastCents=1000
let bound=false,blocked=false,badHost=false,preferenceCredits=0
const preference='12-'+ref
const paid={id:12345,live_mode:true,status:'approved',status_detail:'accredited',currency_id:'PEN',transaction_amount:2,external_reference:ref,collector_id:12,order:{id:777}}
global.fetch=async(url,opts)=>{
 if(url.endsWith('/user'))return Response.json({id:'driver',email:'driver@example.invalid'})
 if(url.endsWith('/moto_market')){
  lastCents=JSON.parse(opts.body).data.cents??lastCents
  return Response.json({driver:'driver',id:ref,created_at:new Date(Date.now()-5000).toISOString(),cents:lastCents,mp_order_id:bound||unbound?null:oid,mp_preference:bound?preference:null})
 }
 if(url.includes('/v1/orders?'))return Response.json({data:[payment]})
 if(url.endsWith('/checkout/preferences')){
  if(blocked)return new Response(null,{status:403})
  const b=JSON.parse(opts.body)
  assert.equal(b.items[0].currency_id,'PEN')
  assert.equal(b.items[0].unit_price,2)
  assert(!b.payer)
  return Response.json({external_reference:ref,collector_id:12,id:preference,init_point:'https://'+(badHost?'invalid.example':'www.mercadopago.com.pe')+'/checkout/v1/redirect?pref_id='+preference})
 }
 if(url.endsWith('/moto_bind_preference')){bound=true;return Response.json(true)}
 if(url.includes('/v1/payments/search?'))return Response.json({results:[paid]})
 if(url.endsWith('/v1/payments/12345'))return Response.json(paid)
 if(url.endsWith('/merchant_orders/777'))return Response.json({id:777,preference_id:preference,external_reference:ref,payments:[paid]})
 if(url.endsWith('/moto_credit_preference')){
  assert.deepEqual(JSON.parse(opts.body),{ref,preference,paid:200,provider_payment:'12345'})
  preferenceCredits++;return Response.json(true)
 }
 if(url.endsWith('/v1/orders')){
  const o=JSON.parse(opts.body)
  if(o.processing_mode==='automatic'){
   submitted++
   assert.deepEqual(o.payer.phone,{area_code:'51',number:'900000000'})
   assert.deepEqual(o.transactions.payments,[{amount:'10.00',payment_method:{id:'yape',type:'debit_card',token:'a'.repeat(32)}}])
   assert.equal(o.external_reference,ref)
   assert(!opts.body.includes('otp'))
  }
  assert.equal(opts.headers['X-Idempotency-Key'],ref)
  assert(['2.00','10.00'].includes(JSON.parse(opts.body).total_amount))
  return Response.json({...payment,checkout_url:'https://www.mercadopago.com.pe/checkout/v1/redirect?order_id='+oid})
 }
 if(url.endsWith('/moto_bind_order'))return Response.json(JSON.parse(opts.body).provider_id===oid)
 if(url.endsWith('/orders/'+oid))return Response.json(payment)
 if(url.endsWith('/users/me'))return Response.json({id:12})
 if(url.endsWith('/moto_credit_live')){assert.deepEqual(JSON.parse(opts.body),{ref,paid:1000,payment_id:oid});credits++;return Response.json(true)}
 throw Error(url)
}
async function send(body,headers={authorization:'Bearer sample',origin:'https://app.motodriver.lat'}){
 return handler(new Request('https://db/recarga-live'+(body.type?'?data.id='+oid:''),{method:'POST',headers,body:JSON.stringify(body)}))
}
;(async()=>{
 assert.equal((await send({cents:1000})).status,400)
 const clock=Date.now; for(const [date,min] of [['2026-12-30T04:59:59Z',1000],['2026-12-30T05:00:00Z',200],['2026-12-31T04:59:59Z',200],['2026-12-31T05:00:00Z',200],['2027-01-02T04:59:59Z',200],['2027-01-02T05:00:00Z',1000]]){Date.now=()=>Date.parse(date);assert.equal((await send({cents:min-1,confirm:true})).status,400);assert.equal((await send({cents:min,confirm:true})).status,200)} Date.now=clock
 assert.equal((await (await send({cents:1000,confirm:true})).json()).ref,ref)
 const ts=Math.floor(Date.now()/1000)
 const msg={type:'order',live_mode:true,data:{id:oid}},headers={'x-request-id':'abc','x-signature':'ts='+ts+',v1='}
 assert.equal((await send(msg,headers)).status,401)
 headers['x-signature']+=cryptoNode.createHmac('sha256',env.MP_WEBHOOK_SECRET).update('id:'+oid.toLowerCase()+';request-id:abc;ts:'+ts+';').digest('hex')
 for(const [k,v] of Object.entries({status:'pending',live_mode:false,user_id:13,currency:'USD',total_refunded_amount:1,total_paid_amount:'9.99',integration_data:{},status_detail:'refunded'})){
  const old=payment[k];payment[k]=v;assert.equal((await send(msg,headers)).status,200);payment[k]=old
 }
 assert.equal(credits,0)
 assert.equal((await send(msg,headers)).status,200)
 assert.equal(credits,1)
 assert.equal((await (await send({ref})).json()).paid,true)
 Date.now=()=>Date.parse('2026-12-31T19:00:00Z')
 const req={checkout:'preference',cents:200,confirm:true}
 blocked=true;assert.equal((await (await send(req)).json()).error,'access')
 blocked=false;badHost=true;assert.equal((await (await send(req)).json()).error,'link')
 assert(!bound);badHost=false
 assert.equal((await (await send(req)).json()).ref,ref)
 Date.now=clock
 for(const [field,val] of Object.entries({status:'pending',live_mode:false,collector_id:13,currency_id:'USD',transaction_amount_refunded:1,external_reference:'wrong'})){
  const previous=paid[field];paid[field]=val
  assert.equal((await (await send({ref})).json()).paid,false)
  paid[field]=previous
 }
 assert.equal(preferenceCredits,0)
 assert.equal((await (await send({ref})).json()).paid,true)
 assert.equal(preferenceCredits,1)
 const sig=cryptoNode.createHmac('sha256',env.MP_WEBHOOK_SECRET).update('id:12345;request-id:abc;ts:'+ts+';').digest('hex')
 await handler(new Request('https://db/recarga-live?data.id=12345',{method:'POST',headers:{'x-request-id':'abc','x-signature':'ts='+ts+',v1='+sig},body:JSON.stringify({type:'payment',live_mode:true,data:{id:'12345'}})}))
 assert.equal(preferenceCredits,2)
 bound=false;unbound=true
 const y={checkout:'yape',confirm:true,cents:1000}
 env.MP_PUBLIC_KEY='invalid'
 assert.equal((await (await send(y)).json()).error,'configuration')
 env.MP_PUBLIC_KEY='APP_USR-'+ref
 assert.deepEqual(await (await send(y)).json(),{ref,publicKey:env.MP_PUBLIC_KEY})
 const charge={...y,ref,phone:'900000000',yapeToken:'a'.repeat(32)}
 assert.equal((await (await send({...charge,phone:'123'})).json()).error,'invalid')
 assert.equal((await (await send({...charge,cents:1200})).json()).error,'expired')
 assert.equal(submitted,0)
 payment.processing_mode='automatic'
 payment.transactions={payments:[{payment_method:{id:'yape'},status:'processed',status_detail:'accredited',paid_amount:'10.00'}]}
 assert.equal((await (await send(charge)).json()).paid,true)
 const before=credits
 payment.transactions.payments[0].paid_amount='1.00'
 assert.equal((await (await send({ref})).json()).paid,false)
 assert.equal(credits,before)
 payment.transactions.payments[0].paid_amount='10.00'
 assert.equal((await (await send({ref})).json()).paid,true)
 assert.equal(submitted,1)
 console.log('Yape automatic order + recovery OK (mock)')
 console.log('Checkout Pro signed webhook / approval controls OK (mock)')
})()
