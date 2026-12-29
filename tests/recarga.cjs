const assert=require('node:assert/strict')
const env={SUPABASE_URL:'https://db',SUPABASE_ANON_KEY:'test',SUPABASE_SERVICE_ROLE_KEY:'test'}
let handler,approved=false,credits=0,live=true,authenticated=false
const id='11111111-1111-1111-1111-111111111111'
global.Deno={serve:f=>handler=f,env:{get:k=>env[k]}}
const {buildSync}=require('esbuild')
const compiled=buildSync({entryPoints:['supabase/functions/recarga/index.ts'],write:false}).outputFiles[0].text
require('node:vm').runInThisContext(compiled)
global.fetch=async(url,opts)=>{
 if(url.endsWith('/user'))return Response.json({id:'d'},{status:authenticated?200:401})
 if(url.endsWith('/moto_market'))return Response.json({driver:'d',id,cents:1000})
 if(url.endsWith('/preferences'))return Response.json({sandbox_init_point:'https://sandbox.mercadopago.com.pe/checkout/v1/redirect?pref_id=abc'})
 if(url.includes('/payments/search'))return Response.json({results:[{id:1,external_reference:id,status:approved?'approved':'pending',live_mode:live,currency_id:'PEN',transaction_amount:10}]})
 if(url.endsWith('/moto_credit_test')){credits++;return Response.json(true)}
 throw Error()
}
async function call(body){
 const result=await handler(new Request('https://db/functions/v1/recarga',{method:'POST',headers:{origin:'https://appassets.androidplatform.net',authorization:'Bearer dummy'},body:JSON.stringify(body)}))
 return result.status===200?await result.json():result.status
}
;(async()=>{
 assert.equal(await call({cents:1000}),401)
 authenticated=true
 assert.equal((await call({cents:1000})).enabled,false)
 env.MP_TEST_ACCESS_TOKEN='TEST-abc'
 assert.equal(await call({cents:999}),400)
 assert.equal((await call({cents:1000})).ref,id)
 assert.equal((await call({ref:id})).paid,false)
 approved=true
 assert.equal((await call({ref:id})).paid,false)
 assert.equal(credits,0)
 live=false
 assert.equal((await call({ref:id})).paid,true)
 assert.equal(credits,1)
 console.log('Sandbox mocked payment checks OK')
})()
