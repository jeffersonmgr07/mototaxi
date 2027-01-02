import {ask} from './city.js'
export function territory(api,run){
 const $=id=>document.getElementById(id), root=$('zones')
 const rpc=(op,data={})=>api('/rest/v1/rpc/moto_territory',{op,data})
 if(!root)return (a,b)=>rpc('quote',{x:a.lng,y:a.lat,lon:b.lng,lat:b.lat})
 let map,areas,points=[],preview,handles,config
 async function benchmarks(sample){
  const sector=$('district').value
  const data=sample||{sector}
  const rows=await api('/rest/v1/rpc/moto_calibration',{data})
  if(sector!==$('district').value)return
  const box=$('references');box.replaceChildren()
  const soles=n=>'S/ '+(n/100).toFixed(2)
  if(!rows.length)box.textContent='Sin mediciones en '+sector+'. Registra precios y recorridos comprobados en campo.'
  for(const r of rows){
   const card=document.createElement('article'),name=document.createElement('b'),info=document.createElement('p'),source=document.createElement('small')
   name.textContent=r.origin+' → '+r.arrival
   info.textContent=[r.low?soles(r.low)+(r.high!==r.low?' a '+soles(r.high):''):'Sin tarifa',r.km?r.km+' km en promedio':'',r.median?'Mediana redondeada '+soles(r.median):''].filter(Boolean).join(' · ')
   source.textContent=r.confidence+' · '+r.samples+' registro(s) · '+r.source
   card.append(name,info,source);box.append(card)
  }
 }
 $('bench').ontoggle=()=>{if($('bench').open)run(()=>benchmarks())}
 $('district').onchange=()=>run(()=>benchmarks())
 $('sample').onsubmit=e=>{
  e.preventDefault()
  const data=Object.fromEntries(new FormData(e.target));data.price=Math.round(Number(data.price)*100)
  run(async()=>{await benchmarks(data);e.target.elements.namedItem('price').value='';return 'Observación registrada. No modifica tarifas activas.'})
 }
 const report=async(op='stats',data={})=>{
  const payload=await api('/rest/v1/rpc/moto_market',{op,data})

  const box=$('metrics');box.replaceChildren()
  if(!payload.rows.length)box.textContent='Sin búsquedas registradas. Las tarifas se mantienen sin cambios.'
  for(const r of payload.rows){
   const card=document.createElement('article')
   const title=document.createElement('b')
   title.textContent=(r.origin_area||'Sin zona')+' → '+(r.end_area||'Sin zona')
   const info=document.createElement('p')
   info.textContent=r.searches+' búsquedas · '+r.assigned+' asignadas · '+r.finished+' servicios terminados'+(r.finished?' · Promedio S/ '+(r.paid/100).toFixed(2)+' · Diferencia frente a referencia S/ '+(r.difference/100).toFixed(2):'')
   const advice=document.createElement('small')
   advice.textContent=(!r.origin_area||!r.end_area)?'Define ambas zonas para comparar la ruta.':
    r.finished<30?'Muestra inicial · '+(30-r.finished)+' servicios más para revisar':
    Math.abs(r.difference)>=50?'Revisar diferencia de S/ '+(r.difference/100).toFixed(2)+' por unidad. Validar con datos de campo.':'Diferencia inferior a S/ 0.50. Mantener en observación.'
   card.append(title,info,advice);box.append(card)
  }
 }
 $('analytics').ontoggle=()=>{if($('analytics').open)run(()=>report())}
 let discount=20
 document.addEventListener('discountChanged',e=>{discount=e.detail;showRange();simulate()})
 function showRange(){
  const fare=$('verdeFare')
  $('verdeGuide').hidden=!$('sector').value.startsWith('Quebrada Verde')
  if(discount==null){$('verdeRange').textContent='No se pudo verificar el descuento vigente.';return}
  const minimum=Math.ceil(Math.round(fare.valueAsNumber*100)*(100-discount)/1000)/10
  $('verdeRange').textContent=(!fare.value||!fare.validity.valid)?'Ingresa un monto entre S/ 5 y S/ 6.':'Con '+discount+' % de descuento, el pasajero puede ofrecer desde S/ '+minimum.toFixed(2)+'.'
 }
 $('sector').onchange=$('verdeFare').oninput=showRange
 showRange()
 const centers=[[-12.22991,-76.85946,15],[-12.211,-76.87497,16],[-12.13,-76.87,13],[-12.05,-77.04,11]]
 const qv='Quebrada Verde · Zona alta'
 const field=(id,key)=>$(id).elements.namedItem(key)
 const money=['extra','fixed','base','rate1','rate2','rate3']
 const soles=n=>'S/ '+(n/100).toFixed(2)
 let editing='',dirty=false
 function focus(){
  const [lat,lng,zoom]=centers[$('sector').selectedIndex]
  map.setView([lat,lng],zoom,{animate:false});showRange()
 }
 $('sector').onchange=$('focusArea').onclick=focus
 $('verdeFare').oninput=showRange
 function pane(tab){
  for(const [key,id] of Object.entries({shapeTab:'shapePane',routeTab:'routePane',ratesTab:'price'})){
   $(key).setAttribute('aria-pressed',key===tab)
   $(id).hidden=key!==tab
   $(key).onclick=()=>pane(key)
  }
 }
 pane('shapeTab')
 const title=()=>$('saveTitle').textContent=$('enabled').checked?'Guardar y activar':editing?'Guardar zona inactiva':'Guardar borrador'
 $('area').oninput=()=>{dirty=true;title()}
 async function discard(){
  return !dirty||await ask('Hay cambios sin guardar en el perímetro o los datos. ¿Quieres descartarlos?',{title:'Cambiar de zona',yes:'Descartar'})
 }
 async function reset(verde){
  if(!await discard())return
  editing='';$('area').reset();points=[];draw();title();pane('shapeTab')
  if(verde){
   focus();field('area','code').value=qv;field('area','kind').value='pendiente'
   $('roadAccess').value='Difícil';field('area','priority').value=10
  }
  dirty=verde
 }
 $('prepare').onclick=()=>reset(true)
 $('blank').onclick=()=>reset(false)
 function simulate(){
  const route=Object.fromEntries(new FormData($('pair'))),p=config?.price
  const dest=config?.areas?.find(a=>a.code===route.destination)
  const out=$('simulation'),k=+route.km
  if(discount==null){out.textContent='No se pudo verificar el descuento vigente.';return}
  if(!p||!dest||!route.origin){out.textContent='Selecciona ambas zonas para simular.';return}
  if(dest.kind==='cerrada'||config.areas.some(a=>a.code===route.origin&&a.kind==='cerrada')){out.textContent='Hay una zona cerrada en esta ruta.';return}
  if(!route.fixed&&!route.km){out.textContent='Completa el precio fijo o los kilómetros.';return}
  if(route.km&&(k<=0||k>p.max_km)){out.textContent='Distancia fuera del límite configurado.';return}
  const raw=route.fixed?Math.round(+route.fixed*100):p.base+Math.max(0,Math.min(k,3)-p.included)*p.rate1+Math.max(0,Math.min(k,5)-3)*p.rate2+Math.max(0,k-5)*p.rate3
  const total=50*Math.ceil((Math.max(p.base,raw)+dest.extra-1e-7)/50)
  out.textContent='Simulación por unidad · '+soles(total)+' · Oferta mínima '+soles(Math.ceil(total*(100-discount)/1000)*10)+' · Incluye '+soles(dest.extra)+' de recargo. La cobertura depende de los puntos del viaje.'
 }
 $('pair').oninput=simulate
 field('pair','destination').onchange=()=>{
  if(field('pair','destination').value===qv&&$('verdeFare').checkValidity()&&$('verdeFare').value)field('pair','fixed').value=$('verdeFare').value
  simulate()
 }
 const colors={urbana:'green',comercial:'blue',rural:'#bf9800',alejada:'orange',pendiente:'red',difícil:'purple',cerrada:'#333'}
 function fill(form,obj){
  for(const [key,value] of Object.entries(obj))if(form.elements.namedItem(key))form.elements.namedItem(key).value=value!=null&&money.includes(key)?(value/100).toFixed(2):value??''
 }
 function draw(){
  handles.clearLayers()
  const m=points.map(q=>map.project(q,18))
  const pixels=m.reduce((a,q,i)=>{const b=m[(i+1)%m.length];return a+q.x*b.y-b.x*q.y},0)
  const scale=40075016.69*Math.cos((points[0]?.lat||0)*Math.PI/180)/(256*2**18)
  $('measure').textContent=points.length+' vértices · '+(m.length<3?'Mínimo 3':(Math.abs(pixels)*scale**2/20000).toFixed(2)+' ha aprox.')
  preview.setLatLngs(points)
  points.forEach((pt,i)=>{
   const m=L.marker(pt,{draggable:true,icon:L.divIcon({className:'corner',iconSize:[16,16]})}).addTo(handles)
   m.on('dragend',()=>{dirty=true;points[i]=m.getLatLng();draw()})
  })
  $('polygon').value=points.length>=3?JSON.stringify(preview.toGeoJSON().geometry):''
 }
 function load(g){
  if(g.type==='Feature')g=g.geometry
  if(g.type!=='Polygon'||g.coordinates.length!==1||g.coordinates[0].length<4||g.coordinates[0].length>2000||g.coordinates[0].some(([x,y])=>!Number.isFinite(x)||!Number.isFinite(y)||x< -77.35||x> -76.45||y< -12.65||y> -11.6)||String(g.coordinates[0][0])!==String(g.coordinates[0].at(-1)))throw Error('Usa un Polygon simple en GeoJSON.')
  points=g.coordinates[0].slice(0,-1).map(([x,y])=>L.latLng(y,x));draw();map.fitBounds(preview.getBounds())
 }
 function render(result){
  config=result;areas.clearLayers();fill($('price'),result.price)
  $('pairs').replaceChildren();$('saved').replaceChildren()
  for(const key of ['origin','destination']){
   const el=field('pair',key),old=el.value
   el.replaceChildren(new Option('Selecciona una zona',''))
   for(const a of result.areas||[])el.add(new Option(a.code,a.code))
   el.value=old
  }
  simulate()
  for(const a of result.areas||[]){
   const layer=L.geoJSON(a.geometry,{color:colors[a.kind],opacity:a.active?1:.4}).addTo(areas)
   const tag=document.createElement('span');tag.textContent=a.code
   const btn=document.createElement('button')
   btn.textContent=a.code+(a.active?' · Activa':' · Borrador');btn.className='alt';$('saved').append(btn)
   btn.onclick=async()=>{
    if(!await discard())return
    pane('shapeTab');editing=a.code;dirty=false
    fill($('area'),a);$('enabled').checked=a.active;$('attrs').value=JSON.stringify(a.attributes);load(a.geometry)
    $('roadAccess').value=a.attributes.acceso||''
    $('returnDemand').value=a.attributes.retorno||''
    $('specialPermit').checked=String(a.attributes.requiere_permiso)==='true'
    title()
   }
   layer.bindTooltip(tag).on('click',()=>btn.click())
  }
  for(const c of result.pairs||[]){
   const b=document.createElement('button');b.textContent=c.origin+' → '+c.destination
   b.onclick=()=>{fill($('pair'),c);simulate()};$('pairs').append(b)
  }
 }
 root.addEventListener('openEditor',()=>{
  if(!map){
   map=L.map('editor').setView([-12.17,-76.86],11)
   L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{attribution:'© OpenStreetMap contributors'}).addTo(map)
   areas=L.layerGroup().addTo(map);preview=L.polygon([],{interactive:false,color:'#111'}).addTo(map);handles=L.layerGroup().addTo(map)
   map.doubleClickZoom.disable()
   map.on('click',e=>{if(!$('shapePane').hidden){dirty=true;points.push(e.latlng);draw()}})
   new ResizeObserver(()=>map.invalidateSize()).observe($('editor'))
   focus();draw()
  }
  map.invalidateSize();if(!config)run(async()=>render(await rpc('list')))
 })
 $('undo').onclick=()=>{dirty=true;points.pop();draw()}

 $('import').onclick=()=>{try{load(JSON.parse($('polygon').value));dirty=true}catch{ask('Revisa el polígono GeoJSON.')}}
 $('export').onclick=()=>{
  if(!config)return
  const a=document.createElement('a')
  a.href=URL.createObjectURL(new Blob([JSON.stringify({type:'FeatureCollection',features:(config.areas||[]).map(({geometry,...properties})=>({type:'Feature',geometry,properties}))})],{type:'application/geo+json'}))
  a.download='zonas.geojson';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),5000)
 }
 for(const op of ['area','price','pair'])$(op).onsubmit=e=>{
  e.preventDefault()
  const data=Object.fromEntries(new FormData($(op)))
  run(async()=>{
   if(!config)return 'Vuelve a abrir Zonas y tarifas para cargar los datos.'
   for(const key of money)if(data[key])data[key]=Math.round(+data[key]*100)
   if(op==='area'){
    data.code=data.code.trim()
    if(points.length<3)return 'Marca como mínimo tres vértices.'
    if(data.geometry!==JSON.stringify(preview.toGeoJSON().geometry))return 'Pulsa Ver polígono para comprobar la geometría antes de guardar.'
    if(data.code.length<2)return 'Ingresa un nombre de zona de al menos dos caracteres.'
    if(data.code!==editing&&config.areas?.some(a=>a.code===data.code))return 'Ese nombre ya existe. Selecciona la zona guardada para editarla.'
    data.active=$('enabled').checked
    try{data.geometry=JSON.parse(data.geometry);data.attributes=JSON.parse(data.attributes)}catch{return 'Revisa GeoJSON y atributos.'}
   }
   if(op==='area'){
    if(!data.attributes||Array.isArray(data.attributes)||typeof data.attributes!=='object')return 'Los atributos deben ser un objeto JSON.'
    data.attributes.acceso=$('roadAccess').value
    data.attributes.retorno=$('returnDemand').value
    data.attributes.requiere_permiso=$('specialPermit').checked
   }
   if(op==='pair'&&!data.fixed&&!data.km)return 'Ingresa los kilómetros o una tarifa fija.'
   const active=code=>config.areas?.some(a=>a.active&&a.code===code)
   const changesLive=op==='price'||(op==='area'?(data.active||active(data.code)):active(data.origin)&&active(data.destination))
   if(changesLive&&!await ask('Esto puede cambiar precios y restringir solicitudes fuera de las zonas y rutas habilitadas. Verifica cobertura, recorridos y vehículos antes de continuar.',{title:'Aplicar cambios en operación',yes:'Aplicar cambios'}))return
   const button=e.submitter
   if(button?.disabled)return
   if(button)button.disabled=true
   try{render(await rpc(op,data))}finally{if(button)button.disabled=false}
   if(op==='area'){editing=data.code;dirty=false;title()}
   return op==='area'&&!data.active?'Zona guardada como borrador.':'Configuración guardada.'
  })
 }
 return (a,b)=>rpc('quote',{x:a.lng,y:a.lat,lon:b.lng,lat:b.lat})
}
