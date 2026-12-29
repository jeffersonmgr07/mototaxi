// Mercado Pago sandbox only. Authenticate each call before looking up its order.
Deno.serve(async (req: Request) => {
 const origin=req.headers.get('origin')||''
 if(!['https://appassets.androidplatform.net','https://app.motodriver.lat'].includes(origin))return new Response(null,{status:403})
 const headers={'Access-Control-Allow-Origin':origin,'Access-Control-Allow-Headers':'authorization, apikey, content-type','Access-Control-Allow-Methods':'POST, OPTIONS','Cache-Control':'no-store','Vary':'Origin'}
 const send=(body:unknown,status=200)=>Response.json(body,{headers,status})
 if(req.method==='OPTIONS')return new Response(null,{headers})
 if(req.method!=='POST')return send({},405)
 const authorization=req.headers.get('Authorization')||''
 if(!authorization.startsWith('Bearer '))return send({},401)
 const base=Deno.env.get('SUPABASE_URL')!
 const auth={authorization,apikey:Deno.env.get('SUPABASE_ANON_KEY')!,'Content-Type':'application/json'}
 try{
  const user=await fetch(base+'/auth/v1/user',{headers:auth})
  if(!user.ok)return send({},401)
  const {id}=await user.json()
  if(!id)return send({},401)
  const token=Deno.env.get('MP_TEST_ACCESS_TOKEN')
  if(!token?.startsWith('TEST-'))return send({enabled:false})
  const {ref,cents}=await req.json()
  if(ref?!/^[a-f0-9-]{36}$/.test(ref):(!Number.isInteger(cents)||cents<1000||cents>50000))return send({},400)
  const rpc=await fetch(base+'/rest/v1/rpc/moto_market',{method:'POST',headers:auth,body:JSON.stringify(ref?{op:'pending',data:{ref}}:{op:'recharge',data:{cents}})})
  if(!rpc.ok)return send({},403)
  const order=await rpc.json()
  if(order.driver!==id||!order.id)return send({},403)
  const mp={'Authorization':'Bearer '+token,'Content-Type':'application/json'}
  const api='https://api.mercadopago.com'
  if(!ref){
   const pref=await fetch(api+'/checkout/preferences',{method:'POST',headers:mp,body:JSON.stringify({
    external_reference:order.id,items:[{title:'Moto Driver · Saldo de ensayo',quantity:1,currency_id:'PEN',unit_price:order.cents/100}]
   })})
   if(!pref.ok)return send({},502)
   const url=new URL((await pref.json()).sandbox_init_point)
   const key=url.searchParams.get('pref_id')
   if(url.origin!=='https://sandbox.mercadopago.com.pe'||url.pathname!=='/checkout/v1/redirect'||!key||!/^[a-zA-Z0-9_-]+$/.test(key))return send({},502)
   return send({url:url.origin+url.pathname+'?pref_id='+key,ref:order.id})
  }
  if(order.payment)return send({paid:true})
  const response=await fetch(api+'/v1/payments/search?external_reference='+encodeURIComponent(order.id),{headers:mp})
  if(!response.ok)return send({},502)
  const payment=(await response.json()).results?.find((p:any)=>p.external_reference===order.id&&p.status==='approved'&&p.live_mode===false&&p.currency_id==='PEN'&&p.transaction_amount===order.cents/100&&p.id)
  if(!payment)return send({paid:false})
  const key=Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
  const credit=await fetch(base+'/rest/v1/rpc/moto_credit_test',{method:'POST',headers:{apikey:key,Authorization:'Bearer '+key,'Content-Type':'application/json'},body:JSON.stringify({ref:order.id,paid:order.cents,payment_id:String(payment.id),who:id})})
  if(!credit.ok)return send({},502)
  return send({paid:(await credit.json())===true})
 }catch{return send({},502)}
})
