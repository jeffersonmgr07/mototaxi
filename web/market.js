import {address} from './city.js'
function itinerary(box,a,b){
 const list=put(box,'div','');list.className='stops'
 for(const [label,name] of [['Recojo',a],['Llegada',b]]){
  const line=put(list,'div','')
  put(line,'small',label);put(line,'b',address(name))
 }
}
function routeMap(el,start,end,interactive){
 const m=L.map(el,{dragging:interactive,zoomControl:false,scrollWheelZoom:false})
 L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{attribution:'© OpenStreetMap'}).addTo(m)
 const dy=end[0]-start[0],dx=end[1]-start[1]
 const curve=Array.from({length:33},(_,i)=>{const t=i/32,h=.55*t*(1-t);return [start[0]+dy*t-dx*h,start[1]+dx*t+dy*h]})
 L.polyline(curve,{color:'#41662d',weight:5}).addTo(m)
 for(const [pos,name,color] of [[start,'Recojo','#007c4b'],[end,'Llegada','#101714']]){
  L.circleMarker(pos,{radius:9,color:'white',fillColor:color,fillOpacity:1}).bindTooltip(name,{permanent:true,direction:name==='Recojo'?'top':'bottom'}).addTo(m)
 }
 const fit=()=>{m.invalidateSize();m.fitBounds(curve,{padding:[42,50],maxZoom:interactive?17:14,animate:false})}
 fit()
 
 return m
}
const $=id=>document.getElementById(id)
const money=n=>'S/ '+(n/100).toFixed(2)
const left=t=>Math.max(0,Math.ceil((Date.parse(t)-Date.now())/1000))
function put(box,tag,text){
 const el=document.createElement(tag);el.textContent=text;box.append(el);return el
}
function button(box,label,fn){
 const b=put(box,'button',label);b.type='button';b.onclick=fn;return b
}
function selector(box,start,min,max,onChange=()=>{},step=10){
 let value=start
 const line=put(box,'div','');line.className='riderBar'
 const draw=()=>{minus.disabled=value<=min;out.textContent=money(value);onChange(value)}
 const minus=button(line,'−',()=>{value=Math.max(min,value-step);draw()})
 minus.disabled=value<=min;minus.dataset.floor='true'
 const out=put(line,'output',money(value))
 button(line,'+',()=>{value=Math.min(max,value+step);draw()})
 return ()=>value
}
const point=name=>name.match(/\((-?[\d.]+), (-?[\d.]+)\)$/)?.slice(1).map(Number)
export function market(api,run,refresh,startNative,listen=async()=>{}){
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
  window.Vault?.stopAlerts?.();lastSearch=null;locationFix=null;availability(false);$('proposal').hidden=true
  clearInterval(ticker);removePreview();automatic=false;rendered='';if(sheet.open)sheet.close();for(const m of maps)m.remove();maps=[];drafts.clear();dismissed.clear();subscribed=false;feedKey='';epoch++;clearInterval(timer);stop();selected.clear();owner='';previous='';signature=''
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
   L.circleMarker(p,{radius:8,color:'#fff',fillColor:color,fillOpacity:1}).bindTooltip(text,{permanent:true,direction:label.startsWith('Llegada')?'bottom':'top',className:'stopTip'}).addTo(pins)
  }
  dot(point(rows[0].pickup),'Recojo · '+address(rows[0].pickup),'#365826')
  dot(point(rows[0].destination),'Llegada · '+address(rows[0].destination),'#111')
  const box=$('units');box.replaceChildren()
  $('gps').hidden=true
  itinerary(box,rows[0].pickup,rows[0].destination)
  put(box,'h2',rows.length+' en servicio · '+money(rows.reduce((s,t)=>s+t.fare,0)))
  for(const t of rows){
   const card=put(box,'article','')
   if(!t.me){
    put(card,'h2',t.status==='arrived'?'Tu conductor llegó':t.status==='started'?'En viaje':'Conductor en camino')
    const head=put(card,'div','');head.className='rideHead'
    const img=put(head,'img','');img.src='./icon-192.png';img.alt=''
    const data=put(head,'div','')
    put(data,'b',(t.name||'Conductor')+(t.stars?' ★ '+t.stars:''))
    put(data,'small',t.model||'Mototaxi')
    put(head,'strong',t.plate)
   }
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
     if(t.status==='started')put(card,'b','Llegarás aproximadamente a las '+new Date(Date.now()+minutes*60000).toLocaleTimeString('es-PE',{hour:'2-digit',minute:'2-digit',timeZone:'America/Lima'}))
     else put(card,'b',(t.status==='started'?'Llegada al destino':'Llegada al recojo')+' en aprox. '+minutes+' min')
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
     for(const k of ['yape','plin'])if(p[k])button(info,'Copiar número de '+(k==='yape'?'Yape':'Plin'),async e=>{
      try{await navigator.clipboard.writeText(p[k]);e.target.textContent='Número copiado'}catch{e.target.textContent='Copia el número mostrado arriba'}
     })
     put(info,'small','Solo simulación. No transfieras dinero.')
     d.dataset.key=key;d.showModal()
    })).className='alt'
    const actions=put(card,'div','');actions.className='pairBtns'
    button(actions,'Seguridad',()=>{
     const d=$('contactDialog'),info=$('contactInfo')
     info.replaceChildren()
     put(info,'h2','Seguridad del viaje')
     put(info,'b',(t.model||'Mototaxi')+' · '+t.plate)
     put(info,'p','Antes de subir, verifica la placa y el nombre del conductor. Comparte el viaje con alguien de confianza.')
     if(window.Vault?.dialPolice)button(info,'Marcar 105',()=>window.Vault.dialPolice())
     else put(info,'a','Marcar 105').href='tel:105'
     d.dataset.key=key;d.showModal()
    }).className='alt'
    button(actions,'Compartir mi viaje',async e=>{
     const text='Moto Driver · '+t.plate+' · '+address(t.pickup)+' → '+address(t.destination)
     if(window.Vault?.shareTrip)return window.Vault.shareTrip(text)
     try{if(navigator.share)await navigator.share({text});else{await navigator.clipboard.writeText(text);e.target.textContent='Viaje copiado'}}catch{}
    }).className='alt'
    if(t.status!=='started')button(card,'Cancelar esta unidad',()=>run(async()=>{
     if(!confirm('¿Cancelar únicamente la unidad '+t.plate+'?'))return
     await api('/rest/v1/rpc/mototaxi',{action:'cancel',trip:t.ride});await refresh()
    })).className='alt'
   }
  }
  if(pts.length>=2)L.polyline(pts.slice(0,2),{color:'#41662d',weight:4}).addTo(pins)
  if(map.getSize().x&&pts.length&&(signature!==key||pts.some(p=>!map.getBounds().contains(p))))map.fitBounds(pts,{padding:[65,62],maxZoom:16})
  signature=map.getSize().x?key:''
 }
 let previewKey='',rendered='',manualPrice=0,automatic=false,accepting=false,lastSearch
 const sheet=$('cancelSheet'),cls=document.body.classList,app=document.body.dataset.app
 function removePreview(){
  previewKey='';cls.remove('booking')
  $('map').dispatchEvent(new CustomEvent('preview',{detail:null}))
 }
 function showPreview(a,b){
  const start=point(a),end=point(b)
  if(!start||!end)return removePreview()
  if(document.body.dataset.screen!=='market'||!cls.contains('accountView'))return
  if(previewKey===a+b&&cls.contains('booking'))return
  previewKey=a+b;cls.add('booking')
  $('map').dispatchEvent(new CustomEvent('preview',{detail:[start,end]}))
 }
 function countdown(parent,expires,duration){
  const timer=put(parent,'time','')
  timer.dataset.until=expires
  const progress=put(parent,'progress','')
  progress.max=Number(duration)||60;progress.dataset.until=expires
  tick()
 }
 function tick(){
  let expired=false
  for(const b of board.querySelectorAll('[data-bid]')){
   const n=left(b.dataset.bid)
   b.style.setProperty('--remaining',Math.min(100,n*100/Number(b.dataset.duration))+'%')
   if(!n)expired=true
  }
  if(lastSearch&&(expired||!left(lastSearch.expires)))offers(lastSearch)
  for(const el of document.querySelectorAll('[data-until]')){
   const n=left(el.dataset.until)
   if(el.tagName==='PROGRESS')el.value=n
   else el.textContent=n?Math.floor(n/60)+':'+String(n%60).padStart(2,'0'):'Venció'
  }
 }
 let ticker
 function cancelSearch(id){
  const choices=$('reasons')
  choices.replaceChildren()
  for(const [reason,label] of Object.entries({distance:'Conductores muy lejos',price:'Tarifa alta',accident:'Lo pedí por error',route:'Quiero cambiar la ruta',empty:'No recibí propuestas',other:'Encontré otra opción',skip:'Omitir y cancelar'})){
   button(choices,label,()=>run(async()=>{
    await rpc('cancel_search',{id,reason});sheet.close();automatic=false
    offers({});$('goMap').onclick?.()
   })).className='alt'
  }
  $('keepSearch').onclick=()=>sheet.close()
  sheet.showModal()
 }
 function offers(s,force=false){
  lastSearch=s.id?s:null
  board.hidden=!s.id
  if(!s.id){
   if(owner){owner='';board.replaceChildren();rendered='';automatic=false}
   if($('proposal').hidden)removePreview()
   return
  }
  if(owner!==s.id){automatic=false;owner=s.id;selected.clear();manualPrice=s.offer;rendered=''}
  $('proposal').hidden=true
  showPreview(s.pickup,s.destination)
  const available=s.bids.filter(b=>left(b.expires)>0&&left(s.expires)>0)
  async function confirmBids(picked){
   if(accepting||!left(s.expires)||picked.some(b=>!left(b.expires)))return 'La oferta venció. Revisa las opciones disponibles.'
   accepting=true;automatic=false
   try{
    await rpc('confirm',{id:s.id,bids:picked.map(b=>b.id)})
    offers({});await refresh();await poll()
   }finally{accepting=false}
  }
  const match=available.find(b=>b.price===s.offer&&b.capacity>=s.people)
  if(automatic&&match&&!sheet.open&&!accepting&&!document.hidden&&document.body.dataset.screen==='market'&&document.body.classList.contains('accountView')){
   run(()=>confirmBids([match]));return
  }
  const key=JSON.stringify([s.id,s.offer,s.expires,!!left(s.expires),available])
  if(!force&&key===rendered)return
  rendered=key;board.replaceChildren()
  board.classList.toggle('hasOffers',available.length>0)
  const heading=put(board,'div','');heading.className='clockline'
  put(heading,'h2',!left(s.expires)?'Búsqueda finalizada':available.length?'Elige tu mototaxi':'Buscando conductores')
  countdown(heading,s.expires,s.duration)
  if(s.replacement_of)put(board,'p','El conductor canceló. Buscamos un reemplazo.')
  if(!available.length)itinerary(board,s.pickup,s.destination)
  selected=new Set(available.filter(b=>selected.has(b.id)).map(b=>b.id))
  for(const b of available){
   const row=put(board,'article','');row.className='bidCard'
   const top=put(row,'div','');top.className='clockline'
   put(top,'strong',money(b.price));put(top,'b',b.minutes?'≈ '+b.minutes+' min':'Llegada por confirmar')
   const tag=put(top,'span',b.price===s.offer?'Tu tarifa':'Contraoferta');tag.className='fareTag';top.insertBefore(tag,top.children[1])
   window.Vault?.alertTrip?.('bid:'+b.id,'Nueva oferta · '+money(b.price),'Revisa la propuesta en Moto Driver')
   const person=put(row,'div','');person.className='who'
   put(person,'b',b.name.slice(0,1).toUpperCase())
   const info=put(person,'div','')
   put(info,'b',b.name+(b.stars?'  ★ '+Number(b.stars).toFixed(2):' · Sin calificaciones'))
   put(info,'small',b.model+' · '+b.capacity+' plazas · '+b.trips+(b.trips===1?' viaje':' viajes'))
   const actions=put(row,'div','');actions.className='pairBtns'
   button(actions,'Rechazar',()=>run(async()=>{await rpc('decline',{id:s.id,bid:b.id});await poll()})).className='alt'
   if(s.people<=b.capacity&&!selected.size)button(actions,'Aceptar',()=>run(()=>confirmBids([b])))
   else button(actions,selected.has(b.id)?'Quitar':'Seleccionar',()=>{
    if(selected.has(b.id))selected.delete(b.id);else selected.add(b.id)
    offers(s,true)
   })
   const accept=actions.lastElementChild
   accept.dataset.bid=b.expires;accept.dataset.duration=s.bid_duration||60
  }
  const picked=available.filter(b=>selected.has(b.id))
  const total=picked.reduce((n,b)=>n+b.price,0),capacity=picked.reduce((n,b)=>n+b.capacity,0)
  if(!left(s.expires)){
   automatic=false
   button(board,'Seguir buscando',()=>run(async()=>{await rpc('renew',{id:s.id});await poll()}))
  }else{
   if(picked.length){
    if(capacity<s.people)put(board,'p','Faltan '+(s.people-capacity)+' plazas')
    else if(picked.length>s.people)put(board,'p','Selecciona menos vehículos.')
    else button(board,'Confirmar '+picked.length+' · '+money(total),()=>run(()=>confirmBids(picked)))
   }
   if(!available.length){

   if(s.offer<s.maximum){
    manualPrice=Math.min(s.maximum,Math.max(s.offer,manualPrice))
    const read=selector(board,manualPrice,s.offer,s.maximum,v=>{manualPrice=v;raise.hidden=v===s.offer})
    const raise=button(board,'Confirmar aumento',()=>run(async()=>{
     if(!confirm('¿Subir a '+money(read())+' por unidad? Las propuestas inferiores se retirarán.'))return
     automatic=false;await rpc('raise',{id:s.id,price:read()});await poll()
    }))
    raise.hidden=manualPrice===s.offer
   }
   if(s.people<=3){
    const toggle=put(board,'label','');toggle.className='automatic'
    const c=put(toggle,'input','');c.type='checkbox';c.checked=automatic
    put(toggle,'span','Aceptar automáticamente por '+money(s.offer))
    c.onchange=()=>{automatic=c.checked;if(automatic)poll()}
   }
  }
  }
  const cancel=button(board,'Cancelar solicitud',()=>cancelSearch(s.id));cancel.className='alt cancel'
  if(available.length)board.prepend(cancel)
  tickBars()
 }
 function tickBars(){
  for(const b of board.querySelectorAll('[data-bid]'))b.style.setProperty('--remaining',Math.min(100,left(b.dataset.bid)*100/Number(b.dataset.duration))+'%')
 }
 let locationFix=null
 function estimate(f){
  if(f.pickup_km!=null)return Math.min(180,Math.max(1,Math.ceil(f.pickup_km*5.2)))
  const c=locationFix?.coords
  if(!c||c.accuracy>150||Date.now()-locationFix.timestamp>90000)return null
  const meters=L.latLng(c.latitude,c.longitude).distanceTo([f.lat,f.lon])
  return Math.min(180,Math.max(1,Math.ceil(meters*1.3/250)))
 }
 function availability(on){
  subscribed=on
  $('checkOffers').textContent=on?'Desconectarme':'Conectarme'
  $('availability').textContent=on?'En línea · Se aceptan servicios':'No se aceptan servicios'
  $('availability').classList.toggle('online',on)
 }
 const seen=new Set()
 function metrics(f){
  const part=(label,d)=>label+' · '+(d==null?'Por calcular':(d*1.3).toFixed(1)+' km · '+Math.max(1,Math.ceil(d*1.3*4))+' min')
  return part('Al recojo ≈',f.pickup_km)+'\n'+part('Viaje ≈',f.trip_km)
 }
 const drafts=new Map(),dismissed=new Set()
 let subscribed=false,feedKey='',maps=[]
 async function inbox(force=true){
  const stamp=epoch
  if(!subscribed)return
  const stale=()=>!locationFix||locationFix.coords.accuracy>150||Date.now()-locationFix.timestamp>90000
  if(stale()&&app==='driver'&&navigator.geolocation)locationFix=await new Promise(resolve=>navigator.geolocation.getCurrentPosition(resolve,()=>resolve(null),{enableHighAccuracy:true,maximumAge:45000,timeout:9000}))
  if(stamp!==epoch||!subscribed)return
  if(stale()&&app==='driver'){
   $('availability').textContent='Sin ubicación · Esperando GPS'
   feed.classList.remove('incoming');feedKey='';feed.textContent='Activa el GPS preciso para recibir solicitudes a 5 km.'
   return
  }
  if(app==='driver')availability(true)
  const rows=await rpc('requests',stale()?{}:{near:true,lat:locationFix.coords.latitude,lon:locationFix.coords.longitude})
  if(stamp!==epoch)return
  if(!subscribed)return
  const next=JSON.stringify(rows.filter(f=>left(f.expires)>0))
  if(!force&&next===feedKey)return
  feedKey=next
  for(const m of maps)m.remove()
  maps=[]
  feed.replaceChildren()
  const visible=rows.filter(f=>!dismissed.has(f.id)&&left(f.expires)>0)
  const fresh=visible.filter(f=>!f.mine&&!seen.has(f.id))
  for(const f of fresh){
   seen.add(f.id)
   window.Vault?.alertTrip?.('request:'+f.id,'Nueva solicitud · '+money(f.offer),(f.from_label||'Recojo')+' → '+(f.to_label||'Llegada')+' · '+metrics(f))
  }
  if(fresh.length)feed.classList.add('incoming')
  if(!visible.some(f=>!f.mine))feed.classList.remove('incoming')
  if(visible.length&&feed.classList.contains('incoming'))button(feed,'Volver a la lista',()=>{feed.classList.remove('incoming');for(const m of maps)m.invalidateSize()}).className='alt returnFeed'
  if(!visible.length)put(feed,'p','Esperando nuevas solicitudes…')
  for(const f of visible){
   const card=put(feed,'article','');card.className='bidCard'
   const title=put(card,'div','');title.className='clockline'
   put(title,'strong',money(f.offer))
   put(title,'span',f.people+(f.people===1?' pasajero':' pasajeros')+' · Por unidad').className='fareTag'
   countdown(title,f.expires,60)
   itinerary(card,f.from_label||f.origin_area||'Zona de recojo',f.to_label||f.end_area||'Zona de llegada')
   const m=put(card,'div','');m.className='miniMap'
   maps.push(routeMap(m,[f.lat,f.lon],[f.endlat,f.endlon],false))
   put(card,'div',metrics(f)).className='metricsTrip'
   if(f.mine)put(card,'small','Tu oferta '+money(f.mine))
   if((drafts.get(f.id)-f.offer)%50)drafts.delete(f.id)
   const read=selector(card,Math.min(f.maximum,Math.max(f.offer,drafts.get(f.id)||f.mine||f.offer)),f.offer,f.maximum,v=>{drafts.set(f.id,v);send.textContent=v===f.offer?'Ofrecer su tarifa':'Enviar contraoferta'},50)
   const act=op=>()=>run(async()=>{if(!subscribed||!left(f.expires))return 'Solicitud vencida';await rpc(op,{id:f.id,price:read(),minutes:estimate(f)});await inbox()})
   const send=button(card,f.mine?'Actualizar propuesta':'Ofrecer su tarifa',act('bid'))
   if(f.mine)button(card,'Retirar',act('withdraw')).className='alt'
   else button(card,'Descartar',()=>{dismissed.add(f.id);card.remove();if(!feed.querySelector('article')){feed.classList.remove('incoming');feed.textContent='Esperando nuevas solicitudes…'}}).className='alt'
  }
 }
 $('checkOffers').onclick=()=>run(async()=>{
  if(!subscribed){
   if(app==='driver'&&window.Vault?.listen&&!confirm('Recibirás solicitudes a 5 km. Mientras estés en línea, Moto Driver usará tu ubicación incluso con la pantalla bloqueada. Pulsa Desconectarme para detenerlo. ¿Conectarte?'))return
   availability(true)
   try{await inbox();await listen(true)}catch(e){window.Vault?.stopAlerts?.();availability(false);throw e}
  }else {
   window.Vault?.stopAlerts?.();seen.clear();feed.classList.remove('incoming');availability(false);locationFix=null;feed.replaceChildren();feedKey='';dismissed.clear();for(const m of maps)m.remove();maps=[]
   try{await rpc('offline')}catch{return 'Sin conexión. Los avisos se detuvieron, pero tus ofertas pueden seguir vigentes hasta vencer.'}
  }
 })
 async function poll(){
  if(document.hidden||loading||$('panel').hidden)return
  const stamp=epoch
  loading=true
  try{
   const rows=(await rpc('tracking')).filter(t=>!app||!!t.me===(app==='driver'))
   if(stamp!==epoch)return
   const key=rows.map(t=>t.ride+t.status).sort().join()
   if($('contactDialog').open&&$('contactDialog').dataset.key!==key)$('contactDialog').close()
   if(previous!==key){
    if(rows.length){feed.classList.remove('incoming');$('proposal').hidden=true;feed.replaceChildren();feedKey=''}
    previous=key
    if(key||signature)await refresh()
   }
   if(stamp!==epoch)return
   if(app==='passenger'&&rows.length)await listen(false)
   for(const t of rows)if(t.me&&t.status==='accepted')window.Vault?.alertTrip?.('ride:'+t.ride+':accepted','Servicio confirmado','Dirígete al punto de recojo');else if(!t.me)window.Vault?.alertTrip?.('ride:'+t.ride+':'+t.status,({accepted:'Tu conductor está en camino',arrived:'Tu conductor llegó al recojo',started:'Viaje iniciado'})[t.status]||'Viaje actualizado','Unidad '+t.plate)
   await track(rows)
   if(!rows.length){
    if(subscribed&&$('driver').open&&!$('driver').hidden){await inbox(false);if(subscribed)await listen(true)}
    const s=app==='driver'?{}:await rpc('options')
    if(stamp===epoch){
     if(app==='passenger'){
      if(s.id&&left(s.expires)>0)await listen(false)
      else window.Vault?.stopAlerts?.()
     }
     offers(s)
    }
   }else offers({})
   $('marketError').textContent=''
  }catch{if($('contactDialog').open)$('contactDialog').close();$('marketError').textContent='Sin conexión. Actualiza antes de confirmar.';live.hidden=true}
  finally{loading=false}
 }
 document.addEventListener('visibilitychange',()=>{
  if(document.hidden){if($('contactDialog').open)$('contactDialog').close();if(watch!==null){stop();$('gpsNote').textContent='GPS pausado. Vuelve a activarlo.'}}
  else if(timer)poll()
 })
 return {reset,start:()=>{
  if(app==='driver'&&window.Vault?.listening?.())availability(true)
  if(app)window.Vault?.askAlerts?.()
  clearInterval(ticker);ticker=setInterval(tick,1000);clearInterval(timer);poll();timer=setInterval(()=>{if(document.body.classList.contains('accountView'))poll()},5000)},
 async plan(pickup,destination,riders){
  const data={pickup,destination,riders},s=await rpc('preview',data)
  const box=$('proposal');box.replaceChildren();box.hidden=false
  showPreview(pickup,destination)
  itinerary(box,pickup,destination)
  const type=put(box,'div','');type.className='who'
  const logo=put(type,'img','');logo.src='./icon-192.png';logo.alt=''
  const info=put(type,'div','')
  put(info,'b','Mototaxi')
  put(info,'small',riders+(riders===1?' pasajero':' pasajeros')+' · '+Math.ceil(riders/3)+(riders>3?' unidades':' unidad'))
  put(box,'b','Tu oferta por mototaxi')
  const get=selector(box,s.price,s.low,s.high)

  button(box,'Buscar conductores',()=>run(async()=>{
   if(riders>3&&!confirm('Se necesitan al menos '+Math.ceil(riders/3)+' vehículos. ¿Buscar propuestas para todo el grupo?'))return
   await rpc('post',{...data,price:get()});if(app==='passenger')await listen(false);box.hidden=true;await poll();window.scrollTo(0,0)
  }))
  button(box,'Cancelar solicitud',()=>{box.hidden=true;removePreview();$('goMap').onclick?.()}).className='alt'
  window.scrollTo(0,0)
 }}
}
