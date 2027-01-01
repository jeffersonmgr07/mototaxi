const $=id=>document.getElementById(id)
export function arc(a,b){
 const dy=b[0]-a[0],dx=b[1]-a[1]
 return Array.from({length:65},(_,i)=>{const t=i/64,h=.09*Math.sin(Math.PI*t);return [a[0]+dy*t-dx*h,a[1]+dx*t+dy*h]})
}
const icons={
 whatsapp:'M4 17a9 9 0 1 1 3 3l-5 2zM8 7l2 3-1 1q1 3 4 4l1-1 3 1q0 3-3 3Q6 15 6 9q0-2 2-2z',
 flag:'M5 22V3h14l-3 5 3 5H5',message:'M3 4h18v13H9l-6 4zM8 9h8M8 13h5',phone:'M4 3h5l1 5-3 2q2 5 7 7l2-3 5 1v5Q5 23 4 3z',
 menu:'M3 5h18M3 12h18M3 19h18',search:'M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0M15 15l6 6',
 pin:'M12 22S4 14 4 9a8 8 0 0 1 16 0c0 5-8 13-8 13M15 9a3 3 0 1 1-6 0 3 3 0 1 1 6 0',
 gps:'M3 10 21 3l-7 18-3-8z', dot:'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M14 12a2 2 0 1 1-4 0 2 2 0 1 1 4 0',
 back:'M21 12H3m8-8-8 8 8 8',close:'M5 5l14 14M19 5 5 19',
 user:'M17 7a5 5 0 1 1-10 0 5 5 0 1 1 10 0M3 22v-2a9 6 0 0 1 18 0v2',
 clock:'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M12 6v6l4 2',
 save:'M6 3h12v18l-6-4-6 4z',shield:'M12 2 3 6v5q0 7 9 11 9-4 9-11V6zM8 12l3 3 5-6',
 bell:'M4 17h16l-2-4V9a6 6 0 0 0-12 0v4zM10 20q2 3 4 0',
 box:'M3 7l9-5 9 5v10l-9 5-9-5zM3 7l9 5 9-5M12 12v10M7 5l9 5',
 food:'M4 3v6q3 4 6 0V3M7 3v18M19 21V3q-6 3-4 11h4',
 city:'M2 21h20M4 21V4h9v17M13 10h7v11M8 8h1M8 12h1M8 16h1',
 plus:'M5 12h14M12 5v14',bike:'M7 17a3 3 0 1 1-6 0 3 3 0 1 1 6 0M23 17a3 3 0 1 1-6 0 3 3 0 1 1 6 0M4 14V6h10l6 11M5 12h8v5H8M10 6v6'
}
export const svg=i=>'<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="'+icons[i]+'"/></svg>'
function row(parent,i,title,detail,fn){
 const b=document.createElement('button'),s=document.createElement('span')
 b.type='button';b.className='row';b.innerHTML=svg(i);s.textContent=title
 if(detail){const d=document.createElement('small');d.textContent=detail;s.append(d)}
 b.append(s);b.onclick=fn;parent.append(b);return b
}
const plaza={name:'Plaza de Armas',detail:'Pachacámac, Lima',lat:-12.22991,lng:-76.85946}
const point=p=>[p.lat,p.lng]
const coords=p=>p.lat.toFixed(5)+', '+p.lng.toFixed(5)
const label=p=>p.name+(p.detail?' · '+p.detail:'')
const unnamed=p=>['Destino en el mapa','Recojo en el mapa','Mi ubicación','Punto elegido'].includes(p.name)
export function nearby(features){
 for(const f of features){
  const v=f.properties
  const street=[v.street,v.housenumber].filter(Boolean).join(' ')
  const name=v.name||street||v.district||v.locality
  if(name)return {name,detail:[...new Set([street,v.district,v.locality,v.city].filter(x=>x&&x!==name))].join(' · ')||'Referencia cercana'}
 }
}
export function address(value){
 const name=String(value||'').replace(/\s*\(?-?\d{1,3}\.\d+\s*,\s*-?\d{1,3}\.\d+\)?/g,'').trim()
 return !name||/^(Punto elegido|Destino en el mapa|Recojo en el mapa|Mi ubicación)$/i.test(name)?'Ver punto en el mapa':name
}
const encode=p=>(p.name+(p.detail&&p.detail.includes('Pachacámac')&&!p.name.includes('Pachacámac')?', Pachacámac':'')).slice(0,65)+' ('+coords(p)+')'
const valid=p=>p&&typeof p.name==='string'&&Number.isFinite(p.lat)&&Number.isFinite(p.lng)&&Math.abs(p.lat)<86&&Math.abs(p.lng)<181
function read(k,def){try{return JSON.parse(localStorage.getItem(k))??def}catch{return def}}
function write(k,data){try{localStorage.setItem(k,JSON.stringify(data));return true}catch{return false}}
// Displace only the drawing. Keep the anonymous coordinates unchanged.
export function spreadMotos(map,entries,anchors=[],size=51){
 if(!entries.length||!map||!Number.isFinite(map.getZoom())||!map.getSize().x)return
 const used=anchors.filter(Boolean).map(p=>map.latLngToContainerPoint(p))
 for(const entry of entries){
  const at=map.latLngToContainerPoint(entry.marker.getLatLng())
  let dx=0,dy=0
  for(let i=0;i<120;i++){
   if(!used.some(p=>Math.hypot(at.x+dx-p.x,at.y+dy-p.y)<size))break
   const ring=1+Math.floor(i/8),angle=[0,4,2,6,1,5,3,7][i%8]*Math.PI/4
   dx=Math.round(Math.cos(angle)*ring*(size+5));dy=Math.round(Math.sin(angle)*ring*(size+5))
  }
  used.push({x:at.x+dx,y:at.y+dy})
  const svg=entry.marker.getElement()?.querySelector('svg')
  if(svg)svg.style.transform='translate('+dx+'px,'+dy+'px)'
 }
}
export function city({rpc,icon,account,request,history,native,quote,plan}){
 document.querySelectorAll('[data-i]').forEach(b=>b.insertAdjacentHTML('afterbegin',svg(b.dataset.i)))
 const driver=native&&window.Vault.role()==='driver'
 let preview=null,driverPoint=null,manualView=false
 $('map').addEventListener('preview',e=>{preview=e.detail;draw()})
 let uid='',pickup=plaza,dest=null,mode='home',editing='to',saved=[],recent=[],timer,search,geo=0
 let customPickup=false,gpsWatch=null,current=null,generation=0
 function follow(){
  const ticket=++generation
  if(gpsWatch!==null)navigator.geolocation.clearWatch(gpsWatch)
  gpsWatch=null
  if(!uid||driver||document.hidden||!navigator.geolocation?.watchPosition)return
  gpsWatch=navigator.geolocation.watchPosition(({coords:c,timestamp})=>{
   if(ticket!==generation||Date.now()-timestamp>60000||c.accuracy>150)return
   current={lat:c.latitude,lng:c.longitude,name:'Mi ubicación',timestamp}
   if(!customPickup&&!preview&&mode==='home'&&!document.body.classList.contains('accountView')){
    pickup={...current};draw();traffic()
   }
  },()=>{if(ticket===generation&&!customPickup)tell('Sin GPS reciente. Confirma tu recojo en el mapa.')},{enableHighAccuracy:true,maximumAge:10000,timeout:15000})
 }
 document.addEventListener?.('visibilitychange',follow)
 globalThis.addEventListener?.('pageshow',follow)
 let riders=1,coverage='',price=0
 function capacity(){
  $('riders').textContent=riders
  const total=Math.ceil(riders/3)
  $('capacity').textContent=(total===1?'Se solicitará ':'Se solicitarán ')+String(total).padStart(2,'0')+(total===1?' mototaxi':' mototaxis')
  $('info').textContent=coverage
  $('order').hidden=coverage==='Puntos fuera de cobertura.'
 }
 $('less').onclick=()=>{riders=Math.max(1,riders-1);capacity()}
 $('more').onclick=()=>{riders=Math.min(99,riders+1);capacity()}
 // Carry one unfinished selection through the OAuth round trip in this tab.
 try{
  const draft=JSON.parse(sessionStorage.getItem('city-draft'))
  sessionStorage.removeItem('city-draft')
  if(draft&&Date.now()-draft.time<900000&&valid(draft.pickup)&&valid(draft.dest)){
   pickup=draft.pickup;dest=draft.dest;if(Number.isInteger(draft.riders)&&draft.riders>=1&&draft.riders<=99)riders=draft.riders
  }
 }catch{}
 function keepPlan(){
  if(!dest||uid)return
  try{sessionStorage.setItem('city-draft',JSON.stringify({pickup,dest,riders,time:Date.now()}))}catch{}
 }
 $('google').addEventListener('click',keepPlan)
 const desktop=()=>matchMedia('(min-width:760px)').matches
 const map=L.map('map',{zoomControl:false,attributionControl:false,minZoom:5,maxZoom:19})
 L.control.attribution({prefix:false}).addTo(map)
 L.control.zoom({position:'topright',zoomInTitle:'Acercar',zoomOutTitle:'Alejar'}).addTo(map)
 const tiles=L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{maxZoom:19,attribution:'© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>'}).addTo(map)
 function tell(t){clearTimeout(timer);$('feedback').hidden=false;$('feedback').textContent=t;timer=setTimeout(()=>$('feedback').hidden=true,4500)}
 let warned=false
 tiles.on('tileerror',()=>{if(!warned){warned=true;tell('No se pudo cargar el mapa. Comprueba tu conexión.')}})
 const layer=L.layerGroup().addTo(map)
 const hold=()=>{manualView=true}
 map.on('dragstart',hold)
 for(const type of ['wheel','dblclick','keydown','pointerdown','touchstart'])$('map').addEventListener(type,hold,{passive:true,capture:true})
 const cars=icon?L.layerGroup().addTo(map):null
 let plotted=[]
 const spread=()=>spreadMotos(map,plotted,[point(pickup)])
 map.on('zoomend',spread)
 let nextCars=0,carTicket=0
 async function traffic(){
  if(!cars||driver)return
  const visible=()=>uid&&current&&Date.now()-current.timestamp<60000&&!document.hidden&&!preview&&mode==='home'&&!document.body.classList.contains('accountView')
  if(!visible()){carTicket++;nextCars=0;plotted=[];cars.clearLayers();return}
  if(Date.now()<nextCars)return
  nextCars=Date.now()+20000
  const ticket=++carTicket
  try{
   const result=await rpc('nearby',{lat:current.lat,lon:current.lng})
   if(ticket!==carTicket||!visible())return
   const previous=plotted.slice();plotted=[]
   nextCars=Date.now()+Math.max(10,result.refresh||20)*1000
   for(const v of result.vehicles){
    const pos=L.latLng(v.lat,v.lon)
    const taken=new Set(plotted.filter(x=>x.marker.getLatLng().distanceTo(pos)<90).map(x=>x.color))
    if(taken.has(v.color)){
     const warm=['amarillo','rosado','morado'],cool=['rojo','azul','verde'],neutral=['negro','blanco']
     v.color=(warm.includes(v.color)?warm:cool.includes(v.color)?cool:neutral).find(c=>!taken.has(c))||v.color
    }
    const closest=previous.filter(x=>x.color===v.color&&x.marker.getLatLng().distanceTo(pos)<400).sort((a,b)=>a.marker.getLatLng().distanceTo(pos)-b.marker.getLatLng().distanceTo(pos))[0]
    const m=closest?.marker||L.marker(pos,{interactive:false,keyboard:false,zIndexOffset:-200,icon:L.divIcon({className:'nearMoto',iconSize:[51,51],html:icon(v.color)})}).addTo(cars)
    if(closest){previous.splice(previous.indexOf(closest),1);clearTimeout(closest.timer);m.setLatLng(pos)}
    const entry={marker:m,color:v.color}
    entry.timer=setTimeout(()=>{cars.removeLayer(m);plotted=plotted.filter(x=>x!==entry);spread()},Math.max(0,v.remaining*1000))
    plotted.push(entry)
   }
   spread()
   for(const old of previous){clearTimeout(old.timer);cars.removeLayer(old.marker)}
  }catch{plotted=[];cars.clearLayers()}
 }
 if(cars&&!driver){setInterval(traffic,3000);document.addEventListener('visibilitychange',traffic)}
 const center=()=>map.containerPointToLatLng(map.getSize().divideBy(2).add([desktop()&&mode!=='adjust'?200:0,0]))
 function focus(p,z){
  map.setView(point(p),z,{animate:false})
  if(desktop()&&mode!=='adjust')map.panBy([-200,0],{animate:false})
 }
 function marker(p,key){
  const m=L.marker(point(p),{draggable:!preview&&!driver,title:p.name,icon:L.divIcon({className:'',iconSize:[38,38],iconAnchor:[19,44],html:'<div class="pin '+(key==='to'?'end':'')+'">'+svg(key==='to'?'pin':'user')+'</div>'})}).addTo(layer)
  if(preview||driver)return
  m.on('dragend',()=>set(key,manual(m.getLatLng().wrap(),key)))
  m.on('click',()=>find(key))
 }
 const manual=(p,key)=>({lat:p.lat,lng:p.lng,name:key==='to'?'Destino en el mapa':'Recojo en el mapa'})
 const resolving=new WeakMap()
 async function resolve(p){
  if(!unnamed(p))return
  if(resolving.has(p))return resolving.get(p)
  const owner=uid
  let done;resolving.set(p,new Promise(ok=>{done=ok}))
  p.name='Punto elegido';p.detail='Buscando dirección…'
  try{
   const query=new URLSearchParams({lat:p.lat.toFixed(4),lon:p.lng.toFixed(4),limit:4,radius:0.12})
   const response=await fetch('https://photon.komoot.io/reverse?'+query,{signal:AbortSignal.timeout(7500),referrerPolicy:'no-referrer'})
   const result=response.ok&&nearby((await response.json()).features)
   if(!result)throw Error()
   Object.assign(p,result)
  }catch{p.detail='Sin dirección · Agrega una referencia'}
  finally{resolving.delete(p);done()}
  if(owner!==uid)return
  if(uid&&recent.includes(p))write('recent:'+uid,recent)
  if(mode==='plan'||mode==='home'){
   const prev=mode
   show(prev,false)
  }
 }
 function remember(p){
  recent=[p,...recent.filter(r=>coords(r)!==coords(p))].slice(0,6)
  if(uid)write('recent:'+uid,recent)
 }
 function set(key,p){
  manualView=false
  geo++
  resolve(p)
  if(key==='from'){pickup=p;customPickup=p.name!=='Mi ubicación'}
  else {dest=p;remember(p)}
  show(dest?'plan':'home')
 }
 function draw(){
  const cls=document.body.classList
  if(cls.contains('accountView')&&!cls.contains('booking')&&!cls.contains('driverHome'))return
  if(cls.contains('driverHome')){
   map.invalidateSize({pan:false});layer.clearLayers()
   if(driverPoint)L.circleMarker(point(driverPoint),{radius:9,color:'white',fillColor:'#087747',fillOpacity:1}).addTo(layer)
   if(!manualView)map.setView(point(driverPoint||plaza),15,{animate:false});return
  }
  if(cls.contains('booking')&&preview){
   map.invalidateSize({pan:false});layer.clearLayers()
   const [a,b]=preview,curve=arc(a,b)
   L.polyline(curve,{color:'#41662d',weight:5,interactive:false}).addTo(layer)
   ;[a,b].forEach(([lat,lng],i)=>marker({lat,lng,name:i?'Llegada':'Recojo'},i?'to':'from'))
   if(!manualView)map.fitBounds(curve,{paddingTopLeft:[50,62],paddingBottomRight:[65,28],maxZoom:17,animate:false});return
  }
  map.invalidateSize({pan:false});layer.clearLayers()
  if(mode==='adjust'){focus((editing==='to'&&dest)||pickup,17);return}
  marker(pickup,'from')
  if(!dest){if(!manualView)focus(pickup,16);labelPosition();spread();return}
  marker(dest,'to')
  if(!manualView)map.fitBounds([point(pickup),point(dest)],{paddingTopLeft:[desktop()?465:46,90],paddingBottomRight:[48,60],maxZoom:17,animate:false})
 }
 let ticket=0
 function show(next,redraw=true){
  if(mode!==next)manualView=false
  mode=next
  $('city').classList.toggle('choosing',mode==='adjust')
  for(const n of ['home','plan','adjust'])$(n).hidden=n!==next
  $('aim').hidden=next!=='adjust'
  $('markerLabel').hidden=next!=='home'
  $('markerLabel').lastElementChild.textContent=pickup.name
  $('place').textContent=pickup===plaza?'Pachacámac':'Tu punto de recojo'
  $('recent').replaceChildren()
  const change=row($('recent'),'dot',pickup.name,'Cambiar punto de recojo',()=>find('from'))
  change.classList.add('changePickup')
  for(const p of recent.slice(0,2))row($('recent'),'clock',p.name,p.detail||'Ver en el mapa',()=>set('to',p))
  if(!recent.length&&pickup===plaza)row($('recent'),'gps','Usar mi ubicación','Permitir GPS para el recojo',locate)
  row($('recent'),'save','Mis direcciones',saved.length?saved.length+' guardadas':'Guardar y elegir lugares',addresses)
  if(next==='plan'){
   for(const [id,p] of [['from',pickup],['to',dest]]){
    const b=$(id);b.querySelector('span')?.remove()
    const s=document.createElement('span');s.textContent=label(p);b.append(s)
   }
   if(redraw){
    const current=++ticket
    coverage='';price=0;capacity()
    if(uid&&plan)plan({pickup:encode(pickup),destination:encode(dest),riders}).then(p=>{
     if(ticket!==current)return
     coverage=!p.covered?'Puntos fuera de cobertura.':p.warn?'Acceso especial · Solo vehículos autorizados.':''
     capacity()
    }).catch(()=>{})
    $('estimate').textContent=''
    if(uid&&quote)quote(pickup,dest).then(q=>{
     if(ticket!==current)return
     price=q.price||0;capacity()
     $('estimate').textContent=q.price?'Tarifa sugerida · S/ '+(q.price/100).toFixed(2):''
    }).catch(()=>{})
   }
   $('order').textContent='Solicitar'
  }
  if(redraw)draw()
 }
 new ResizeObserver(()=>{if(mode==='plan'||driver||preview)draw();else map.invalidateSize({pan:true,animate:false})}).observe($('terrain'))
 map.on('click',e=>{if(mode==='adjust')focus(e.latlng,map.getZoom())})
 map.on('movestart',()=>{$('markerLabel').hidden=true})
 function labelPosition(){
  const off=mode!=='home'||map.distance(center(),point(pickup))>12||$('map').clientHeight<320
  $('markerLabel').hidden=off
  $('terrain').classList.toggle('offCenter',off)
 }
 map.on('moveend',labelPosition)
 function locate(){
  if(!navigator.geolocation)return tell('Elige el punto manualmente en el mapa.')
  manualView=false
  const ticket=++geo;tell('Obteniendo ubicación…')
  navigator.geolocation.getCurrentPosition(({coords:c})=>{
   if(ticket!==geo)return
   const p={lat:c.latitude,lng:c.longitude,name:'Mi ubicación'}
   if(driver){driverPoint=p;draw()}else if(mode==='adjust')focus(p,17);else set('from',p)
   tell('Precisión aproximada de '+Math.round(c.accuracy)+' m. Revisa el punto.')
  },()=>{if(ticket===geo)tell('GPS no disponible. Elige el punto en el mapa.')},{enableHighAccuracy:true,timeout:12000})
 }
 $('locate').onclick=locate
 function find(key){
  geo++;editing=key
  $('findTitle').textContent=key==='from'?'Punto de recojo':'¿A dónde vamos?'
  $('address').value='';$('results').replaceChildren()
  for(const p of [...saved,...recent,plaza].slice(0,6))row($('results'),'pin',p.name,p.detail||'Ver en el mapa',()=>select(p))
  $('finder').showModal();$('address').focus()
 }
 function select(p){$('finder').close();set(editing,p)}
 $('dismiss').onclick=()=>$('finder').close()
 $('finder').onclose=()=>search?.abort()
 $('where').onclick=$('to').onclick=()=>find('to')
 $('markerLabel').onclick=$('from').onclick=() =>find('from')
 $('choose').onclick=()=>{
  $('finder').close();show('adjust')
 }
 $('back').onclick=()=>show(dest?'plan':'home')
 $('confirmPoint').onclick=()=>{
  const p=manual(center().wrap(),editing)
  set(editing,p)
 }
 $('clear').onclick=()=>{dest=null;show('home')}
 $('query').onsubmit=async e=>{
  e.preventDefault();search?.abort();const ac=search=new AbortController()
  const box=$('results'),q=$('address').value.trim()
  if(q.length<3)return
  box.textContent='Buscando en Lima…'
  const timeout=setTimeout(()=>ac.abort(),10000)
  try{
   const hits=await searchLocal(q,pickup,ac.signal)
   if(search!==ac)return
   box.replaceChildren()
   for(const p of hits)row(box,'pin',p.name,p.detail||'Ver en el mapa',()=>select(p))
   if(!box.childElementCount)box.textContent='Sin resultados. Prueba otra calle o elige en el mapa.'
  }catch{if(search===ac)box.textContent='Buscador no disponible. Elige el punto en el mapa.'}
  finally{clearTimeout(timeout)}
 }
 $('order').onclick=async()=>{
  if(unnamed(pickup)||unnamed(dest)){
   const a=pickup,b=dest
   await Promise.all([resolve(a),resolve(b)])
   if(a!==pickup||b!==dest)return
   for(const p of [a,b])if(unnamed(p)){
    const ref=(await ask(p===a?'Indica una calle o referencia para el recojo':'Indica una calle o referencia para la llegada',{input:''}))?.trim()
    if(!ref||ref.length<3)return tell('Escribe una referencia para ubicar el punto.')
    p.name=ref.slice(0,60);p.detail=''
   }
   remember(b);show('plan',false)
  }
  if(map.distance(point(pickup),point(dest))<10)return tell('Elige dos puntos distintos.')
  if(!uid){keepPlan();sessionStorage.setItem('returnToOrder','1');return account('login')}
  if(!$('active').hidden)return account('market')
  request(encode(pickup),encode(dest),riders)
 }
 function list(title){
  $('list').classList.toggle('accountList',['Mis direcciones','Notificaciones'].includes(title))
  $('listTitle').textContent=title;$('items').replaceChildren()
  if(!$('list').open)$('list').showModal()
  return $('items')
 }
 $('listMenu').onclick=()=>{$('list').close();$('menu').click()}
 $('closeList').onclick=()=>$('list').close()
 let revision=null,fetchId=0,saving=false
 async function syncPlaces(open=false){
  const id=uid,seq=++fetchId
  if(!id||!rpc||saving)return
  try{
   const data=await rpc('my_data')
   if(seq!==fetchId||uid!==id)return
   saved=data.addresses.filter(valid);revision=data.revision
   if(open&&$('list').open&&$('listTitle').textContent==='Mis direcciones')addresses(false)
   else if(mode==='home')show(mode,false)
  }catch{if(open)tell('Sin conexión. Vuelve a abrir Mis direcciones.')}
 }
 function addresses(refresh=true){
  if(!uid)return account('login')
  const box=list('Mis direcciones')
  box.textContent='Agrega aquí tus direcciones frecuentes'
  if(refresh)syncPlaces(true)
  if(revision===null){row(box,'save','Actualizar','Consultar direcciones de la cuenta',()=>syncPlaces(true));return}
  const version=revision,id=uid
  async function persist(items,imported=false){
   if(saving||uid!==id)return
   saving=true;fetchId++
   try{
    const data=await rpc('addresses',{items,revision:version})
    if(uid!==id)return
    saved=data.addresses;revision=data.revision
    if(imported)localStorage.removeItem('saved:'+uid)
    show(mode,false)
    if($('list').open&&$('listTitle').textContent==='Mis direcciones')addresses(false)
   }catch{if(uid===id)box.textContent='No se guardó. Vuelve a abrir Mis direcciones para consultar la última versión.'}
   finally{saving=false}
  }
  const legacy=read('saved:'+uid,[])
  if(Array.isArray(legacy)&&legacy.some(valid))row(box,'save','Importar direcciones de este dispositivo','Se conservarán las de tu cuenta.',()=>{
   const merged=saved.slice()
   for(const p of legacy.filter(valid))if(!merged.some(r=>coords(r)===coords(p)&&r.name===p.name))merged.push(p)
   persist(merged,true)
  })
  for(const [i,p] of saved.entries()){
   const line=document.createElement('div');line.className='placeLine';box.append(line)
   row(line,'save',p.name,p.detail||'Ver en el mapa',()=>{$('list').close();set('to',p)})
   row(line,'pin','Editar','',async()=>{
    const name=(await ask('Nombre de la dirección',{input:p.name}))?.trim()
    if(name)persist(saved.map((r,j)=>i===j?{...p,name:name.slice(0,48)}:r))
   })
   const del=row(line,'close','','',async()=>{if(await ask('¿Eliminar '+p.name+'?'))persist(saved.filter((_,j)=>j!==i))})
   del.className='plain';del.setAttribute('aria-label','Eliminar '+p.name)
  }
  for(const p of [pickup,dest].filter(Boolean)){
   if(!saved.some(r=>coords(r)===coords(p)))row(box,'plus',p===pickup?'Guardar recojo':'Guardar destino',label(p),async()=>{
    const name=(await ask('Nombre de la dirección',{input:p.name}))?.trim()
    if(name)persist([{lat:p.lat,lng:p.lng,name:name.slice(0,48),detail:label(p)},...saved])
   })
  }
  if(recent.some(unnamed))row(box,'pin','Identificar recientes','Consultar puntos sin nombre en Photon',async()=>{
   $('list').close()
   for(const p of recent.filter(unnamed))await resolve(p)
  })
  if(recent.length)row(box,'close','Borrar recientes','',()=>{recent=[];if(uid)write('recent:'+uid,[]);show(mode);addresses()})
 }
 $('menu').onclick=()=>{
  const d=$('drawer'),box=$('drawerBody');box.replaceChildren()
  const add=(i,t,fn,s='')=>row(box,i,t,s,()=>{d.close();fn()})
  add('user',uid?'Mi perfil':'Iniciar sesión',()=>account('personal'),uid?$('name').textContent:'Ingresar o registrarme').classList.add('arrow')
  const notifications=()=>add('bell','Notificaciones',()=>{
   if(!uid)return account('login')
   const alerts=list('Notificaciones'),cases=document.createElement('div')
   alerts.append(cases)
   rpc('notices').then(rows=>{
    for(const t of rows){
     const label=({incident:'Incidente',found:'Objeto encontrado',lost:'Objeto olvidado'})[t.kind]
     if(!t.ride){row(cases,'bell','Ayuda de seguridad · '+t.state,'',()=>{$('list').close();account('security')});continue}
     row(cases,'bell',label+' · '+t.state,address(t.destination),()=>{$('list').close();account(driver?'history':'passengerHistory')})
    }
   }).catch(()=>cases.textContent='No se pudieron consultar los reportes.')
   if(driver){
    rpc('my_vehicle').then(v=>{if(v.change)row(cases,'bike','Cambio de vehículo · '+v.change,v.note||'',()=>{$('list').close();account('personal')})}).catch(()=>{})
    return
   }
   for(const id of ['verified','notice','progress','status']){
    if(native&&id==='progress')continue
    if((id==='status'&&$('active').hidden)||(id==='progress'&&$('progress').textContent.startsWith('Nueva')))continue
    if($(id).textContent)row(alerts,'bell',$(id).textContent,'',()=>{$('list').close();account(id==='progress'?'driver':id==='verified'?'personal':'trip')})
   }
  })
  if(driver){
   for(const [icon,text,view] of [['clock','Historial de servicios','history'],['save','Mis ingresos','earnings'],['bike','Programa de buenos conductores','academy']])add(icon,text,()=>account(view))
   notifications();add('shield','Seguridad',()=>account('security'))
   add('user','Cerrar sesión',()=>$('logout').click())
   d.showModal();return
  }
  add('clock','Historial de viajes',()=>account(uid?'passengerHistory':'login'))
  for(const [i,t] of [['food','Envío de comida'],['box','Entregas']])add(i,t,()=>list(t).textContent='Servicio todavía no disponible en Pachacámac.','Próximamente')
  add('save','Mis direcciones',addresses)
  notifications()
  add('shield','Seguridad',()=>account('security'))
  if(uid&&!native&&(!$('review').hidden||!$('mfa').hidden)){
   add('shield','Panel de operaciones',()=>account($('review').hidden?'security':'review'),$('review').hidden?'Validar segundo factor':'Zonas, tarifas y flota')
  }
  if(!native)add('bike','Descargar para Android',()=>{
   const target=list('Descargar para Android')
   const release=document.createElement('a')
   release.href='/descargas/'
   release.textContent='Descargar APK'
   const warning=document.createElement('p')
   warning.textContent='Prueba cerrada. Descarga para Android o entra desde la web.'
   target.append(warning,release)
  })
  if(uid)add('user','Cerrar sesión',()=>$('logout').click())
  if(!native){const drive=add('bike','Modo conductor',()=>account('driver'));drive.id='drive';drive.className=''}
  d.showModal()
 }
 for(const d of document.querySelectorAll('dialog'))d.addEventListener('click',e=>{
  const r=d.getBoundingClientRect()
  if(e.target===d&&(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom))d.close()
 })
 $('map').addEventListener('finished',()=>{
  geo++;customPickup=false;dest=preview=null;pickup=current&&Date.now()-current.timestamp<60000?{...current}:plaza;riders=1;editing='to';capacity()
  sessionStorage.removeItem('city-draft')
  $('goMap').onclick()
 })
 $('goMap').onclick=()=>{
  if(document.body.classList.contains('signedOut'))return
  if(driver)return account('driver')
  preview=null;follow();document.body.classList.remove('booking','driverHome')
  sessionStorage.removeItem('returnToOrder');document.body.classList.remove('accountView');show(dest?'plan':'home')}
 show(dest?'plan':'home')
 return id=>{
  if(uid!==id){
   manualView=false;uid=id;current=null;follow();saved=[];revision=null;syncPlaces();recent=uid?read('recent:'+uid,[]).filter(valid):[]
   if(uid&&dest)remember(dest)
   for(const p of recent.filter(unnamed)){p.name='Punto elegido';p.detail='Identificar en Mis direcciones'}


  }
  show(dest?'plan':'home')
  return dest?[encode(pickup),encode(dest),riders]:null
 }
}

const plain=s=>s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim()
export function street(q){
 return plain(q).replace(/^(?:[gj]iron|jr|jir|av|avda|avenida|calle|cl|psje|pasaje)(?:[.]|\s)+/,'').replace(/\s+/g,' ').trim()
}
export async function searchLocal(q,anchor,signal){
 const base=street(q)||q
 const canonical=q.replace(/^(?:gir[oó]n|jr|jir)\.?\s+/i,'Jirón ')
 const lat=+anchor.lat.toFixed(2),lon=+anchor.lng.toFixed(2)
 const local=[lon-.048,lat-.048,lon+.048,lat+.048].map(n=>n.toFixed(3)).join(',')
 const all=new Map()
 async function find(term,bbox){
  const url=new URL('https://photon.komoot.io/api/')
  url.search=new URLSearchParams({q:term,lat,lon,bbox,limit:15})
  const r=await fetch(url,{signal,referrerPolicy:'no-referrer'})
  if(!r.ok)throw Error()
  for(const {properties:v,geometry:g} of (await r.json()).features){
   const [lng,y]=g.coordinates
   const name=v.name||[v.street,v.housenumber].filter(Boolean).join(' ')
   const detail=[...new Set([v.name?v.street:null,v.locality,v.district,v.city,v.county].filter(Boolean))].join(', ')
   const p={lat:y,lng,name,detail}
   if(!name||!valid(p))continue
   const km=111*Math.hypot(y-anchor.lat,(lng-anchor.lng)*.98)
   const match=street(name)===base||street(v.street||'')===base
   if(/^\d+$/.test(base)&&!match)continue
   const key=street(name)+':'+y.toFixed(4)+':'+lng.toFixed(4)
   all.set(key,{...p,score:km+(match?0:3)+(plain(detail).includes('pachacamac')&&Math.abs(anchor.lat-plaza.lat)<.08?0:1)})
  }
 }
 await find(canonical,local)
 if(![...all.values()].some(p=>street(p.name)===base)&&plain(canonical)!==base&&!/^\d+$/.test(base))await find(base,local).catch(()=>{})
 if(!all.size)await find(/^\d+$/.test(base)?canonical:base,'-77.35,-12.65,-76.45,-11.6')
 return [...all.values()].sort((a,b)=>a.score-b.score).slice(0,8)
}

export function ask(text,{title='MotoDriver',yes='Continuar',input,choices,notice=false}={}){
 return new Promise(resolve=>{
  const d=document.createElement('dialog');d.className='mdPrompt'
  const add=(tag,label='')=>{const el=document.createElement(tag);el.textContent=label;d.append(el);return el}
  add('h2',title);add('p',text)
  let select,field
  if(choices){select=add('select');for(const label of choices)select.add(new Option(label,label))}
  if(input!==undefined||choices){
   field=add('textarea');field.maxLength=360;field.value=input||'';field.placeholder='Escribe aquí'
   if(choices){select.onchange=()=>field.hidden=select.value!==choices.at(-1);select.onchange()}
  }
  let value=null
  add('button',yes).onclick=()=>{
   value=select&&field.hidden?select.value:field?field.value.trim():true
   if(!value){field.focus();return}
   d.close()
  }
  if(!notice){const b=add('button','Cancelar');b.className='alt';b.onclick=()=>d.close()}
  d.onclose=()=>{d.remove();resolve(value)}
  document.body.append(d);d.showModal()
 })
}
