const $=id=>document.getElementById(id)
function put(parent,tag,text,cls=''){
 const item=document.createElement(tag);item.textContent=text;item.className=cls;parent.append(item);return item
}
export function community(api,run,home,icon){
 const rpc=(op,data={})=>api('/rest/v1/rpc/moto_service',{op,data})
 const box=$('peer'),reviews=$('ratings')
 let generation=0
 function clear(){
  generation++;box.replaceChildren();box.hidden=true
 }
 const dialog=put(document.body,'dialog','','reviewSheet')
 const skipped=new Set()
 let queue=[],batch=0
 function reset(){
  clear();queue=[];skipped.clear();batch=0
  if(dialog.open)dialog.close()
 }
 function dismiss(){
  if(dialog.dataset.id)skipped.add(dialog.dataset.id)
  dialog.close();nextReview()
 }
 dialog.oncancel=e=>{e.preventDefault();dismiss()}
 async function pending(){
  if(dialog.open)return
  const stamp=generation,trips=await rpc('pending')
  if(dialog.open||stamp!==generation)return
  reviews.replaceChildren()
  queue=trips.filter(t=>!skipped.has(t.id)&&(!globalThis.Vault?.role||!!t.passenger===(window.Vault.role()==='passenger')))
  batch=queue.length
  if(batch)nextReview()
 }
 function nextReview(){
  while(queue.length){
   const t=queue.shift()
   if(globalThis.Vault?.role&&!!t.passenger!==(window.Vault.role()==='passenger'))continue
   if(skipped.has(t.id)||dialog.open)continue
   dialog.replaceChildren();dialog.dataset.id=t.id
   const close=put(dialog,'button','×','closeReview');close.setAttribute('aria-label','Omitir valoración');close.onclick=dismiss
   const form=put(dialog,'form','')
   const title=put(form,'h2',t.passenger?'Califica al conductor':'Califica al pasajero')
   const summary=put(form,'div','')
   if(batch>1)put(summary,'small','Valoración '+(batch-queue.length)+' de '+batch)
   put(summary,'small',t.passenger?'Tu última carrera fue a':'Este servicio fue a')
   put(summary,'b',t.destination.split(' (')[0])
   {
    put(summary,'strong',t.passenger?'Datos del conductor':'Datos del cliente')
    api('/rest/v1/rpc/moto_market',{op:'rating_info',data:{ride:t.id}}).then(info=>{
     if(!info)return
     const photo=put(summary,'span','','driverFace')
     if(info.avatar?.startsWith('data:image/jpeg;base64,'))put(photo,'img','').src=info.avatar
     else if(t.passenger&&icon)photo.innerHTML=icon(info.unit?.color)
     else photo.textContent=(info.name||'P')[0]
     put(summary,'span',!t.passenger?(info.name||'Pasajero'):[info.name||'Conductor','Mototaxi',info.unit?.model,info.unit?.plate].filter(Boolean).join(' · '))
    }).catch(()=>put(summary,'small','Datos no disponibles.'))
   }
   let stars=0
   const bar=put(form,'div','','stars'),tags=put(form,'div','','chips'),note=put(form,'textarea','')
   note.hidden=true;note.maxLength=350;note.placeholder='Comentario opcional'
   for(let i=1;i<=5;i++){
    const star=put(bar,'button','★');star.type='button';star.setAttribute('aria-label',i+' de 5')
    star.onclick=()=>{
     title.textContent=[null,"Muy malo","Malo","Regular","Bueno","Excelente"][i];stars=i;note.hidden=i===5
     Array.from(bar.children).forEach((b,j)=>b.setAttribute('aria-pressed',String(j<i)))
    }
   }
   const choices=t.passenger?['Buena conducción','Vehículo limpio','Respetuoso','Puntual']:['Buen pasajero','Respetuoso','Puntual','Buena comunicación']
   for(const name of choices){
    const b=put(tags,'button',name);b.type='button'
    b.onclick=()=>b.setAttribute('aria-pressed',String(b.getAttribute('aria-pressed')!=='true'))
   }
   const error=put(form,'small','')
   put(form,'button','Listo','primary')
   dialog.showModal()
   form.onsubmit=e=>{e.preventDefault();run(async()=>{
    if(!stars){error.textContent='Selecciona de una a cinco estrellas.';return}
    close.disabled=true
    dialog.oncancel=event=>event.preventDefault()
    try{
    await rpc('rate',{ride:t.id,stars,badges:Array.from(tags.querySelectorAll('[aria-pressed=true]'),b=>b.textContent),note:stars===5?'':note.value})
    if(dialog.open&&dialog.dataset.id===t.id)dismiss()}catch{error.textContent='No se guardó la valoración. Intenta de nuevo.'}
    finally{close.disabled=false;dialog.oncancel=e=>{e.preventDefault();dismiss()}}
   })}
   return
  }
  home()
 }
 async function course(){
  const box=$('lessons')
  box.replaceChildren()
  put(box,'h3','¡Tu esfuerzo merece grandes recompensas!')
  put(box,'p','Muy pronto podrás participar en nuestro Programa de Buenos Conductores y acceder a beneficios y recompensas.')
  put(box,'p','Los mejores conductores podrían tener la oportunidad de ganar una mototaxi nueva y equipada.')
  put(box,'b','¡Sigue brindando un excelente servicio!')
  put(box,'p','Próximamente anunciaremos las condiciones y beneficios del programa.')
 }
 $('academy').ontoggle=()=>{if($('academy').open)run(course)}
 return {pending,clear,reset}
}
