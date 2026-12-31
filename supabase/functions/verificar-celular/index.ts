const env=(key:string)=>Deno.env.get(key)||''
const encode=(s:string)=>new TextEncoder().encode(s)
Deno.serve(async(req:Request)=>{
 const origin=req.headers.get('origin')||''
 if(!['https://appassets.androidplatform.net','https://app.motodriver.lat'].includes(origin))return new Response(null,{status:403})
 const headers={'Cache-Control':'no-store','Access-Control-Allow-Origin':origin,'Access-Control-Allow-Headers':'authorization,apikey,content-type','Access-Control-Allow-Methods':'POST, OPTIONS','Vary':'Origin'}
 const reply=(b:unknown={},status=200)=>Response.json(b,{headers,status})
 if(req.method==='OPTIONS')return new Response(null,{headers})
 if(req.method!=='POST')return reply({},405)
 try{
  const base=env('SUPABASE_URL'),service=env('SUPABASE_SERVICE_ROLE_KEY')
  const auth=await fetch(base+'/auth/v1/user',{headers:{apikey:env('SUPABASE_ANON_KEY'),authorization:req.headers.get('authorization')||''}})
  if(!auth.ok)return reply({},401)
  const {id:actor}=await auth.json()
  if(!actor)return reply({},401)
  const {action,channel,id,code}=await req.json()
  const sid=env('MD_TWILIO_SID'),token=env('MD_TWILIO_TOKEN'),secret=env('MD_OTP_SECRET')
  const manual=env('MD_REVIEW_WHATSAPP'),template=env('MD_WA_TEMPLATE')
  const available:string[]=[]
  if(env('MD_OTP_ENABLED')==='yes'&&secret.length>=32&&/^AC[a-f0-9]{32}$/i.test(sid)&&token){
   if(env('MD_SMS_FROM'))available.push('sms')
   if(env('MD_WA_FROM')&&template)available.push('whatsapp')
  }
  if(action==='options')return reply({available,manual:/^[1-9]\d{6,14}$/.test(manual)?manual:undefined})
  const send=action==='send'
  if(!available.length||(send?!available.includes(channel):action!=='check'||typeof code!=='string'||!/^\d{6}$/.test(code)||typeof id!=='string'||!/^[0-9a-f-]{36}$/.test(id)))return reply({},400)
  const challenge_id=send?crypto.randomUUID():id
  let pin=code
  if(send){
   let n
   do{n=crypto.getRandomValues(new Uint32Array(1))[0]}while(n>=4294000000)
   pin=String(n%1000000).padStart(6,'0')
  }
  const key=await crypto.subtle.importKey('raw',encode(secret),{name:'HMAC',hash:'SHA-256'},false,['sign'])
  const proof=Array.from(new Uint8Array(await crypto.subtle.sign('HMAC',key,encode([actor,challenge_id,pin].join('|')))),b=>b.toString(16).padStart(2,'0')).join('')
  const r=await fetch(base+'/rest/v1/rpc/moto_phone_code',{method:'POST',headers:{apikey:service,Authorization:'Bearer '+service,'Content-Type':'application/json'},body:JSON.stringify({actor,challenge_id,operation:action,via:send?channel:null,proof})})
  if(!r.ok)return reply({},400)
  const result=await r.json()
  if(!send)return reply({verified:result.verified===true})
  if(!result.phone)return reply({},429)
  const body=channel==='sms'?new URLSearchParams({From:env('MD_SMS_FROM'),To:result.phone,Body:'MotoDriver. Código de verificación '+pin+'. Vence en cinco minutos. No lo compartas.'}):new URLSearchParams({From:'whatsapp:'+env('MD_WA_FROM'),To:'whatsapp:'+result.phone,ContentSid:template,ContentVariables:JSON.stringify({'1':pin})})
  const sent=await fetch('https://api.twilio.com/2010-04-01/Accounts/'+sid+'/Messages.json',{method:'POST',headers:{Authorization:'Basic '+btoa(sid+':'+token)},body,redirect:'error',signal:AbortSignal.timeout(8000)})
  if(!sent.ok||!(await sent.json()).sid)return reply({},502)
  return reply({sent:true,id:challenge_id})
 }catch{return reply({},503)}
})
