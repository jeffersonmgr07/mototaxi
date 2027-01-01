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
  fill($('rules'),payload.config)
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
 $('rules').onsubmit=e=>{e.preventDefault();run(async()=>{await report('settings',Object.fromEntries(new FormData(e.target)));return 'Límites guardados.'})}
 function showRange(){
  const fare=$('verdeFare')
  $('verdeGuide').hidden=!$('sector').value.startsWith('Quebrada Verde')
  const minimum=Math.ceil(Math.round(fare.valueAsNumber*100)*8/100)/10
  $('verdeRange').textContent=(!fare.value||!fare.validity.valid)?'Ingresa un monto entre S/ 5 y S/ 6.':'Con 20 % de descuento, el pasajero puede ofrecer desde S/ '+minimum.toFixed(2)+'.'
 }
 $('sector').onchange=$('verdeFare').oninput=showRange
 showRange()
 $('focusArea').onclick=()=>run(async()=>{
  const name=$('sector').value
  const res=await fetch('https://photon.komoot.io/api/?bbox=-77.35,-12.65,-76.45,-11.6&limit=1&q='+encodeURIComponent(name+', Lima, Perú'))
  const pt=(await res.json()).features[0]?.geometry.coordinates
  if(!pt)return 'No se encontró el sector. Ubícalo manualmente.'
  map.setView([pt[1],pt[0]],name==='Lima'?11:14)
  return 'Verifica la zona antes de dibujar.'
 })
 const colors={urbana:'green',comercial:'blue',rural:'#bf9800',alejada:'orange',pendiente:'red',difícil:'purple',cerrada:'#333'}
 function fill(form,obj){
  for(const [key,value] of Object.entries(obj))if(form.elements.namedItem(key))form.elements.namedItem(key).value=value??''
 }
 function draw(){
  handles.clearLayers()
  preview.setLatLngs(points)
  points.forEach((pt,i)=>{
   const m=L.marker(pt,{draggable:true,icon:L.divIcon({className:'corner',iconSize:[16,16]})}).addTo(handles)
   m.on('dragend',()=>{points[i]=m.getLatLng();draw()})
  })
  $('polygon').value=points.length>=3?JSON.stringify(preview.toGeoJSON().geometry):''
 }
 function load(g){
  if(g.type==='Feature')g=g.geometry
  if(g.type!=='Polygon'||g.coordinates.length!==1||g.coordinates[0].length<4)throw Error('Usa un Polygon simple en GeoJSON.')
  points=g.coordinates[0].slice(0,-1).map(([x,y])=>L.latLng(y,x));draw();map.fitBounds(preview.getBounds())
 }
 function render(result){
  config=result;areas.clearLayers();fill($('price'),result.price)
  $('pairs').replaceChildren()
  for(const a of result.areas||[]){
   const layer=L.geoJSON(a.geometry,{color:colors[a.kind],opacity:a.active?1:.4}).addTo(areas)
   const tag=document.createElement('span');tag.textContent=a.code
   layer.bindTooltip(tag).on('click',()=>{
    fill($('area'),a);$('enabled').checked=a.active;$('attrs').value=JSON.stringify(a.attributes);load(a.geometry)
    $('roadAccess').value=a.attributes.acceso||''
    $('returnDemand').value=a.attributes.retorno||''
    $('specialPermit').checked=String(a.attributes.requiere_permiso)==='true'
   })
  }
  for(const c of result.pairs||[]){
   const b=document.createElement('button');b.textContent=c.origin+' → '+c.destination
   b.onclick=()=>fill($('pair'),c);$('pairs').append(b)
  }
 }
 root.ontoggle=()=>{
  if(!root.open)return
  if(!map){
   map=L.map('editor').setView([-12.17,-76.86],11)
   L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{attribution:'© OpenStreetMap contributors'}).addTo(map)
   areas=L.layerGroup().addTo(map);preview=L.polygon([],{interactive:false,color:'#111'}).addTo(map);handles=L.layerGroup().addTo(map)
   map.on('click',e=>{points.push(e.latlng);draw()})
  }
  map.invalidateSize();run(async()=>render(await rpc('list')))
 }
 $('undo').onclick=()=>{points.pop();draw()}
 $('blank').onclick=()=>{points=[];draw();$('area').reset()}
 $('import').onclick=()=>{try{load(JSON.parse($('polygon').value))}catch{ask('Revisa el polígono GeoJSON.')}}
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
   if(op==='area'){
    data.active=$('enabled').checked
    try{data.geometry=JSON.parse(data.geometry);data.attributes=JSON.parse(data.attributes)}catch{return 'Revisa GeoJSON y atributos.'}
   }
   if(op==='area'){
    if(!data.attributes||Array.isArray(data.attributes)||typeof data.attributes!=='object')return 'Los atributos deben ser un objeto JSON.'
    data.attributes.acceso=$('roadAccess').value||data.attributes.acceso||''
    data.attributes.retorno=$('returnDemand').value||data.attributes.retorno||''
    data.attributes.requiere_permiso=$('specialPermit').checked
   }
   render(await rpc(op,data));return 'Configuración guardada.'
  })
 }
 return (a,b)=>rpc('quote',{x:a.lng,y:a.lat,lon:b.lng,lat:b.lat})
}
