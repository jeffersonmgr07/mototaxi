const assert=require('node:assert/strict'), cryptoNode=require('node:crypto')
const env={SUPABASE_URL:'https://db',SUPABASE_ANON_KEY:'demo',SUPABASE_SERVICE_ROLE_KEY:'fake',MP_ACCESS_TOKEN:'APP_USR-fake',MP_WEBHOOK_SECRET:'a'.repeat(32)}
let handler,credits=0
const ref='11111111-1111-1111-1111-111111111111'
global.Deno={serve:f=>handler=f,env:{get:k=>env[k]}}
require('node:vm').runInThisContext(require('esbuild').buildSync({entryPoints:['supabase/functions/recarga-live/index.ts'],write:false}).outputFiles[0].text)
const payment={id:11,external_reference:ref,status:'approved',collector_id:12,currency_id:'PEN',transaction_amount:10,transaction_amount_refunded:0,live_mode:true}
global.fetch=async(url,opts)=>{
 if(url.endsWith('/user'))return Response.json({id:'driver'})
 if(url.endsWith('/moto_market'))return Response.json({driver:'driver',id:ref,cents:1000})
 if(url.endsWith('/preferences'))return Response.json({init_point:'https://www.mercadopago.com.pe/checkout/v1/redirect?pref_id=p-123'})
 if(url.endsWith('/payments/11'))return Response.json(payment)
 if(url.endsWith('/users/me'))return Response.json({id:12})
 if(url.endsWith('/moto_credit_live')){assert.deepEqual(JSON.parse(opts.body),{ref,paid:1000,payment_id:'11'});credits++;return Response.json(true)}
 throw Error(url)
}
async function send(body,headers={authorization:'Bearer sample',origin:'https://app.motodriver.lat'}){
 return handler(new Request('https://db/recarga-live'+(body.type?'?data.id=11':''),{method:'POST',headers,body:JSON.stringify(body)}))
}
;(async()=>{
 assert.equal((await send({cents:1000})).status,400)
 assert.equal((await send({cents:900,confirm:true})).status,400)
 assert.equal((await (await send({cents:1000,confirm:true})).json()).ref,ref)
 const ts=Math.floor(Date.now()/1000)
 const msg={type:'payment',data:{id:11}},headers={'x-request-id':'abc','x-signature':'ts='+ts+',v1='}
 assert.equal((await send(msg,headers)).status,401)
 headers['x-signature']+=cryptoNode.createHmac('sha256',env.MP_WEBHOOK_SECRET).update('id:11;request-id:abc;ts:'+ts+';').digest('hex')
 for(const [k,v] of Object.entries({status:'pending',live_mode:false,collector_id:13,currency_id:'USD',transaction_amount_refunded:1})){
  const old=payment[k];payment[k]=v;assert.equal((await send(msg,headers)).status,200);payment[k]=old
 }
 assert.equal(credits,0)
 assert.equal((await send(msg,headers)).status,200)
 assert.equal(credits,1)
 console.log('Checkout Pro signed webhook / approval controls OK (mock)')
})()
