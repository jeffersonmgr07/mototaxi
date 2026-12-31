const code=location.hash.slice(1),box=document.getElementById('map'),label=document.getElementById('state'),timeLabel=document.getElementById('time')
const key='sb_publishable_P96cZewSRxDw_L03wEE13g_yp4Jy8AS'
let moved=false,map,marker,timer,busy=false,ended=false
function clearMap(){box.hidden=true;timeLabel.textContent='';if(map)map.remove();map=null}
async function sync(){
 clearTimeout(timer)
 if(ended||busy||document.hidden)return
 busy=true
 try{
  if(!/^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(code)){ended=true;clearMap();label.textContent='Enlace incompleto';return}
  const res=await fetch('https://efoymqtsceiouueiezxa.supabase.co/rest/v1/rpc/moto_follow',{method:'POST',headers:{apikey:key,'Content-Type':'application/json'},body:JSON.stringify({code}),cache:'no-store',signal:AbortSignal.timeout(10000)})
  if(!res.ok)throw Error()
  const {status,fix}=await res.json()
  if(!status){ended=true;clearMap();label.textContent='El enlace ya no está disponible';return}
  if(!fix||document.hidden){clearMap();label.textContent='Esperando señal GPS reciente';return}
  const pos=[fix.lat,fix.lon]
  if(!map){
   box.hidden=false
   map=L.map(box).setView(pos,16)
   map.on('dragstart zoomstart',()=>moved=true)
   L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{attribution:'© OpenStreetMap contributors'}).addTo(map)
   marker=L.marker(pos,{icon:L.icon({iconUrl:'icon.svg',iconSize:[66,66]})}).addTo(map)
  }
  marker.setLatLng(pos);if(!moved)map.panTo(pos)
  label.textContent=({accepted:'En camino al recojo',arrived:'En el punto de recojo',started:'Viaje en curso'})[status]
  timeLabel.textContent='Última ubicación · '+new Date(fix.seen).toLocaleTimeString('es-PE')
 }catch{clearMap();label.textContent='Sin conexión. Reintentando…'}
 finally{busy=false;if(!ended&&!document.hidden)timer=setTimeout(sync,8000)}
}
document.addEventListener('visibilitychange',()=>document.hidden?clearMap():sync())
addEventListener('hashchange',()=>location.reload())
sync()
