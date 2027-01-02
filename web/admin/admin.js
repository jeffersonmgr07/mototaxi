import {reports} from './reports.js'
import {business} from './business.js'
import {directory} from './people.js'
import {auth,checked,url,request,callback} from '../session.js'
import {operations} from '../care.js'
import {territory} from '../territory.js'
import {fleet} from '../fleet.js'
import {moto} from '../market.js'

const $=id=>document.getElementById(id)
let closing=false,factorId,notice
function clear(){
 closing=true
 document.body.replaceChildren()
 for(const k of Object.keys(sessionStorage))if(k.startsWith('md-console-'))sessionStorage.removeItem(k)
 location.replace('/admin/')
}
window.addEventListener('adminDenied',()=>{if(!closing){sessionStorage.setItem('console-denied','1');clear()}})
window.addEventListener('pageshow',e=>{if(e.persisted)location.reload()})
auth.onAuthStateChange(event=>{if(event==='SIGNED_OUT'&&!closing)clear()})
$('exit').onclick=$('logout').onclick=async()=>{
 closing=true
 document.body.replaceChildren()
 try{await Promise.race([auth.signOut({scope:'local'}),new Promise(r=>setTimeout(r,4000))])}finally{clear()}
}
async function run(task){
 try{const result=await task();if(typeof result==='string')message(result)}
 catch(e){if(!closing)message(e.message||'No se pudo completar la operación.')}
}
function message(text){
 clearTimeout(notice);$('msg').hidden=false;$('msg').textContent=text
 notice=setTimeout(()=>$('msg').hidden=true,6000)
}
$('google').onclick=()=>run(async()=>{
 sessionStorage.setItem('md-console-return',String(Date.now()+600000))
 checked(await auth.signInWithOAuth({provider:'google',options:{redirectTo:callback,queryParams:{prompt:'select_account'}}}))
})
$('link').onclick=()=>run(async()=>{
 $('link').disabled=true
 try{
  const factor=checked(await auth.mfa.enroll({factorType:'totp',issuer:'MotoDriver'}))
  factorId=factor.id
  $('qr').src=factor.totp.qr_code
  $('hint').textContent='Escanea el QR con tu autenticador e ingresa el código.'
  $('link').hidden=true;$('qr').hidden=$('verify').hidden=false
 }finally{$('link').disabled=false}
})
$('verify').onsubmit=e=>{
 e.preventDefault()
 run(async()=>{
  const field=$('code'),code=field.value
  if(field.disabled)return
  field.value='';field.disabled=true
  try{checked(await auth.mfa.challengeAndVerify({factorId,code}))}
  catch{throw Error('No se verificó el código. Prueba con uno nuevo.')}
  finally{field.disabled=false}
  $('verify').hidden=true;$('qr').removeAttribute('src')
  await access()
 })
}
async function access(){
 const {staff,admin}=await request('/rest/v1/rpc/moto_console_access',{})
 if(!staff){$('hint').textContent='Esta cuenta no tiene acceso a administración.';return}
 if(!admin){
  const factor=checked(await auth.mfa.listFactors()).totp[0]
  $('hint').textContent=factor?'Ingresa el código de tu autenticador.':'Vincula un autenticador para proteger tu acceso.'
  if(factor){factorId=factor.id;$('verify').hidden=false}else $('link').hidden=false
  return
 }
 $('gate').hidden=true;$('desk').hidden=false
 fleet(request,run);territory(request,run)
 directory(request,url);business(request);reports(request)
 request('/rest/v1/rpc/moto_record_open',{}).catch(()=>{if(!closing)message('No se pudo registrar la apertura de la consola.')})
 monitor()
}
run(async()=>{
 try{
  checked(await auth.initialize())
  sessionStorage.removeItem('md-console-return')
  if(!checked(await auth.getSession()).session){
   $('hint').textContent=sessionStorage.getItem('console-denied')?'Acceso interrumpido. Comprueba que usas la cuenta administradora.':'Acceso exclusivo para administradores de MotoDriver.'
   sessionStorage.removeItem('console-denied')
   $('google').hidden=false;return
  }
  $('exit').hidden=false
  await access()
 }catch(e){if(!closing){$('hint').textContent='No se pudo verificar tu acceso. Vuelve a ingresar.';$('exit').hidden=false}throw e}
})

const states={
 all:['Todas','gris','#174237'],available:['Disponible','verde','#39753d'],accepted:['En camino','azul','#2066ae'],
 arrived:['En recojo','amarillo','#aa6600'],started:['En viaje','morado','#7240ac'],
 stale:['Sin señal','naranja','#be5324'],offline:['Desconectada','gris','#626e73'],disabled:['Inhabilitada','gris','#aa3344']
}
function monitor(){
 const map=L.map('map').setView([-12.23,-76.86],14)
 L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{maxZoom:19,attribution:'© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'}).addTo(map)
 new ResizeObserver(()=>map.invalidateSize()).observe($('map'))
 let units=[],filter='all',busy=false,initial=true,received=0,active='',expired='',failed=false
 const markers=new Map(),buttons={}
 for(const [key,[label,,color]] of Object.entries(states)){
  const b=document.createElement('button')
  b.style.setProperty('--tone',color);b.append(document.createElement('b'),label)
  b.onclick=()=>{filter=key;draw();fit()}
  buttons[key]=b;$('stats').append(b)
 }
 function fit(){
  if(markers.size)map.fitBounds([...markers.values()].map(m=>m.getLatLng()),{padding:[65,65],maxZoom:16})
 }
 $('fit').onclick=()=>{filter='all';$('search').value='';draw();fit()}
 $('search').oninput=()=>{draw();fit()}
 function elapsed(){return (Date.now()-received)/1000}
 function fresh(u){return Number.isFinite(u.lat)&&Number.isFinite(u.lon)&&u.remaining>elapsed()&&!document.hidden}
 function draw(){
  const list=units.map(u=>({...u,state:u.state==='available'&&!fresh(u)?'stale':u.state}))
  for(const [key,b] of Object.entries(buttons)){
   b.firstChild.textContent=key==='all'?list.length:list.filter(u=>u.state===key).length
   b.setAttribute('aria-pressed',key===filter)
  }
  const match=list.filter(u=>(filter==='all'||u.state===filter)&&[u.plate,u.model].join(' ').toLowerCase().includes($('search').value.trim().toLowerCase()))
  const shown=match.filter(fresh),offsets=new Map()
  for(const [plate,m] of markers)if(!shown.some(u=>u.plate===plate)){m.remove();markers.delete(plate)}
  const pos=$('rows').scrollTop
  $('rows').replaceChildren()
  for(const u of match){
   const [label,color,tone]=states[u.state],b=document.createElement('button')
   const line=document.createElement('strong'),sub=document.createElement('small'),status=document.createElement('span')
   line.textContent=u.plate;status.textContent=label;status.style.color=tone
   sub.textContent=[u.model,u.seats+' plazas',fresh(u)?'GPS hace '+Math.floor(u.age+elapsed())+' s':'Sin posición reciente'].join(' · ')
   b.append(line,status,sub);$('rows').append(b)
   b.setAttribute('aria-pressed',u.plate===active)
   if(!fresh(u)){b.setAttribute('aria-pressed',false);b.disabled=true;continue}
   const point=[u.lat,u.lon],key=point.join(','),slot=offsets.get(key)||0
   offsets.set(key,slot+1)
   const tag=document.createElement('div'),plate=document.createElement('b')
   tag.innerHTML=moto(color);plate.textContent=u.plate;plate.style.background=tone;tag.append(plate)
   const icon=L.divIcon({className:'unit',html:tag,iconSize:[74,62],iconAnchor:[37-(slot%2?1:-1)*Math.ceil(slot/2)*78,30]})
   let m=markers.get(u.plate)
   if(!m){
    m=L.marker(point,{icon,title:u.plate,riseOnHover:true}).addTo(map)
    markers.set(u.plate,m)
    m.on('click',()=>{active=u.plate;draw();$('rows').querySelector('[aria-pressed=true]')?.scrollIntoView({block:'nearest'})})
   }else m.setLatLng(point).setIcon(icon)
   m.setZIndexOffset(active===u.plate?1000:0)
   b.onclick=()=>{active=u.plate;map.setView(point,Math.max(map.getZoom(),16));draw()}
  }
  $('rows').scrollTop=pos
  if(!match.length)$('rows').textContent=received?'Sin coincidencias':'Esperando datos…'
  $('note').textContent=failed?'Sin conexión · Última consulta disponible':shown.length?shown.length+' en el mapa · Las ubicaciones disponibles son aproximadas':'Sin posiciones recientes para mostrar'
  if(initial&&shown.length){initial=false;fit()}
  expired=units.filter(fresh).map(u=>u.plate).join(',')
 }
 async function poll(){
  if(busy||closing||document.hidden)return
  busy=true
  const start=Date.now()
  try{
   const data=await request('/rest/v1/rpc/moto_fleet_map',{})
   if(closing||document.hidden)return
   received=start;units=data.units;failed=false
   $('stamp').textContent='Actualizado a las '+new Date(data.at).toLocaleTimeString('es-PE',{timeZone:'America/Lima'})+' · Cada 5 s'
  }catch{if(closing)return;failed=true;$('stamp').textContent='Actualización interrumpida · Reintentando…'}
  finally{busy=false}
  if(!$('monitor').hidden)draw()
 }
 document.addEventListener('visibilitychange',()=>{if(!closing){if(document.hidden){units=[];received=0}draw();if(!document.hidden)poll()}})
 setInterval(poll,5000)
 setInterval(()=>{if(!closing&&!document.hidden&&expired!==units.filter(fresh).map(u=>u.plate).join(','))draw()},1000)
 $('auditTab').onclick=$('financeTab').onclick=$('businessTab').onclick=$('directory').onclick=$('ops').onclick=$('geo').onclick=$('live').onclick=e=>{
  const tab=e.currentTarget.id
  const titles={live:'Mapa de flota',geo:'Zonas y tarifas',directory:'Conductores y pasajeros',financeTab:'Finanzas',businessTab:'Configuración comercial',auditTab:'Auditoría y reportes',ops:'Operaciones'}
  $('heading').textContent=titles[tab]
  for(const [key,id] of Object.entries({live:'monitor',geo:'zones',directory:'people',financeTab:'finance',businessTab:'business',auditTab:'auditPanel',ops:'review'})){
   $(key).setAttribute('aria-pressed',key===tab)
   $(id).hidden=key!==tab
  }
  $('stamp').hidden=tab!=='live'
  if(tab==='live'){map.invalidateSize();draw();poll()}
  $('people').dispatchEvent(new Event(tab==='directory'?'showDirectory':'hideDirectory'))
  document.dispatchEvent(new CustomEvent('businessNav',{detail:tab}))
  if(tab==='geo')$('zones').dispatchEvent(new Event('openEditor'))
  if(tab==='ops')operations((op,data={})=>request('/rest/v1/rpc/moto_market',{op,data}),request,url)
 }
 poll()
}
