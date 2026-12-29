const $=id=>document.getElementById(id)
const money=n=>'S/ '+(n/100).toFixed(2)
const left=t=>Math.max(0,Math.ceil((Date.parse(t)-Date.now())/1000))
function put(box,tag,text){
 const el=document.createElement(tag);el.textContent=text;box.append(el);return el
}
function button(box,label,fn){
 const b=put(box,'button',label);b.type='button';b.onclick=fn;return b
}
function selector(box,start,min,max){
 let value=start
 const line=put(box,'div','');line.className='riderBar'
 button(line,'−',()=>{value=Math.max(min,value-50);out.textContent=money(value)})
 const out=put(line,'output',money(value))
 button(line,'+',()=>{value=Math.min(max,value+50);out.textContent=money(value)})
 return ()=>value
}
const point=name=>name.match(/\((-?[\d.]+), (-?[\d.]+)\)$/)?.slice(1).map(Number)
export function market(api,run,refresh,startNative){
 const rpc=(op,data={})=>api('/rest/v1/rpc/moto_market',{op,data})
 const board=$('board'),live=$('live'),feed=$('feed')
 let owner='',selected=new Set(),timer,watch=null,ride='',last=0,lastPoint,map,pins,signature='',previous='',loading=false,epoch=0
 const service=window.Vault?.startGps&&window.Vault.role()==='driver'
 const bg=$('backgroundGps')
 bg.onclick=()=>run(async()=>{
  const id=$('gps').dataset.ride
  if(!id||!service)return
  if(window.Vault.currentGps()){stop();return 'GPS detenido.'}
  if(watch===null)return 'Primero activa Compartir GPS y autoriza la ubicación precisa.'
  if(!confirm('¿Compartir tu ubicación aunque bloquees la pantalla? Se detendrá al finalizar el servicio o en 30 minutos. Puedes detenerlo desde la notificación.'))return
  if(!await startNative(id))return 'Autoriza ubicación precisa y notificaciones. Después vuelve a pulsar el botón.'
  navigator.geolocation.clearWatch(watch);watch=null
  $('gpsNote').textContent='Comprueba la notificación de GPS activo.'
 })
 function stop(){
  if(service)window.Vault.stopGps()
  bg.hidden=true
  if(watch!==null)navigator.geolocation.clearWatch(watch)
  watch=null;last=0;lastPoint=null
  if(ride)rpc('stop',{ride}).catch(()=>{})
  ride=''
 }
 function reset(){
  subscribed=false;feedKey='';epoch++;clearInterval(timer);stop();selected.clear();owner='';previous='';signature=''
  board.hidden=live.hidden=true;board.replaceChildren();feed.replaceChildren();$('units').replaceChildren()
  $('gps').hidden=true;$('gpsNote').textContent=''
  if(map){map.remove();map=null}
 }
 $('gps').onclick=()=>{
  const note=$('gpsNote')
  if(watch!==null){stop();note.textContent='Ubicación desactivada';$('gps').textContent='Compartir GPS';return}
  if(!navigator.geolocation){note.textContent='GPS no disponible';return}
  ride=$('gps').dataset.ride
  const current=ride
  note.textContent='Solo durante el servicio y con la app visible.'
  $('gps').textContent='Dejar de compartir'
  watch=navigator.geolocation.watchPosition(async({coords:c,timestamp})=>{
   if(current!==ride||document.hidden||Date.now()-timestamp>20000)return
   const here=L.latLng(c.latitude,c.longitude)
   if(c.accuracy>150){note.textContent='Señal imprecisa. Esperando GPS…';return}
   if(Date.now()-last<(lastPoint&&here.distanceTo(lastPoint)<8?15000:4000))return
   last=Date.now();lastPoint=here
   try{
    await rpc('gps',{ride,lat:c.latitude,lon:c.longitude,accuracy:Math.ceil(c.accuracy)})
    if(ride===current)note.textContent='Compartiendo en primer plano · ±'+Math.ceil(c.accuracy)+' m'
   }catch{note.textContent='No se pudo enviar la posición.'}
  },()=>{note.textContent='Revisa el permiso y la señal GPS.'},{enableHighAccuracy:true,maximumAge:3000,timeout:15000})
 }
 async function track(rows){
  const key=rows.map(t=>t.ride+t.status).sort().join()
  const background=service&&window.Vault.currentGps()
  if(background)ride=background
  bg.hidden=true
  if(ride&&!rows.some(t=>t.ride===ride&&t.me))stop()
  live.hidden=!rows.length
  if(!rows.length){signature='';$('units').replaceChildren();if(pins)pins.clearLayers();return}
  if(!map){
   map=L.map('tripMap')
   L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{attribution:'© OpenStreetMap contributors'}).addTo(map)
   pins=L.layerGroup().addTo(map)
  }
  map.invalidateSize();pins.clearLayers()
  const pts=[]
  function dot(p,label,color){
   if(!p)return
   pts.push(p)
   const text=document.createElement('span');text.textContent=label
   L.circleMarker(p,{radius:8,color:'#fff',fillColor:color,fillOpacity:1}).bindTooltip(text,{permanent:true}).addTo(pins)
  }
  dot(point(rows[0].pickup),'Recojo','#365826');dot(point(rows[0].destination),'Llegada','#111')
  const box=$('units');box.replaceChildren()
  $('gps').hidden=true
  put(box,'h2',rows.length+' en servicio · '+money(rows.reduce((s,t)=>s+t.fare,0)))
  for(const t of rows){
   const card=put(box,'article','')
   put(card,'b',t.plate+' · '+t.riders+' pas. · '+money(t.fare))
   put(card,'p',({accepted:'En camino al recojo',arrived:'En el recojo',started:'En viaje'})[t.status]+(t.pin?' · PIN '+t.pin:''))
   if(t.me){
    bg.hidden=!service||(!background&&watch===null)
    bg.textContent=background?'Detener GPS':'Mantener GPS con pantalla bloqueada'
    $('gps').hidden=!!background;
    if(background)$('gpsNote').textContent='GPS en segundo plano · máximo 30 min'
    else if(service&&watch===null)$('gpsNote').textContent='GPS inactivo'
    $('gps').dataset.ride=t.ride
    $('gps').textContent=watch===null?'Compartir GPS':'Dejar de compartir'
   }
   if(t.fix){
    const pos=L.latLng(t.fix.lat,t.fix.lon),target=point(t.status==='started'?t.destination:t.pickup)
    dot(pos,t.plate,'#159969')
    if(target&&t.status!=='arrived'&&Date.now()-Date.parse(t.fix.seen)<60000){
     const minutes=Math.max(1,Math.ceil(pos.distanceTo(target)*1.3/250))
     put(card,'b',(t.status==='started'?'Llegada al destino':'Llegada al recojo')+' en aprox. '+minutes+' min')
    }
    put(card,'small','GPS '+new Date(t.fix.seen).toLocaleTimeString('es-PE'))
   }else put(card,'small','Sin señal GPS reciente')
   if(!t.me){
    button(card,'Contacto y pago',()=>run(async()=>{
     const p=await api('/rest/v1/rpc/moto_service',{op:'contact',data:{ride:t.ride}})
     const d=$('contactDialog'),info=$('contactInfo')
     info.replaceChildren();put(info,'h2',p.name||t.plate)
     if(p.phone){put(info,'a','Llamar '+p.phone).href='tel:'+p.phone;put(info,'a','WhatsApp').href='https://wa.me/'+p.phone.slice(1)}
     for(const k of ['yape','plin'])if(p[k])put(info,'p',k.toUpperCase()+' '+p[k])
     put(info,'small','Solo simulación. No transfieras dinero.')
     d.dataset.key=key;d.showModal()
    })).className='alt'
    if(t.status!=='started')button(card,'Cancelar esta unidad',()=>run(async()=>{
     if(!confirm('¿Cancelar únicamente la unidad '+t.plate+'?'))return
     await api('/rest/v1/rpc/mototaxi',{action:'cancel',trip:t.ride});await refresh()
    })).className='alt'
   }
  }
  if(pts.length&&signature!==key)map.fitBounds(pts,{padding:[40,40],maxZoom:16})
  signature=key
 }
 function offers(s){
  board.hidden=!s.id
  board.replaceChildren()
  if(!s.id)return
  if(owner!==s.id){owner=s.id;selected.clear()}
  if(s.replacement_of)put(board,'p','El conductor canceló. Buscamos un reemplazo con tu oferta original.')
  put(board,'h2','Ofertas · '+left(s.expires)+' s')
  put(board,'p',s.pickup.split(' (')[0]+' → '+s.destination.split(' (')[0])
  put(board,'small','Tiempo de llegada disponible cuando el conductor comparta su GPS.')
  put(board,'small',s.people+' pasajeros · '+money(s.offer)+' por unidad')
  const available=s.bids.filter(b=>left(b.expires)>0)
  selected=new Set(available.filter(b=>selected.has(b.id)).map(b=>b.id))
  for(const b of available){
   const row=put(board,'label','')
   const c=put(row,'input','');c.type='checkbox';c.checked=selected.has(b.id)
   put(row,'b',b.name+' · '+b.model+' · '+money(b.price))
   put(row,'small',b.capacity+' plazas · '+left(b.expires)+' s')
   c.onchange=()=>{if(c.checked)selected.add(b.id);else selected.delete(b.id);offers(s)}
  }
  const picked=available.filter(b=>selected.has(b.id))
  const total=picked.reduce((n,b)=>n+b.price,0),capacity=picked.reduce((n,b)=>n+b.capacity,0)
  if(!left(s.expires))button(board,'Seguir buscando',()=>run(async()=>{await rpc('renew',{id:s.id});await poll()}))
  else if(capacity<s.people)put(board,'p','Faltan '+(s.people-capacity)+' plazas. Esperando propuestas…')
  else if(picked.length>s.people)put(board,'p','Selecciona menos vehículos.')
  else button(board,'Confirmar '+picked.length+' · '+money(total),()=>run(async()=>{
   await rpc('confirm',{id:s.id,bids:picked.map(b=>b.id)});board.hidden=true;await refresh()
  }))
  button(board,'Cancelar búsqueda',()=>run(async()=>{await rpc('close',{id:s.id});board.hidden=true;await poll()})).className='alt'
 }
 let subscribed=false,feedKey='',maps=[]
 async function inbox(force=true){
  const rows=await rpc('feed')
  if(!subscribed)return
  const next=JSON.stringify(rows)
  if(!force&&next===feedKey)return
  feedKey=next
  for(const m of maps)m.remove()
  maps=[]
  feed.replaceChildren()
  if(!rows.length)put(feed,'p','Sin solicitudes compatibles en este momento.')
  for(const f of rows){
   const card=put(feed,'article','')
   put(card,'b',(f.origin_area||'Recojo aproximado')+' → '+(f.end_area||'Destino aproximado'))
   put(card,'p',f.people+' pasajeros · '+left(f.expires)+' s · Referencia '+money(f.suggested))
   put(card,'small','Oferta '+money(f.offer)+(f.mine?' · Tu propuesta '+money(f.mine):''))
   const m=put(card,'div','');m.className='miniMap'
   const preview=L.map(m,{dragging:false,zoomControl:false,scrollWheelZoom:false})
   maps.push(preview)
   L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{attribution:'© OpenStreetMap'}).addTo(preview)
   const start=[f.lat,f.lon],end=[f.endlat,f.endlon]
   L.circleMarker(start,{color:'#396922'}).bindTooltip('Recojo',{permanent:true}).addTo(preview)
   L.circleMarker(end,{color:'#111'}).bindTooltip('Destino',{permanent:true,direction:'left'}).addTo(preview)
   preview.fitBounds([start,end],{padding:[45,25],maxZoom:14})
   const read=selector(card,f.mine||f.offer,f.offer,f.maximum)
   const act=op=>()=>run(async()=>{await rpc(op,{id:f.id,price:read()});await inbox()})
   button(card,f.mine?'Actualizar propuesta':'Enviar propuesta',act('bid'))
   if(f.mine)button(card,'Retirar',act('withdraw')).className='alt'
   else button(card,'Descartar',()=>card.remove()).className='alt'
  }
 }
 $('checkOffers').onclick=()=>run(async()=>{
  subscribed=!subscribed
  $('checkOffers').textContent=subscribed?'Pausar solicitudes':'Buscar solicitudes'
  if(subscribed)await inbox()
  else feed.replaceChildren()
 })
 async function poll(){
  if(document.hidden||loading||$('panel').hidden)return
  const stamp=epoch
  loading=true
  try{
   const rows=await rpc('tracking')
   if(stamp!==epoch)return
   const key=rows.map(t=>t.ride+t.status).sort().join()
   if($('contactDialog').open&&$('contactDialog').dataset.key!==key)$('contactDialog').close()
   if(previous!==key){
    if(rows.length){$('proposal').hidden=true;feed.replaceChildren();feedKey=''}
    previous=key
    if(key||signature)await refresh()
   }
   if(stamp!==epoch)return
   await track(rows)
   if(!rows.length){
    if(subscribed&&$('driver').open&&!$('driver').hidden)await inbox(false)
    const s=await rpc('mine')
    if(stamp===epoch)offers(s)
   }else board.hidden=true
   $('marketError').textContent=''
  }catch{if($('contactDialog').open)$('contactDialog').close();$('marketError').textContent='Sin conexión. Actualiza antes de confirmar.';live.hidden=true}
  finally{loading=false}
 }
 document.addEventListener('visibilitychange',()=>{
  if(document.hidden){if($('contactDialog').open)$('contactDialog').close();if(watch!==null){stop();$('gpsNote').textContent='GPS pausado. Vuelve a activarlo.'}}
  else if(timer)poll()
 })
 return {reset,start:()=>{clearInterval(timer);poll();timer=setInterval(()=>{if(document.body.classList.contains('accountView'))poll()},5000)},
 async plan(pickup,destination,riders){
  const data={pickup,destination,riders},s=await rpc('preview',data)
  const box=$('proposal');box.replaceChildren();box.hidden=false
  put(box,'h2','Confirma tu viaje')
  put(box,'p',pickup.split(' (')[0]+' → '+destination.split(' (')[0])
  put(box,'b','Oferta por mototaxi')
  put(box,'p',riders+' pasajeros · Mínimo '+Math.ceil(riders/3)+' unidades')
  put(box,'small','Referencia '+money(s.price)+' · De '+money(s.low)+' a '+money(s.high))
  const get=selector(box,s.price,s.low,s.high)
  button(box,'Solicitar',()=>run(async()=>{
   if(riders>3&&!confirm('Se necesitan al menos '+Math.ceil(riders/3)+' vehículos. ¿Buscar propuestas para todo el grupo?'))return
   await rpc('publish',{...data,price:get()});box.hidden=true;await poll();board.scrollIntoView({block:'center'})
  }))
  button(box,'Volver al mapa',()=>{box.hidden=true;$('goMap').click()}).className='alt'
  box.scrollIntoView({block:'center'})
 }}
}
