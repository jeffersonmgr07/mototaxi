import {ask,address,arc,svg,spreadMotos} from './city.js'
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
const point=name=>String(name).match(/\(\s*(-?[\d.]+),\s*(-?[\d.]+)\s*\)\s*$/)?.slice(1).map(Number)
export function market(api,run,refresh,startNative,listen=async()=>{}){
 const rpc=(op,data={})=>api('/rest/v1/rpc/moto_market',{op,data})
 const board=$('board'),live=$('live'),feed=$('feed')
 let owner='',selected=new Set(),timer,watch=null,ride='',last=0,lastPoint,map,pins,signature='',previous='',loading=false,epoch=0
 const service=window.Vault?.startGps&&window.Vault.role()==='driver'
 const bg=$('backgroundGps')
 bg.onclick=()=>run(async()=>{
  const id=$('gps').dataset.ride
  if(!id||!service)return
  if(window.Vault.currentGps())return
  if(watch===null)return 'Primero activa Compartir GPS y autoriza la ubicación precisa.'
  if(!await ask('¿Compartir tu ubicación aunque bloquees la pantalla? Se detendrá al finalizar el servicio o en 30 minutos. Puedes detenerlo desde la notificación.'))return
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
  detailCache.clear();readIds.clear();autoGps='';window.Vault?.stopAlerts?.();lastSearch=null;locationFix=null;availability(false);$('proposal').hidden=true
  clearInterval(ticker);removePreview();automatic=false;rendered='';if(sheet.open)sheet.close();for(const m of maps)m.remove();maps=[];drafts.clear();dismissed.clear();subscribed=false;feedKey='';epoch++;clearInterval(timer);stop();selected.clear();owner='';previous='';signature=''
  board.hidden=live.hidden=true;board.replaceChildren();feed.replaceChildren();$('units').replaceChildren()
  $('gps').hidden=true;$('gpsNote').textContent=''
  if(map){map.remove();map=null}
 }
 $('gps').onclick=()=>{
  const note=$('gpsNote')
  if(watch!==null)return
  if(!navigator.geolocation){note.textContent='GPS no disponible';return}
  ride=$('gps').dataset.ride
  const current=ride
  note.textContent='Solo durante el servicio y con la app visible.'
  $('gps').hidden=true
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
 let holdTrip=false,tripMarkers=[],stops=[]
 const arrange=()=>spreadMotos(map,tripMarkers,stops,66)
 const detailCache=new Map(),readIds=new Map()
 let cardVersion='',autoGps='',chatVersion=0,expandedRide=''
 function chat(t,key){
  const d=$('contactDialog'),info=$('contactInfo'),version=++chatVersion
  info.replaceChildren();d.dataset.key=key
  put(info,'h2',t.me?'Mensaje al pasajero':'Mensaje al conductor')
  const list=put(info,'div','');list.className='messages'
  const form=put(info,'form',''),input=put(form,'input','')
  input.maxLength=350;input.placeholder='Escribe un mensaje';input.required=true
  const send=put(form,'button','Enviar'),note=put(info,'small','')
  let loading=false
  async function sync(body){
   if(loading&&!body)return
   loading=true
   try{
    const items=await rpc(body?'send':'chat',{ride:t.ride,body})
    if(!d.open||version!==chatVersion)return
    if(body)input.value=''
    note.textContent=''
    if(items.at(-1)?.id!==readIds.get(t.ride)||!list.children.length){
     list.replaceChildren()
     let lastAuthor
     for(const item of items){
      if(lastAuthor!==item.mine){
       put(list,'small',item.mine?($('first').value||'Tú'):(detailCache.get(t.ride)?.p.name||t.name||(t.me?'Pasajero':'Conductor'))).className=item.mine?'author self':'author'
       lastAuthor=item.mine
      }
      put(list,'p',item.body).className=item.mine?'mine':''
     }
     list.scrollTop=list.scrollHeight
     readIds.set(t.ride,items.at(-1)?.id)
    }
   }catch{note.textContent='No se pudo actualizar el chat. Revisa la conexión.'}
   finally{loading=false;send.disabled=false}
  }
  form.onsubmit=e=>{e.preventDefault();if(input.value.trim()){send.disabled=true;sync(input.value.trim())}}
  d.showModal();sync()
  const timer=setInterval(()=>sync(),2500)
  d.addEventListener('close',()=>{clearInterval(timer);chatVersion++;info.replaceChildren()},{once:true})
 }

 async function track(rows){
  const key=rows.map(t=>t.ride+t.status).sort().join(),stamp=epoch
  const background=service&&window.Vault.currentGps()
  if(background)ride=background
  if(service&&autoGps&&!background&&watch===null){autoGps='';cardVersion=''}
  bg.hidden=true
  if(!background&&ride&&watch===null)ride=''
  if(ride&&!rows.some(t=>t.ride===ride&&t.me))stop()
  live.hidden=!rows.length
  for(const id of detailCache.keys())if(!rows.some(t=>t.ride===id))detailCache.delete(id)
  if(!rows.length){holdTrip=false;tripMarkers=[];cardVersion='';expandedRide='';autoGps='';signature='';$('units').replaceChildren();if(pins)pins.clearLayers();return}
  if(!map){
   map=L.map('tripMap')
   map.on('zoomend',arrange)
   map.on('dragstart',()=>holdTrip=true)
   for(const event of ['pointerdown','wheel','keydown','touchstart'])$('tripMap').addEventListener(event,()=>holdTrip=true,{passive:true,capture:true})
   new ResizeObserver(()=>map?.invalidateSize({pan:true,animate:false})).observe($('tripMap'))
   L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{attribution:'© OpenStreetMap contributors'}).addTo(map)
   pins=L.layerGroup().addTo(map)
  }
  await Promise.all(rows.map(async t=>{
   const old=detailCache.get(t.ride)
   if(old?.status===t.status&&Date.now()-old.at<10000)return
   const p=await rpc('details',{ride:t.ride}).catch(()=>null)
   if(epoch===stamp)detailCache.set(t.ride,{status:t.status,at:p?Date.now():0,p:p||{}})
  }))
  if(stamp!==epoch)return
  map.invalidateSize();pins.clearLayers()
  const pts=[],from=point(rows[0].pickup),to=point(rows[0].destination)
  tripMarkers=[];stops=[from,to]
  function dot(p,title,html,bike=false){
   if(!p)return
   pts.push(p)
   const size=bike?66:44
   const marker=L.marker(p,{title,icon:L.divIcon({html,className:bike?'tripPin tripMoto':'tripPin',iconSize:[size,size],iconAnchor:[size/2,size/2]})}).addTo(pins)
   if(bike)tripMarkers.push({marker})
  }
  function path(a,b){
   if(!a||!b)return
   const curve=arc(a,b)
   L.polyline(curve,{color:'#fff',weight:8}).addTo(pins)
   L.polyline(curve,{color:'#405e2d',weight:5}).addTo(pins)
  }
  dot(from,'Recojo',svg('user'));dot(to,'Destino',svg('flag'))
  const box=$('units')
  const oldScroll=window.scrollY
  const fragment=document.createDocumentFragment()
  const view=JSON.stringify(rows.map(t=>[t.ride,t.me,t.status,t.boarding,t.riders,t.fare,t.on_way,t.last_message,t.searching,t.people,t.unit_no,detailCache.get(t.ride)?.p,readIds.get(t.ride)]))
  const same=cardVersion===view&&box.childElementCount>0
  $('gps').hidden=true
  const group=rows.some(t=>t.people>3)&&rows.every(t=>!t.me)
  if(group){
   rows.sort((a,b)=>a.unit_no-b.unit_no)
   put(fragment,'h2',rows.length+' unidades activas · '+money(rows.reduce((n,t)=>n+t.fare,0)))
   put(fragment,'p','Reparte a los pasajeros según las plazas. Espera a la última unidad antes de salir y acuerden partir juntos. Al llegar al destino, paga a cada conductor su tarifa por separado.').className='groupNote'
  }
  for(const t of rows){
   const p=detailCache.get(t.ride).p,started=t.status==='started',arrived=t.status==='arrived'
   const card=put(fragment,'article',''),target=started?to:from
   const pos=t.fix&&Number.isFinite(t.fix.lat)&&Number.isFinite(t.fix.lon)&&Date.now()-Date.parse(t.fix.seen)<45000?[t.fix.lat,t.fix.lon]:null
   if(pos)dot(pos,t.plate,moto(t.map_color||p.color),true)
   path(pos||from,pos?target:to)
   const minutes=pos&&target?Math.max(1,Math.ceil(L.latLng(pos).distanceTo(target)*1.3/250)):0
   const eta=minutes?new Date(Date.now()+minutes*60000).toLocaleTimeString('es-PE',{hour:'2-digit',minute:'2-digit',timeZone:'America/Lima'}):''
   const label=group?'Conductor '+t.unit_no:'Tu conductor'
   const title=t.me?(started?'Dirígete al destino':arrived?'Espera a tu pasajero':'Dirígete al punto de recojo'):
    started?(group?label+' · En viaje':'En viaje'):label+(arrived?' llegó al recojo':' está en camino')
   card.dataset.ride=t.ride
   put(card,'h2',title)
   if(!t.me){
    put(card,'b',[p.name||t.name||'Conductor',t.riders+(t.riders===1?' plaza':' plazas'),money(t.fare)].join(' · ')).className='rideSummary'
    const estimate=put(card,'p',arrived?'Listo para abordar':!eta?'Estimación temporalmente no disponible':started?'Llegarás aprox. a las '+eta:'Llegada al recojo en ~'+minutes+' min')
    estimate.className='rideEta'
    if(same){
     const current=Array.from(box.querySelectorAll('article')).find(c=>c.dataset.ride===t.ride)
     if(current)current.querySelector('.rideEta').textContent=estimate.textContent
    }
   }
   if(t.me){
    put(card,'b','Tarifa del servicio · '+money(t.fare)+' · '+t.riders+(t.riders===1?' pasajero':' pasajeros'))
    if(target&&!arrived){
     const a=put(card,'a',started?'Navegar al destino':'Navegar al punto de recojo')
     a.className='navigate';a.href='https://www.google.com/maps/dir/?api=1&destination='+target.join(',')
    }
    $('gps').dataset.ride=t.ride
    if(autoGps!==t.ride&&!background){
     if(locationFix&&Date.now()-locationFix.timestamp<15000&&locationFix.coords.accuracy<=150){
      const c=locationFix.coords
      rpc('gps',{ride:t.ride,lat:c.latitude,lon:c.longitude,accuracy:Math.ceil(c.accuracy)}).catch(()=>{})
     }
     autoGps=t.ride
     if(service&&await startNative(t.ride))ride=t.ride
     else if(navigator.geolocation?.watchPosition)$('gps').onclick()
    }
    const tracking=service&&window.Vault.currentGps()
    bg.hidden=!service||!!tracking||watch===null
    bg.textContent='Mantener GPS con pantalla bloqueada'
    $('gps').hidden=!!tracking||watch!==null
    $('gpsNote').textContent=tracking?'GPS activo durante el viaje':watch===null?'Activa el GPS para compartir tu ubicación':'Compartiendo ubicación'
   }else{
    const head=put(card,'div','');head.className='vehicle'
    const data=put(head,'div','')
    put(data,'b',(t.model||'Mototaxi')+' · '+t.plate)
    if(p.color)put(data,'small',p.color)
    put(head,'span','').innerHTML=moto(p.color)

   }
   if(arrived){
    if(t.boarding){
     const clock=put(card.querySelector('h2'),'span','');clock.className='chip boarding';clock.dataset.until=t.boarding
     const alert=put(card,'p',t.me?'Si el pasajero aún no sale, contáctalo. La espera adicional podría generar un cargo. Si ya partieron, pulsa Iniciar viaje.':'Superaste el tiempo de espera. La demora podría generar un cargo adicional. Si ya partieron, avisa al conductor para que marque el viaje como iniciado.')
     alert.className='waitAlert';alert.role='status'
     updateBoarding(clock,alert)
    }
    if(t.on_way){
     put(card,'b',t.me?'Tu pasajero ya está saliendo':'Avisaste al conductor').className='chip'
     if(t.me)window.Vault?.alertTrip?.('way:'+t.ride,'Tu pasajero ya está saliendo','Recibió tu aviso de llegada')
    }else if(!t.me)button(card,'Ya voy',()=>run(async()=>{await rpc('on_way',{ride:t.ride});await poll()}))
   }
   const panel=group?put(card,'details',''):card
   if(group){
    panel.open=expandedRide===t.ride
    const heading=put(panel,'summary',(started?'Ver datos de contacto y pago':'Ver datos de contacto')+(t.last_message&&t.last_message!==readIds.get(t.ride)?' · Mensaje nuevo':''))
    heading.onclick=e=>{
     e.preventDefault()
     expandedRide=panel.open?'':t.ride
     for(const other of box.querySelectorAll('details'))other.open=other===panel&&!!expandedRide
    }
   }
   const row=put(panel,'div','');row.className='people'
   const person=put(row,'div','')
   const name=p.name||(!t.me&&t.name)||(t.me?'Pasajero':'Conductor')
   if(p.avatar?.startsWith('data:image/jpeg;base64,'))put(person,'img','').src=p.avatar
   else if(!t.me)put(person,'i','').innerHTML=moto(p.color)
   else put(person,'i',name[0])
   put(person,'b',name+(!t.me&&t.stars?' ★ '+t.stars:''))
   const message=button(row,'Mensaje',()=>chat(t,key))
   message.insertAdjacentHTML('afterbegin',svg('message'))
   if(t.last_message&&t.last_message!==readIds.get(t.ride)){message.className='newMsg';window.Vault?.alertTrip?.('chat:'+t.last_message,'Mensaje de tu viaje','Abre Mensaje para leerlo')}
   const call=button(row,'Llamar',()=>{
    const d=$('contactDialog'),info=$('contactInfo')
    info.replaceChildren();put(info,'h2',name)
    if(p.phone){
     const wa=put(info,'a','Llamada por WhatsApp');wa.href='https://wa.me/'+p.phone.slice(1);wa.insertAdjacentHTML('afterbegin',svg('whatsapp'))
     const tel=put(info,'a','Llamada telefónica');tel.href='tel:'+p.phone;tel.insertAdjacentHTML('afterbegin',svg('phone'))
    }else put(info,'p',p.phone_pending?'La otra persona debe actualizar su permiso de contacto en Mi perfil. Puedes usar Mensaje.':'Número no compartido. Puedes usar Mensaje.')
    d.dataset.key=key;d.showModal()
   })
   call.insertAdjacentHTML('afterbegin',svg('phone'))
   if(!t.me){
    if(started){
    const pay=put(panel,'div','');pay.className='payment'
    put(pay,'b','Pagar al conductor '+money(t.fare))
    for(const k of ['Yape','Plin']){
     const number=p[k.toLowerCase()]
     if(number)button(pay,k+' · '+number+'   Copiar',async e=>{
      try{await navigator.clipboard.writeText(number);e.target.textContent=k+' · '+number+' ✓'}catch{e.target.textContent=k+' · '+number}
     })
    }
    if(!p.yape&&!p.plin)put(pay,'small','Consulta la forma de pago con tu conductor.')
    }
    const actions=put(panel,'div','');actions.className='pairBtns'
    button(actions,'Seguridad',()=>{
     const d=$('contactDialog'),info=$('contactInfo')
     info.replaceChildren()
     put(info,'h2','Seguridad del viaje')
     put(info,'b',(t.model||'Mototaxi')+' · '+t.plate)
     put(info,'p','Antes de subir, verifica la placa y el nombre del conductor. Comparte el viaje con alguien de confianza.')
     const emergency=$('emergencyPhone').value.replaceAll(' ','')
     if(/^[+][1-9][0-9]{6,14}$/.test(emergency))put(info,'a','Llamar a mi contacto de emergencia').href='tel:'+emergency
     if(window.Vault?.dialPolice)button(info,'Marcar 105',()=>window.Vault.dialPolice())
     else put(info,'a','Marcar 105').href='tel:105'
     d.dataset.key=key;d.showModal()
    }).className='alt'
    if(p.sharing)button(panel,'Dejar de compartir ubicación',()=>run(async()=>{
     await rpc('unshare',{ride:t.ride});detailCache.delete(t.ride);await poll()
    })).className='alt'
    button(actions,'Compartir mi viaje',async e=>{
     if(!await ask('Quien reciba el enlace podrá seguir esta mototaxi durante el viaje, hasta por 3 horas. Puedes dejar de compartir en cualquier momento.'))return
     let token
     try{
      token=(await rpc('share',{ride:t.ride})).token
      if(!token)throw Error()
      detailCache.delete(t.ride)
     }catch{e.target.textContent='Reintentar compartir';return}
     const text='Estoy viajando con Moto Driver en una mototaxi'+(p.color?' de color '+p.color:'')+', placa '+t.plate+'. Desde '+address(t.pickup)+' hasta '+address(t.destination)+'. Sigue la unidad aquí https://app.motodriver.lat/seguir.html#'+token
     if(window.Vault?.shareTrip)return window.Vault.shareTrip(text)
     try{if(navigator.share)await navigator.share({text});else{await navigator.clipboard.writeText(text);e.target.textContent='Viaje copiado'}}catch(err){if(err.name!=='AbortError')await ask('Copia el mensaje para compartirlo',{input:text})}
    }).className='alt'
   }
   if(!t.me&&!started)button(card,group?'Cancelar unidad '+t.plate:'Cancelar viaje',()=>cancelRide(t)).className='alt cancelRide'
  }
  itinerary(fragment,rows[0].pickup,rows[0].destination)
  if(group){
   put(fragment,'b','Total de unidades activas · '+money(rows.reduce((n,t)=>n+t.fare,0))).className='groupTotal'
   if((rows.length>1||rows[0].searching)&&!rows.some(t=>t.status==='started'))button(fragment,'Cancelar todo el grupo',()=>cancelRide(rows[0],true)).className='alt cancelRide'
  }
  if(!same&&stamp===epoch){
   box.replaceChildren(fragment);cardVersion=view
   if(signature&&oldScroll>0)window.scrollTo(0,oldScroll)
  }

  if(!holdTrip&&map.getSize().x&&pts.length&&(signature!==key||pts.some(p=>!map.getBounds().contains(p))))map.fitBounds(pts,{padding:[65,62],maxZoom:16})
  arrange()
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
 function updateBoarding(el,alert){
  const delta=Date.parse(el.dataset.until)-Date.now()
  if(!Number.isFinite(delta)){el.hidden=alert.hidden=true;return}
  const seconds=Math.ceil(Math.abs(delta)/1000),late=delta<0
  el.textContent=(late?'−':'')+Math.floor(seconds/60)+':'+String(seconds%60).padStart(2,'0')
  el.classList.toggle('late',late);alert.hidden=!late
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
   if(el.classList.contains('boarding')){updateBoarding(el,el.closest('article').querySelector('.waitAlert'));continue}
   if(el.tagName==='PROGRESS')el.value=n
   else el.textContent=n?Math.floor(n/60)+':'+String(n%60).padStart(2,'0'):'Venció'
  }
 }
 let warned,notifying=false,ticker
 function cancelRide(t,all=false){
  return run(async()=>{
   const reason=await ask('Las cancelaciones reiteradas e injustificadas pueden ocasionar la suspensión o cancelación de tu cuenta MotoDriver.',{title:all?'Cancelar todo el grupo':'Cancelar viaje · '+t.plate,yes:'Confirmar cancelación',choices:['El conductor está demorando demasiado','Ya no necesito el servicio','Me equivoqué de destino','El conductor me solicitó cancelar','Problemas con el conductor','Encontré otro medio de transporte','Motivo de seguridad','Otro motivo']})
   if(!reason)return
   await rpc(all?'cancel_group':'cancel_unit',{ride:t.ride,reason})
   await refresh();await poll()
   if(lastSearch?.id&&$('active').hidden){document.body.classList.add('accountView');document.body.dataset.screen='market'}
  })
 }
 function cancelSearch(id){
  const choices=$('reasons')
  choices.replaceChildren()
  for(const [reason,label] of Object.entries({distance:'Conductores muy lejos',price:'Tarifa alta',accident:'Lo pedí por error',route:'Quiero cambiar la ruta',empty:'No recibí propuestas',other:'Encontré otra opción',skip:'Omitir y cancelar'})){
   button(choices,label,()=>run(async()=>{
    await rpc('cancel_search',{id,reason});sheet.close();automatic=false
    const partial=lastSearch?.assigned;offers({});if(partial)await refresh();else $('map').dispatchEvent(new Event('finished'))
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
  automatic=s.automatic===true
  const available=s.bids.filter(b=>left(b.expires)>0&&left(s.expires)>0)
  async function confirmBids(picked){
   if(accepting||!left(s.expires)||picked.some(b=>!left(b.expires)))return 'La oferta venció. Revisa las opciones disponibles.'
   accepting=true;automatic=false
   try{
    await rpc('confirm',{id:s.id,bids:picked.map(b=>b.id)})
    offers({});await refresh();await poll()
   }finally{accepting=false}
  }
  const match=available.find(b=>b.price===s.offer&&b.capacity>=Math.min(3,s.people-(s.covered||0)))
  if(automatic&&match&&!document.querySelector('dialog[open]')&&!sheet.open&&!accepting&&!document.hidden&&['market','trip'].includes(document.body.dataset.screen)&&document.body.classList.contains('accountView')){
   run(()=>confirmBids([match]));return
  }
  const key=JSON.stringify([s.id,s.offer,s.expires,s.passes,s.covered,s.automatic,s.viewers,!!left(s.expires),available])
  if(!force&&key===rendered)return
  rendered=key;board.replaceChildren()
  board.classList.toggle('hasOffers',available.length>0&&!s.assigned)
  if(s.people>3){
   const missing=s.people-s.covered
   put(board,'b',s.assigned+' de '+Math.max(Math.ceil(s.people/3),s.assigned+Math.ceil(missing/3))+' unidades · '+money(s.total)+' confirmados')
   put(board,'p','Faltan plazas para '+missing+' pasajeros. Las tarifas aceptadas se mantienen.')
   if(s.assigned&&!left(s.expires)&&warned!==s.expires){
    warned=s.expires
    ask('Faltan plazas para '+missing+' pasajeros. Conservas las unidades confirmadas. ¿Deseas buscar las que faltan?',{title:'Búsqueda finalizada',yes:'Seguir buscando'}).then(ok=>{
     if(ok&&lastSearch?.expires===s.expires)run(async()=>{await rpc('renew',{id:s.id});await poll()})
    })
   }
  }
  const heading=put(board,'div','');heading.className='clockline'
  put(heading,'h2',!left(s.expires)?'Búsqueda finalizada':available.length?'Elige tu mototaxi':'Buscando conductores')
  countdown(heading,s.expires,s.duration)
  if(left(s.expires)&&s.viewers)put(board,'p',s.viewers===1?'Un conductor está revisando tu solicitud.':s.viewers+' conductores están revisando tu solicitud.')
  if(s.passes)put(board,'p',s.passes===1?'Un conductor rechazó tu oferta. Seguimos buscando.':s.passes+' conductores rechazaron tu oferta. Seguimos buscando.').className='chip'
  if(s.replacement_of)put(board,'p','El conductor canceló. Buscamos un reemplazo.')
  if(!available.length)itinerary(board,s.pickup,s.destination)
  selected=new Set(available.filter(b=>selected.has(b.id)).map(b=>b.id))
  for(const b of available){
   const row=put(board,'article','');row.className='bidCard'
   const top=put(row,'div','');top.className='clockline'
   put(top,'strong',money(b.price));put(top,'b',b.minutes?'Llegada aprox.: '+b.minutes+' min':'Llegada por confirmar')
   const tag=put(top,'span',b.price===s.offer?'Tu tarifa':'Nueva oferta');tag.className='fareTag';top.insertBefore(tag,top.children[1])
   window.Vault?.alertTrip?.('bid:'+b.id,'Nueva oferta · '+money(b.price),'Revisa la propuesta en Moto Driver')
   const person=put(row,'div','');person.className='who'
   if(b.avatar?.startsWith('data:image/jpeg;base64,'))put(person,'img','').src=b.avatar
   else put(person,'span','').innerHTML=moto(b.color||'verde')
   const info=put(person,'div','')
   put(info,'b',b.name+(b.stars?'  ★ '+Number(b.stars).toFixed(2):' · Sin calificaciones'))
   put(info,'small',b.model+' · '+b.capacity+' plazas · '+b.trips+(b.trips===1?' viaje':' viajes'))
   const actions=put(row,'div','');actions.className='pairBtns'
   button(actions,'Rechazar',()=>run(async()=>{await rpc('decline',{id:s.id,bid:b.id});await poll()})).className='alt'
   button(actions,'Aceptar',()=>run(()=>confirmBids([b])))
   const accept=actions.lastElementChild
   accept.dataset.bid=b.expires;accept.dataset.duration=s.bid_duration||15
   accept.style.setProperty('--remaining',Math.min(100,left(b.expires)*100/Number(accept.dataset.duration))+'%')
  }
  if(!left(s.expires)){
   automatic=false
   button(board,'Seguir buscando',()=>run(async()=>{await rpc('renew',{id:s.id});await poll()}))
  }else{
   if(!available.length){

   if(s.offer<s.maximum){
    manualPrice=Math.min(s.maximum,Math.max(s.offer,manualPrice))
    const read=selector(board,manualPrice,s.offer,s.maximum,v=>{manualPrice=v;raise.hidden=v===s.offer})
    const raise=button(board,'Confirmar aumento',()=>run(async()=>{
     if(!await ask('¿Subir a '+money(read())+' por unidad? Las propuestas inferiores se retirarán.'))return
     automatic=false;await rpc('raise',{id:s.id,price:read()});await poll()
    }))
    raise.hidden=manualPrice===s.offer
   }
   }
   {
    const toggle=put(board,'label','');toggle.className='automatic'
    const c=put(toggle,'input','');c.type='checkbox';c.checked=automatic
    put(toggle,'span','Aceptar automáticamente por '+money(s.offer))
    c.onchange=async()=>{
     c.disabled=true
     try{await rpc('auto_offer',{id:s.id,price:s.offer,enabled:c.checked});automatic=c.checked;rendered='';await poll()}
     catch{c.checked=!c.checked;$('marketError').textContent='No se pudo cambiar la aceptación automática.'}
     finally{c.disabled=false}
    }
   }
  }
  const cancel=button(board,s.assigned?'Cancelar solo la búsqueda pendiente':'Cancelar solicitud',async()=>{if(!s.assigned||await ask('Conservarás las unidades confirmadas. Quedarán '+(s.people-s.covered)+' pasajeros sin plaza.',{yes:'Dejar de buscar'}))cancelSearch(s.id)});cancel.className='alt cancel'
  if(available.length)board.prepend(cancel)
  tickBars()
 }
 function tickBars(){
  for(const b of board.querySelectorAll('[data-bid]'))b.style.setProperty('--remaining',Math.min(100,left(b.dataset.bid)*100/Number(b.dataset.duration))+'%')
 }
 let locationFix=null,lastPing=0,onlineWatch=null,fixGeneration=0,retryAt=0,renewAt=0
 function stopOnline(){
  if(onlineWatch!==null)navigator.geolocation?.clearWatch?.(onlineWatch)
  onlineWatch=null;fixGeneration++;retryAt=renewAt=0
 }
 function stale(){return !locationFix||Date.now()-locationFix.timestamp>30000}
 function onlineGps(){
  if(app!=='driver'||!subscribed||document.hidden||ride)return
  const now=Date.now()
  if(onlineWatch!==null&&stale()&&now>=renewAt)stopOnline()
  const gen=fixGeneration
  const accept=p=>{
   if(!p||gen!==fixGeneration||!subscribed||document.hidden||ride)return
   const c=p.coords
   if(!c||![p.timestamp,c.latitude,c.longitude,c.accuracy].every(Number.isFinite)||c.accuracy>150||
     Date.now()-p.timestamp>30000||p.timestamp>Date.now()+2000||locationFix&&locationFix.timestamp>=p.timestamp)return
   const resume=stale()
   locationFix=p
   if(resume&&!loading&&timer)queueMicrotask(poll)
  }
  const raw=window.Vault?.dispatchFix?.()
  if(raw){
   const [latitude,longitude,accuracy,age]=JSON.parse(raw)
   accept({coords:{latitude,longitude,accuracy},timestamp:now-age})
  }
  const geo=navigator.geolocation
  if(!geo)return
  const opts={enableHighAccuracy:true,maximumAge:8000,timeout:12000}
  if(onlineWatch===null&&geo.watchPosition){
   renewAt=now+30000
   onlineWatch=geo.watchPosition(accept,()=>{},opts)
  }
  if((!locationFix||now-locationFix.timestamp>18000)&&now>=retryAt){
   retryAt=now+13000
   geo.getCurrentPosition?.(accept,()=>{},opts)
  }
 }
 function presence(){
  if(!subscribed||app!=='driver'||document.hidden||!locationFix)return
  const viewing=document.querySelector('dialog[open]')?undefined:Array.from(feed.querySelectorAll('[data-search]')).find(c=>{
   const r=c.getBoundingClientRect()
   return r.width&&r.top<innerHeight-60&&r.bottom>90
  })?.dataset.search
  const age=Date.now()-locationFix.timestamp
  if(age>60000||Date.now()-lastPing<(viewing?6000:15000))return
  lastPing=Date.now()
  rpc('presence',{lat:locationFix.coords.latitude,lon:locationFix.coords.longitude,age:Math.max(0,Math.round(age)),viewing,near:true,expand:true}).catch(()=>{})
 }

 function estimate(f){
  if(f.pickup_km!=null)return Math.min(180,Math.max(1,Math.ceil(f.pickup_km*5.2)))
  const c=locationFix?.coords
  if(!c||c.accuracy>150||Date.now()-locationFix.timestamp>40000)return null
  const meters=L.latLng(c.latitude,c.longitude).distanceTo([f.lat,f.lon])
  return Math.min(180,Math.max(1,Math.ceil(meters*1.3/250)))
 }
 function connection(state,text){
  const box=$('availability')
  box.dataset.link=state
  box.textContent=text
  let warning=document.getElementById('batteryWarning')
  if(!warning && app==='driver'){
   warning=document.createElement('div');warning.id='batteryWarning';box.after(warning)
  }
  if(warning){
   const reason=subscribed?window.Vault?.restrictions?.()||'':''
   warning.textContent=reason;warning.hidden=!reason
  }
 }
 function availability(on){
  if(!on){stopOnline();locationFix=null;lastPing=0}
  subscribed=on
  $('checkOffers').innerHTML='<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="'+(on?'#ff766e':'#a7ef67')+'" stroke-width="2.4" stroke-linecap="round"><circle cx="12" cy="12" r="9"/><path d="'+(on?'M6 6l12 12':'M7 12l3 3 7-7')+'"/></svg>'+(on?'Desconectarme':'Conectarme')
  connection(on?'connecting':'off',on?'Conectando…':'No se aceptan servicios')
  $('availability').classList.toggle('online',on)
 }
 const seen=new Set()
 function metrics(f){
  const part=(label,d)=>label+' · '+(d==null?'Por calcular':(d*1.3).toFixed(1)+' km · '+Math.max(1,Math.ceil(d*1.3*4))+' min')
  return part('Al recojo ≈',f.pickup_km)+'\n'+part('Viaje ≈',f.trip_km)
 }
 const drafts=new Map(),dismissed=new Set()
 let subscribed=false,feedKey='',maps=[]
 availability(false)
 async function inbox(force=true){
  const stamp=epoch
  if(!subscribed)return
  onlineGps()
  if(stamp!==epoch||!subscribed)return
  if(stale()&&app==='driver'){
   connection('gps','Sin ubicación · Esperando GPS')
   feed.classList.remove('incoming');feedKey='';feed.textContent='Activa el GPS preciso para recibir solicitudes hasta 10 km.'
   return
  }
  if(app==='driver'&&navigator.onLine===false){connection('retry','Sin internet · Reconectando…');return}
  const rows=await rpc('requests',stale()?{}:{near:true,expand:true,lat:locationFix.coords.latitude,lon:locationFix.coords.longitude})
  if(stamp!==epoch)return
  if(!subscribed)return
  if(app==='driver')connection('ok','En línea · GPS activo')
  const next=JSON.stringify(rows.filter(f=>left(f.expires)>0))
  if(!force&&next===feedKey){presence();return}
  feedKey=next;queueMicrotask(presence)
  for(const m of maps)m.remove()
  maps=[]
  feed.replaceChildren()
  const ticket=f=>f.id+':'+f.offer
  const pending=f=>!!f.mine||(!f.declined&&!f.bid_end)
  const visible=rows.filter(f=>!dismissed.has(ticket(f))&&left(f.expires)>0)
  const incoming=visible.some(pending)
  feed.classList.toggle('incoming',incoming)
  if(!incoming)put(feed,'p','Esperando nuevas solicitudes…')
  for(const f of visible){
   if(incoming&&!pending(f)){
    if(f.declined)window.Vault?.alertTrip?.('decline:'+f.declined,'Oferta rechazada','El pasajero rechazó tu oferta de '+money(f.rejected_price))
    continue
   }
   if(!seen.has(ticket(f))&&pending(f)&&!f.mine){
    seen.add(ticket(f));drafts.delete(f.id)
    window.Vault?.alertTrip?.('request:'+ticket(f),'Nueva solicitud · '+money(f.offer),(f.from_label||'Recojo')+' → '+(f.to_label||'Llegada')+' · '+metrics(f))
   }
   const card=put(feed,'article','');card.className='bidCard';if(!f.mine&&pending(f))card.dataset.search=f.id
   const title=put(card,'div','');title.className='clockline'
   put(title,'strong',money(f.offer))
   put(title,'span',f.people+(f.people===1?' pasajero':' pasajeros')+' · Por unidad').className='fareTag'
   countdown(title,f.expires,120)
   itinerary(card,f.from_label||f.origin_area||'Zona de recojo',f.to_label||f.end_area||'Zona de llegada')
   if(!f.mine&&f.bid_end&&!f.declined)put(card,'small','El pasajero no tomó tu oferta a tiempo. Puedes enviar otra.')
   if(f.declined){
    const msg='El pasajero rechazó tu oferta de '+money(f.rejected_price)+'. Puedes enviar otra.'
    put(card,'small',msg)
    if(!seen.has(f.declined)){seen.add(f.declined);window.Vault?.alertTrip?.('decline:'+f.declined,'Oferta rechazada',msg)}
   }
   const mini=put(card,'details','');put(mini,'summary','Ver mapa')
   const m=put(mini,'div','');m.className='miniMap'
   mini.ontoggle=()=>{if(mini.open&&!m.childNodes.length)maps.push(routeMap(m,[f.lat,f.lon],[f.endlat,f.endlon],false))}
   put(card,'div',metrics(f)).className='metricsTrip'
   if(f.mine)put(card,'small','Tu oferta '+money(f.mine))
   if((drafts.get(f.id)-f.offer)%50)drafts.delete(f.id)
   const bidLabel=value=>value>f.offer?'Enviar contraoferta':f.automatic?'Aceptar viaje':'Enviar propuesta'
   const read=selector(card,Math.min(f.maximum,Math.max(f.offer,drafts.get(f.id)||f.mine||f.offer)),f.offer,f.maximum,v=>{drafts.set(f.id,v);send.textContent=bidLabel(v)},50)
   const act=op=>()=>run(async()=>{if(!subscribed||!left(f.expires))return 'Solicitud vencida';await rpc(op,{id:f.id,amount:f.offer,price:read(),minutes:estimate(f)});await inbox()})
   const send=button(card,f.mine?'Actualizar propuesta':bidLabel(read()),act('bid'))
   if(f.mine)button(card,'Retirar',act('withdraw')).className='alt'
   else button(card,'Rechazar',()=>run(async()=>{
    await rpc('pass',{id:f.id,amount:f.offer})
    dismissed.add(ticket(f));await inbox()
   })).className='alt'
  }
 }
 function locationPrompt(){
  return new Promise(resolve=>{
   const d=put(document.body,'dialog','');d.className='mdDialog'
   put(d,'h2','Moto Driver solicita acceso a tu ubicación')
   put(d,'p','Recibirás solicitudes a 5 km y hasta 10 km si la búsqueda se amplía mientras estés en línea. Usaremos tu ubicación incluso con la pantalla bloqueada. Desconéctate para dejar de recibir solicitudes.')
   button(d,'Permitir ubicación',()=>d.close('ok'))
   button(d,'Cancelar',()=>d.close()).className='alt'
   d.onclose=()=>{resolve(d.returnValue==='ok');d.remove()};d.showModal()
  })
 }
 $('checkOffers').onclick=async()=>{
  if(!subscribed&&app==='driver'&&window.Vault?.listen&&!await locationPrompt())return
  run(async()=>{
  if(!subscribed){
   availability(true)
   try{await inbox();if(subscribed)await listen(true)}catch(e){
    if(app!=='driver'){availability(false);throw e}
    if(subscribed)connection('retry','Reconectando · Verifica tu conexión')
   }
  }else {
   lastPing=0
   window.Vault?.stopAlerts?.();seen.clear();feed.classList.remove('incoming');availability(false);locationFix=null;feed.replaceChildren();feedKey='';dismissed.clear();for(const m of maps)m.remove();maps=[]
   try{await rpc('offline')}catch{return 'Sin conexión. Los avisos se detuvieron, pero tus ofertas pueden seguir vigentes hasta vencer.'}
  }
 })}
 async function poll(){
  if(document.hidden||loading||$('panel').hidden)return
  const stamp=epoch
  loading=true
  try{
   if(!previous)onlineGps()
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
   if(!notifying&&!rows.length&&(app==='driver'||subscribed)){
    const event=await rpc('cancellations')
    if(event.ride&&!notifying&&stamp===epoch){
     notifying=true
     window.Vault?.alertTrip?.('cancel:'+event.ride,'El pasajero canceló el viaje','Puedes seguir recibiendo solicitudes.')
     ask('Puedes seguir recibiendo solicitudes.',{title:'El pasajero canceló el viaje',yes:'Entendido',notice:true}).then(()=>stamp===epoch&&rpc('ack_cancel',event)).catch(()=>{}).finally(()=>notifying=false)
    }
   }
   if(rows.some(t=>t.me))stopOnline()
   if(!rows.some(t=>t.me)){
    if(!rows.length&&subscribed&&(app==='driver'||$('driver').open&&!$('driver').hidden)){await inbox(false);if(subscribed)await listen(true)}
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
  }catch{if(subscribed&&app==='driver')connection('retry','Reconectando · Verifica tu conexión');if($('contactDialog').open)$('contactDialog').close();$('marketError').textContent='Sin conexión. Actualiza antes de confirmar.';live.hidden=true}
  finally{loading=false}
 }
 function resume(){
  if(!timer||document.hidden)return
  if(app==='driver'){
   lastPing=0;retryAt=0
   if(subscribed){connection('connecting','Actualizando ubicación…');onlineGps()}
   if(service&&autoGps&&!window.Vault.currentGps()){autoGps='';cardVersion=''}
  }
  poll()
 }
 window.addEventListener('online',resume)
 window.addEventListener('driverResume',resume)
 window.addEventListener('offline',()=>{
  if(subscribed&&app==='driver')connection('retry','Sin internet · Reconectando…')
 })
 document.addEventListener('visibilitychange',()=>{
  if(document.hidden){stopOnline();if($('contactDialog').open)$('contactDialog').close();if(watch!==null){autoGps='';stop();$('gpsNote').textContent='GPS pausado. Vuelve a activarlo.'}}
  else resume()
 })
 return {reset,start:()=>{
  if(app==='driver'&&window.Vault?.listening?.())availability(true)
  if(app)window.Vault?.askAlerts?.()
  clearInterval(ticker);ticker=setInterval(tick,1000);clearInterval(timer);poll();timer=setInterval(()=>{if(subscribed||document.body.classList.contains('accountView'))poll()},2500)},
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
  const estimateTotal=v=>'Total estimado · '+money(v*Math.ceil(riders/3))
  if(riders>3)put(box,'small','(Pagarás este importe a cada conductor)')
  const get=selector(box,s.price,s.low,s.high,v=>{if(riders>3)total.textContent=estimateTotal(v)})
  const total=riders>3?put(box,'b',estimateTotal(s.price)):null

  button(box,'Buscar conductores',()=>run(async()=>{
   if(riders>3&&!await ask('Para transportar a todos los pasajeros de tu grupo, se necesitan al menos '+Math.ceil(riders/3)+' mototaxis. ¿Deseas buscar propuestas para todo el grupo?',{title:'Servicio con múltiples unidades',yes:'Buscar conductores'}))return
   await rpc('post',{...data,price:get()});if(app==='passenger')await listen(false);box.hidden=true;await poll();window.scrollTo(0,0)
  }))
  button(box,'Cancelar solicitud',()=>{box.hidden=true;removePreview();$('goMap').onclick?.()}).className='alt'
  window.scrollTo(0,0)
 }}
}

export function moto(color=''){
  const palette={roj:'#c93532',azul:'#2969c7',verd:'#547933',amarill:'#eaae15',negr:'#151719',blanc:'#fafafa',naranj:'#df6524',gris:'#818789',plat:'#acb4bf',fucsia:'#d33889',morad:'#8146ac',rosad:'#e65498'}
  const shade=Object.entries(palette).find(([k])=>color?.toLowerCase().includes(k))?.[1]||'#59743a'
  return '<svg viewBox="0 0 80 80" aria-hidden="true"><path stroke="#18211a" stroke-width="11" stroke-linecap="round" d="M18 56v8m44-8v8M40 60v11"/><rect x="9" y="10" width="62" height="52" rx="16" fill="'+shade+'" stroke="#fff" stroke-width="2"/><path fill="#ffe8bb" d="M9 19Q8 4 40 4T71 19Q40 13 9 19"/><path fill="#14201f" d="M15 39l3-17Q24 15 40 25Q56 15 62 22l3 17Q40 43 15 39"/><g fill="#fff1c7"><circle cx="21" cy="50" r="5"/><circle cx="59" cy="50" r="5"/></g><path d="M30 49q10 14 20 0" fill="'+shade+'" stroke="#ffe8bb" stroke-width="3"/><g fill="#fff"><circle cx="30" cy="33" r="3"/><circle cx="50" cy="33" r="3"/></g></svg>'
 }
