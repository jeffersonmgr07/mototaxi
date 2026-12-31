const assert=require('node:assert/strict')
const env={SUPABASE_URL:'https://db',SUPABASE_ANON_KEY:'mock',SUPABASE_SERVICE_ROLE_KEY:'mock'}
let handler,digest,pin
global.Deno={serve:f=>handler=f,env:{get:k=>env[k]}}
require('node:vm').runInThisContext(require('esbuild').buildSync({entryPoints:['supabase/functions/verificar-celular/index.ts'],write:false}).outputFiles[0].text)
global.fetch=async(url,opts)=>{
 if(url.endsWith('/user'))return Response.json({id:'test'})
 if(url.endsWith('/moto_phone_code')){
  const data=JSON.parse(opts.body)
  assert(!data.code&&data.proof.length===64)
  if(data.operation==='send'){digest=data.proof;return Response.json({phone:'+51900000000'})}
  return Response.json({verified:digest===data.proof})
 }
 assert(url.endsWith('/Messages.json'))
 pin=JSON.parse(opts.body.get('ContentVariables'))['1']
 assert.match(pin,/^[0-9]{6}$/)
 return Response.json({sid:'mock'})
}
const call=async data=>handler(new Request('https://db',{method:'POST',headers:{origin:'https://app.motodriver.lat'},body:JSON.stringify(data)}))
;(async()=>{
 const send={action:'send',channel:'whatsapp'}
 assert.equal((await call(send)).status,400)
 Object.assign(env,{MD_TWILIO_SID:'AC'+'a'.repeat(32),MD_TWILIO_TOKEN:'test',MD_WA_FROM:'+51900000001',MD_WA_TEMPLATE:'test',MD_OTP_ENABLED:'yes',MD_OTP_SECRET:'a'.repeat(32)})
 const {id,sent}=await (await call(send)).json()
 assert(sent&&id)
 assert((await (await call({action:'check',id,code:pin})).json()).verified)
 console.log('Phone provider off and mocked delivery OK')
})()
