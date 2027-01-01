import {profileMode as showProfile} from './ui.js'
import {safety,vehicle,operations} from './care.js'
import {workspace} from './driver.js'
import {market,moto} from './market.js'
import {fleet} from './fleet.js'
import {territory} from './territory.js'
import {community} from './service.js'
import {city,address} from './city.js'
import {steps} from './steps.js'
import {auth,checked,callback,options,native,settings,call,bindProfile,renderAccount,doLogin} from './session.js'
// Publishable browser credential only. RLS and the server allowlist govern access.
const url='https://efoymqtsceiouueiezxa.supabase.co', apikey='sb_publishable_P96cZewSRxDw_L03wEE13g_yp4Jy8AS'
const el=id=>document.getElementById(id)
const fixed=native?window.Vault.role():''
document.body.dataset.app=fixed
document.body.dataset.screen='login'
let recovery=0
window.addEventListener('offline',()=>{clearTimeout(recovery);el('msg').textContent='Sin conexión'})
window.addEventListener('online',()=>{el('msg').textContent='Reconectando…'})
let syncCity=()=>{},userId=''
let token='', trip=null, busy=false
const money=n=>(n/100).toLocaleString('es-PE',{style:'currency',currency:'PEN'})
async function api(path,body){
 const headers={apikey,'Content-Type':'application/json'}
 if(token) headers.Authorization='Bearer '+checked(await auth.getSession()).session?.access_token
 const file=body instanceof File
 if(file)headers['Content-Type']=body.type
 const response=await fetch(url+path,{method:body?'POST':'GET',headers,body:file?body:JSON.stringify(body),cache:'no-store',signal:AbortSignal.timeout?.(15000)})
 const data=await response.json().catch(()=>null)
 if(!response.ok){
  if(data?.message==='Sesión reemplazada'&&fixed==='driver'){reset();auth.signOut({scope:'local'});throw Error(data.message)}
  if(response.status===401 && token) reset()
  if(data?.message==='Pruebas cerradas') throw Error('Cuenta registrada. Falta habilitarla para la prueba cerrada.')
  if(response.status===429) throw Error('Demasiados intentos. Espera antes de volver a probar.')
  if(['Punto fuera de cobertura','Vehículo sin permiso para esta zona','Vehículo sin capacidad o autorización','Falta verificar el vehículo','Capacidad excedida'].includes(data?.message))throw Error(data.message)
  if(path.endsWith('moto_market')){
   if(data?.code==='23505')throw Error('Ya hay una búsqueda o un viaje activo.')
   if(data?.code==='P0001')throw Error(data.message)
   throw Error('Comprueba el acceso al piloto y la habilitación de tu vehículo.')
  }
  if(path.startsWith('/auth')) throw Error('No se pudo validar la solicitud. Revisa el número o el código.')
  throw Error('Acción no disponible. Actualiza el estado y revisa los datos.')
 }
 if(el('msg').textContent==='Reconectando…'){
  el('msg').textContent='Conexión restablecida'
  recovery=setTimeout(()=>{if(el('msg').textContent==='Conexión restablecida')el('msg').textContent=''},2800)
 }
 return data
}
function backHome(){
 if(!el('active').hidden)return
 if(driving)account('driver')
 else el('map').dispatchEvent(new Event('finished'))
}
const rpc=(op,data={})=>api('/rest/v1/rpc/moto_market',{op,data})
const loadSafety=safety(rpc,()=>userId,fixed==='driver')
const social=community(api,run,backHome,moto),dispatch=fleet(api,run)
let watch=null
const exchange=market(api,run,()=>update(),async ride=>{
 const session=checked(await auth.getSession()).session
 return !!session&&window.Vault.startGps(ride,session.access_token,apikey)
},async driver=>{
 if(!window.Vault?.listen||document.hidden)return
 const session=checked(await auth.getSession()).session
 if(session&&driver===(fixed==='driver'))window.Vault.listen(session.access_token,apikey)
})
function reset(){
 document.body.classList.add('signedOut','accountView')
 document.querySelectorAll('dialog[open]').forEach(d=>d.close())
 document.body.classList.remove('driverHome','booking','inRide')
 document.body.dataset.screen='login'
 exchange.reset()
 clearInterval(watch);social.reset();el('ratings').replaceChildren()
 el('profileRead').replaceChildren();el('payInfo').replaceChildren();el('avatar').removeAttribute('src');el('lessons').replaceChildren()
 token='';userId=''; trip=null;el('carePanel').replaceChildren();el('emergency').replaceChildren();el('vehicleCard').replaceChildren()
 el('login').hidden=el('try').hidden=false;step(false); el('account').hidden=el('panel').hidden=true;el('queue').replaceChildren();el('fields').replaceChildren()
 for(const id of ['pin','route','name','msg','available','held']) el(id).textContent=''
 document.querySelectorAll('input').forEach(i=>i.value='')
}
async function run(task){
 if(busy)return
 busy=true
 el('msg').textContent=navigator.onLine?'Procesando…':'Sin conexión'
 document.querySelectorAll('button:not(:disabled)').forEach(b=>{b.dataset.busy='1';b.disabled=true})
 try{el('msg').textContent=await task()||''}
 catch(e){el('msg').textContent=e.name==='Error'?e.message:'Sin respuesta. Comprueba el estado antes de repetir la operación.'}
 finally{busy=false;document.querySelectorAll('button[data-busy]').forEach(b=>{b.disabled=false;delete b.dataset.busy})}
}
const labels={requested:'Buscando conductor',accepted:'Viaje aceptado',arrived:'Conductor en el punto de recojo',started:'En camino',completed:'Viaje terminado',cancelled:'Viaje cancelado'}
async function update(action='view',a='',b='',id=trip){
 const s=action==='request'?await dispatch('book',{pickup:a,destination:b,riders:Number(el('count').value)}):await dispatch('state',{action,trip:id,a,b})
 if(s.error)return s.error+'. Intentos restantes: '+s.remaining
 if(action==='apply'||action==='cancel'||action==='finish')return update('view','','',null)
 if(fixed&&s.ride&&!!s.passenger!==(fixed==='passenger')){
  s.ride=null;s.status='';s.pin='';s.pickup=s.destination=''
 }
 const prior=trip&&!el('active').hidden
 trip=s.ride
 const open=trip&&!['cancelled','completed'].includes(s.status)
 clearInterval(watch)
 social.clear()
 if(open)watch=setInterval(async()=>{
  if(document.hidden||busy)return
  const previous=trip
  try{
   const latest=await api('/rest/v1/rpc/mototaxi',{action:'view',trip:null,a:'',b:''})
   if(busy||previous!==trip||!token)return
   if(latest.status!==s.status||latest.ride!==trip){social.clear();await update()}

  }catch{social.clear()}
 },12000)
 el('panel').hidden=false
 el('active').hidden=!open
 el('status').textContent=labels[s.status]||''
 el('route').textContent=trip?(s.riders||1)+(s.riders>1?' pasajeros · ':' pasajero · ')+address(s.pickup)+' → '+address(s.destination)+' · '+money(s.fare):''
 el('pin').textContent=''
 el('share').hidden=s.status!=='requested'
 el('code').value=trip||''
 el('check').hidden=true
 el('passcode').value=''
 const next={accepted:'arrive',arrived:'start',started:'finish'}
 document.querySelectorAll('[data-action]').forEach(btn=>{
  btn.hidden=btn.dataset.action==='cancel'?(!open||s.status==='started'||(s.passenger&&s.status!=='requested')):s.passenger||btn.dataset.action!==next[s.status]
 })
 el('request').hidden=el('driver').hidden=!!open
 el('panel').dataset.enabled=String(s.application==='approved')
 if(s.application==='approved')el('onboard').hidden=true
 el('balance').hidden=!!open||s.application!=='approved'
 el('available').textContent=money(s.available)
 el('held').hidden=!(s.held>0);el('held').textContent=s.held>0?'Retenido '+money(s.held):''
 el('apply').hidden=true
 el('accept').hidden=s.application!=='approved'
 el('application').textContent=({submitted:'En revisión. Bono pendiente de aprobación.',approved:'Conductor aprobado.',suspended:'Cuenta suspendida.',rejected:'Solicitud rechazada.'})[s.application]||'Requiere aprobación del operador.'
 if(fixed==='driver'&&['driver','trip'].includes(document.body.dataset.screen))account(open?'trip':'driver')
 document.body.classList.toggle('inRide',!!open&&s.status!=='requested')
 if(open&&s.status!=='requested'&&document.body.dataset.screen!=='trip')account('trip')
 if(!open&&prior&&['completed','cancelled'].includes(s.status)){el('live').hidden=true;backHome()}
 if(open)el('ratings').replaceChildren();else await social.pending().catch(()=>{el('ratings').textContent='Actualiza para ver calificaciones pendientes.'})
}

let driving=false,waiting=false,again=0,phone=''
function role(driver){
 if(fixed)driver=fixed==='driver'
 el('wallet').hidden=!driver
 driving=driver
 if(!native)sessionStorage.setItem('mode',driver?'driver':'passenger')
 el('passenger').setAttribute('aria-pressed',String(!driver))
 el('driverTab').setAttribute('aria-pressed',String(driver))
 el('intro').textContent=el('signButton').value==='register'?'Crea tu cuenta':'Inicia sesión'
 el('hint').textContent=driver?'Accede a tu cuenta de conductor.':'Ingresa para continuar con tu viaje.'
}
el('passenger').onclick=()=>role(false)
el('driverTab').onclick=()=>role(true)
role(new URLSearchParams(location.search).get('role')==='driver'||(!native&&sessionStorage.getItem('mode')==='driver'))
el('fields').addEventListener('ready',()=>steps(el('fields')))
async function orderRoute(a,b,n){
 if(fixed==='driver')return
 sessionStorage.setItem('returnToOrder','1')
 if(!el('consent').checked||!el('mobile').value){
  account('personal')
  return 'Completa tu perfil una sola vez para solicitar el viaje.'
 }
 if(el('panel').hidden){
  account('access')
  el('accessRoute').textContent=address(a)+' → '+address(b)
  return
 }
 account('market')
 el('proposal').hidden=true
 if(!el('active').hidden)return
 const pending=await api('/rest/v1/rpc/moto_market',{op:'mine',data:{}})
 sessionStorage.removeItem('returnToOrder')
 if(pending.id){exchange.start();return 'Ya tienes una búsqueda. Puedes continuarla o cancelarla.'}
 await exchange.plan(a,b,n)
}
el('returnPlan').onclick=()=>el('goMap').onclick?.()
el('retryAccess').onclick=()=>run(openAccount)
const driverPage=workspace(api,run,()=>update(),money,address,labels,()=>userId,backHome)
function account(view){
 if(fixed==='driver'&&view==='market')view='driver'
 if(fixed==='passenger'&&['driver','academy','history','earnings'].includes(view))return
 if(view==='passengerHistory'||view==='history'||view==='earnings'||view==='topUp')return driverPage(view)
 if(view==='driver'&&token&&!el('active').hidden)view='trip'
 document.body.classList.toggle('driverHome',!!token&&view==='driver'&&!el('panel').hidden&&el('panel').dataset.enabled==='true')
 if(view!=='market')document.body.classList.remove('booking')
 if(view==='academy')el('academy').open=true
 if(view==='market'&&token&&el('panel').hidden)view='access'
 el('accessInfo').hidden=view!=='access'
 document.body.dataset.screen=view
 document.body.classList.add('accountView')
 const isDriver=native?window.Vault.role()==='driver':view==='driver'||(driving&&['personal','security','academy','trip'].includes(view))
 role(isDriver)
 el('onboard').hidden=!isDriver||!el('consent').checked||el('panel').dataset.enabled==='true'
 el('driver').open=isDriver
 if(view==='security'&&token){loadSafety();el('security').open=true}
 if(view==='review'&&!el('review').hidden)operations(rpc,api,url)
 if(view==='personal'&&token)profileMode()
 if(view==='personal'&&isDriver&&token)vehicle(rpc,api,()=>userId,moto).catch(()=>el('vehicleCard').textContent='Unidad no disponible. Vuelve a abrir tu perfil.')
 if(view==='personal'||view==='security')el(view).open=true
 window.scrollTo(0,0)
 if(document.body.classList.contains('driverHome')||view==='market'||view==='trip')return
 if(view==='academy')return el('academy').scrollIntoView()
 if(token){
  const target=view==='review'?'review':view==='market'?'panel':view==='personal'?'personal':view==='driver'&&el('active').hidden&&el('panel').dataset.enabled==='true'?'checkOffers':view==='driver'&&!el('onboard').hidden?'onboard':view==='security'?'security':!el('active').hidden?'active':'name'
  el(target).scrollIntoView({block:['personal','review','security'].includes(target)?'start':'center'})
 }
}
try{
 syncCity=city({account,native,rpc,icon:moto,quote:territory(api,run),
 history:async()=>(await api('/rest/v1/rpc/moto_my_trips',{})).map(t=>({...t,state:labels[t.status]})),
 plan:data=>dispatch('plan',data),
 request:(a,b,n)=>run(()=>orderRoute(a,b,n))})
}catch{account('login');el('goMap').hidden=true}
if(location.search.includes('error=')||location.hash.includes('error=')||driving)account(driving?'driver':'login')

if(native){el('footer').hidden=true;el('tabs').style.display='none'}
function step(sent){
 waiting=sent
 el('challenge').hidden=el('otp').disabled=el('change').hidden=!sent
 el('cell').disabled=el('number').hidden=sent
 el('otp').required=sent
 el('otp').value=''
 if(options.sms)el('hint').textContent=sent?'Ingresa los 6 dígitos enviados al celular terminado en '+phone.slice(-3)+'.':'Ingresa o crea tu cuenta con tu celular.'
 el('send').textContent=sent?'Verificar código':'Recibir código por SMS'
}
el('change').onclick=()=>{step(false);el('msg').textContent=''}
window.addEventListener('dispatchOpen',()=>{
 if(!token||el('panel').hidden)return
 for(const d of document.querySelectorAll('dialog[open]'))d.close()
 if(!el('active').hidden)account('trip')
 else if(fixed==='driver')account('driver')
 else if(!el('board').hidden)account('market')
})
el('sectionMenu').onclick=()=>el('menu').click()
function profileMode(){showProfile(driving,rpc,moto,verifyPhone)}
async function verifyPhone(dialog,add){
 const d=dialog('Verificar celular')
 const status=add(d,'p','Consultando métodos disponibles…')
 d.showModal()
 const call=body=>api('/functions/v1/verificar-celular',body)
 const state=el('verified').textContent
 if(state==='Sin verificar'){
  const review=add(d,'button','Solicitar revisión administrativa','alt')
  review.onclick=async()=>{
   review.disabled=true
   try{
    if(!await api('/rest/v1/rpc/moto_request_phone_review',{}))throw Error()
    if(d.open){el('verified').textContent='En revisión';d.close();profileMode()}
   }catch{status.textContent='Revisa el estado de tu número e inténtalo de nuevo.';review.disabled=false}
  }
 }
 try{
  const channels=await call({action:'options'})
  status.textContent=state==='En revisión'?'Tu solicitud está en revisión.':state==='Observado'?'Revisa el número en Editar datos o consulta con administración.':'Puedes solicitar la revisión de tu número a administración.'
  if(channels.manual)add(d,'a','Solicitar revisión por WhatsApp').href='https://wa.me/'+channels.manual
  for(const channel of channels.available){
   const send=add(d,'button',channel==='sms'?'Enviar por SMS':'Enviar por WhatsApp')
   send.onclick=async()=>{
    send.disabled=true
    try{
     const result=await call({action:'send',channel})
     if(!result.sent)throw Error()
     d.querySelector('form')?.remove()
     status.textContent='Ingresa el código de seis dígitos. Vence en cinco minutos.'
     const form=add(d,'form'),code=add(form,'input')
     code.inputMode='numeric';code.autocomplete='one-time-code';code.pattern='[0-9]{6}';code.required=true;code.maxLength=6
     const check=add(form,'button','Verificar')
     form.onsubmit=async e=>{
      e.preventDefault();check.disabled=true
      try{
       const r=await call({action:'check',code:code.value,id:result.id})
       if(!r.verified)throw Error()
       if(d.open){el('verified').textContent='Verificado';d.close();profileMode()}
      }catch{status.textContent='Código incorrecto o vencido. Revisa el número e intenta nuevamente.'}
      finally{check.disabled=false}
     }
     code.focus()
    }catch{status.textContent='No se pudo enviar. Espera un minuto antes de reintentar.'}
    setTimeout(()=>send.disabled=false,60000)
   }
  }
 }catch{status.textContent='No se pudo consultar la verificación. Puedes solicitar revisión administrativa.'}
}
async function single(op){
 if(!token)return false
 const id=userId
 const result=await api('/rest/v1/rpc/moto_market',{op,data:{}})
 if(id!==userId)return false
 if(result.allowed!==false)return true
 for(const d of document.querySelectorAll('dialog[open]'))d.close()
 reset();await auth.signOut({scope:'local'});account('login')
 el('msg').textContent='Se inició sesión en otro dispositivo.'
 return false
}
const verify=()=>{if(token&&!document.hidden)single('current').catch(()=>{})}
setInterval(verify,15000)
document.addEventListener('visibilitychange',verify)
async function openAccount(){
 document.body.classList.add('restoring')
 try{await restoreAccount()}finally{document.body.classList.remove('restoring')}
}
async function restoreAccount(){
 const session=checked(await auth.getSession()).session
 el('loading').hidden=true
 if(!session){reset();syncCity('');return}
 token=session.access_token
 document.body.classList.remove('signedOut')
 el('login').hidden=el('try').hidden=true;el('count').value=1
 el('account').hidden=false
 el('driver').open=driving
 el('panel').hidden=true
 userId=session.user.id
 if(!await single('login'))return
 const tester=await renderAccount(driving)
 profileMode()
 loadSafety()
 if(!el('review').hidden)operations(rpc,api,url)
 if(tester){await update()
  if(fixed==='driver'&&el('panel').dataset.enabled==='true'){
   const login=await api('/rest/v1/rpc/moto_market',{op:'driver_login',data:{}})
   if(login.allowed===false){reset();await auth.signOut({scope:'local'});return}
  }
  exchange.start()
  if(fixed==='driver'&&el('active').hidden&&el('panel').dataset.enabled==='true')await driverPage.welcome().catch(()=>{})
 }
 if(!tester)el('active').hidden=true
 const route=syncCity(userId)
 if(route&&sessionStorage.getItem('returnToOrder')&&!driving&&el('newPassword').hidden)return orderRoute(...route)
 if(!driving&&tester&&el('newPassword').hidden&&el('active').hidden&&document.body.dataset.screen==='login'){
  const pending=await api('/rest/v1/rpc/moto_market',{op:'mine',data:{}})
  if(pending.id){account('market');exchange.start();return}
 }
 if(!driving&&!el('personal').open&&el('active').hidden&&el('newPassword').hidden&&['personal','login'].includes(document.body.dataset.screen))el('goMap').onclick?.()
 if(el('personal').open||!el('active').hidden||driving||!el('newPassword').hidden)account(!el('newPassword').hidden?'security':el('personal').open?'personal':driving?'driver':'trip')
}
const act=task=>run(task)
bindProfile(act,openAccount)
doLogin(act,openAccount)
el('refresh').onclick=()=>run(openAccount)
for(const [form,task] of Object.entries({
 routeForm:()=>update('request',el('pickup').value,el('destination').value,null),

 accept:()=>update('accept','','',el('ride').value.trim())
}))el(form).onsubmit=e=>{e.preventDefault();run(task)}
document.querySelectorAll('[data-action]').forEach(btn=>btn.onclick=()=>run(async()=>{
 if(btn.dataset.action==='start'){
  await api('/rest/v1/rpc/moto_market',{op:'depart',data:{ride:trip}})
  return update()
 }
 return update(btn.dataset.action)
}))
auth.onAuthStateChange((event,session)=>{
 if(event==='SIGNED_OUT'){reset();sessionStorage.removeItem('returnToOrder');sessionStorage.removeItem('city-draft');sessionStorage.removeItem('mode');location.replace(location.pathname)}
 if(event==='PASSWORD_RECOVERY'){el('newPassword').hidden=false;account('security')}
 if(session)token=session.access_token
})
document.body.classList.add('restoring')
run(async()=>{
 try{
  const init=await auth.initialize();if(init.error)account('login');checked(init)
  await openAccount()
  if(!token&&new URLSearchParams(location.search).has('code')){
   window.history.replaceState({},'',location.pathname)
   account('login')
   return 'No se pudo recuperar la sesión. Inicia y termina el acceso en la misma pestaña.'
  }
  if(location.search.includes('error=')||location.hash.includes('error='))return 'Acceso cancelado. Vuelve a intentarlo.'
 }catch(e){account('login');throw e}finally{
  document.body.classList.remove('restoring')
  el('loading').hidden=true
  if(el('account').hidden)el('login').hidden=false
 }
})
if(!native && 'serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js').catch(()=>{})

document.addEventListener('visibilitychange',()=>{if(document.hidden)social.clear()})
