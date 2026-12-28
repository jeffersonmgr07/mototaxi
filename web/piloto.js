// Publishable browser credential only. RLS and the server allowlist govern access.
const url='https://efoymqtsceiouueiezxa.supabase.co', apikey='sb_publishable_P96cZewSRxDw_L03wEE13g_yp4Jy8AS'
const el=id=>document.getElementById(id)
let token='', trip=null, busy=false
const money=n=>(n/100).toLocaleString('es-PE',{style:'currency',currency:'PEN'})
async function api(path,body){
 const headers={apikey,'Content-Type':'application/json'}
 if(token) headers.Authorization='Bearer '+token
 const response=await fetch(url+path,{method:body?'POST':'GET',headers,body:JSON.stringify(body),cache:'no-store',signal:AbortSignal.timeout?.(15000)})
 const data=await response.json().catch(()=>null)
 if(!response.ok){
  if(response.status===401 && token) reset()
  if(data?.message==='Pruebas cerradas') throw Error('Cuenta registrada. Falta habilitarla para la prueba cerrada.')
  if(response.status===429) throw Error('Demasiados intentos. Espera antes de volver a probar.')
  if(path.startsWith('/auth')) throw Error('No se pudo validar la solicitud. Revisa el número o el código.')
  throw Error('Acción no disponible. Actualiza el estado y revisa los datos.')
 }
 return data
}
function reset(){
 token=''; trip=null
 el('login').hidden=el('try').hidden=false;step(false); el('account').hidden=el('panel').hidden=true
 for(const id of ['pin','route','name','msg','available','held']) el(id).textContent=''
 document.querySelectorAll('input').forEach(i=>i.value='')
}
async function run(task){
 if(busy)return
 busy=true
 el('msg').textContent='Conectando…'
 document.querySelectorAll('button').forEach(b=>b.disabled=true)
 try{el('msg').textContent=await task()||''}
 catch(e){el('msg').textContent=e.name==='Error'?e.message:'Sin respuesta. Comprueba el estado antes de repetir la operación.'}
 finally{busy=false;document.querySelectorAll('button').forEach(b=>b.disabled=false)}
}
const labels={requested:'Buscando conductor',accepted:'Viaje aceptado',arrived:'Conductor en el punto de recojo',started:'En camino',completed:'Viaje terminado',cancelled:'Viaje cancelado'}
async function update(action='view',a='',b='',id=trip){
 const s=await api('/rest/v1/rpc/mototaxi',{action,trip:id,a,b})
 if(s.error)return s.error+'. Intentos restantes: '+s.remaining
 if(action==='apply')return update()
 trip=s.ride
 const open=trip&&!['cancelled','completed'].includes(s.status)
 el('panel').hidden=false
 el('active').hidden=!trip
 el('status').textContent=labels[s.status]||''
 el('route').textContent=trip?s.pickup+' → '+s.destination+' · '+money(s.fare):''
 el('pin').textContent=s.pin?'PIN '+s.pin:''
 el('share').hidden=s.status!=='requested'
 el('code').value=trip||''
 el('check').hidden=s.passenger||s.status!=='arrived'
 el('passcode').value=''
 const next={accepted:'arrive',arrived:'start',started:'finish'}
 document.querySelectorAll('[data-action]').forEach(btn=>{
  btn.hidden=btn.dataset.action==='cancel'?(!open||s.status==='started'):s.passenger||btn.dataset.action!==next[s.status]
 })
 el('request').hidden=el('driver').hidden=!!open
 el('balance').hidden=s.application!=='approved'
 el('available').textContent=money(s.available)
 el('held').textContent='Promocional '+money(s.promo)+' · Retenido '+money(s.held)
 el('apply').hidden=!!s.application
 el('accept').hidden=s.application!=='approved'
 el('application').textContent=({submitted:'En revisión. Bono pendiente de aprobación.',approved:'Conductor de prueba aprobado.',suspended:'Cuenta suspendida.',rejected:'Solicitud rechazada.'})[s.application]||'Requiere aprobación del operador.'
}
const native=location.hostname==='appassets.androidplatform.net'
let driving=false,waiting=false,again=0,phone=''
function role(driver){
 driving=driver
 el('passenger').setAttribute('aria-pressed',String(!driver))
 el('driverTab').setAttribute('aria-pressed',String(driver))
 el('intro').textContent=driver?'Sal a conducir':'¿A dónde vamos?'
 el('demo').textContent=driver?'Probar como conductor →':'Probar como pasajero →'
 el('demo').href='./demo.html#'+(driver?'driver':'passenger')
}
el('passenger').onclick=()=>role(false)
el('driverTab').onclick=()=>role(true)
role(new URLSearchParams(location.search).get('role')==='driver')
if(native){el('footer').hidden=true;el('tabs').style.display='none'}
function step(sent){
 waiting=sent
 el('challenge').hidden=el('otp').disabled=el('change').hidden=!sent
 el('cell').disabled=el('number').hidden=sent
 el('otp').required=sent
 el('otp').value=''
 el('hint').textContent=sent?'Ingresa los 6 dígitos enviados al celular terminado en '+phone.slice(-3)+'.':'Ingresa o crea tu cuenta con tu celular.'
 el('send').textContent=sent?'Verificar código':'Recibir código por SMS'
}
el('change').onclick=()=>{step(false);el('msg').textContent=''}
el('auth').onsubmit=e=>{
 e.preventDefault()
 run(async()=>{
  if(!waiting){
   if(Date.now()<again)return 'Espera '+Math.ceil((again-Date.now())/1000)+' segundos para reenviar.'
   phone='+51'+el('cell').value
   const settings=await api('/auth/v1/settings')
   if(!settings?.external?.phone)return 'El SMS aún no está habilitado. Puedes explorar la demo sin registrarte.'
   again=Date.now()+60000
   await api('/auth/v1/otp',{phone,create_user:true,channel:'sms'})
   step(true);el('otp').focus();return
  }
  const data=await api('/auth/v1/verify',{phone,token:el('otp').value,type:'sms'})
  if(!data?.access_token||!data.user?.phone_confirmed_at)throw Error('Falta confirmar el celular.')
  token=data.access_token
  el('login').hidden=el('try').hidden=true;el('account').hidden=false
  el('driver').open=driving
  const [profile]=await api('/rest/v1/profiles?select=display_name')
  el('name').textContent=profile.display_name
  return update()
 })
}
el('logout').onclick=e=>{e.preventDefault();run(async()=>{try{await api('/auth/v1/logout?scope=local',{})}finally{reset()}})}
el('refresh').onclick=()=>run(()=>update())
for(const [form,task] of Object.entries({
 routeForm:()=>update('request',el('pickup').value,el('destination').value,null),
 apply:()=>update('apply',el('plate').value),
 accept:()=>update('accept','','',el('ride').value.trim())
}))el(form).onsubmit=e=>{e.preventDefault();run(task)}
document.querySelectorAll('[data-action]').forEach(btn=>btn.onclick=()=>run(()=>update(btn.dataset.action,el('passcode').value)))
if(!native && 'serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js').catch(()=>{})
