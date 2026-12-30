const $=id=>document.getElementById(id)
function put(parent,tag,text,cls=''){
 const item=document.createElement(tag);item.textContent=text;item.className=cls;parent.append(item);return item
}
export function community(api,run,home){
 const rpc=(op,data={})=>api('/rest/v1/rpc/moto_service',{op,data})
 const box=$('peer'),reviews=$('ratings')
 let generation=0
 function clear(){
  generation++;box.replaceChildren();box.hidden=true
 }
 const dialog=put(document.body,'dialog','','reviewSheet')
 const skipped=new Set()
 function dismiss(){
  if(dialog.dataset.id)skipped.add(dialog.dataset.id)
  dialog.close();home()
 }
 dialog.oncancel=e=>{e.preventDefault();dismiss()}
 async function pending(){
  const trips=await rpc('pending')
  reviews.replaceChildren()
  for(const t of trips){
   if(globalThis.Vault?.role&&!!t.passenger!==(window.Vault.role()==='passenger'))continue
   if(skipped.has(t.id)||dialog.open)continue
   dialog.replaceChildren();dialog.dataset.id=t.id
   const close=put(dialog,'button','×','closeReview');close.setAttribute('aria-label','Omitir valoración');close.onclick=dismiss
   const form=put(dialog,'form','')
   const title=put(form,'h2',t.passenger?'Califica al conductor':'Califica al pasajero')
   put(form,'small',t.destination.split(' (')[0])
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
    try{
    await rpc('rate',{ride:t.id,stars,badges:Array.from(tags.querySelectorAll('[aria-pressed=true]'),b=>b.textContent),note:stars===5?'':note.value})
    dismiss()}catch{error.textContent='No se guardó la valoración. Intenta de nuevo.'}
   })}
  }
 }
 async function course(){
  const box=$('lessons'),p=await rpc('course')
  box.replaceChildren()
  if(!p.year){box.textContent='Próxima temporada pendiente.';return}
  put(box,'p',p.year+' · '+p.count+' de '+p.minimum+' valoraciones. Meta de prueba de '+p.floor+' estrellas o más en cada viaje y todos los tutoriales completos. Sin premios activos.')
  for(const l of p.lessons||[]){
   const d=put(box,'article','','lesson')
   put(d,'h3',(l.done?'✓ ':'')+l.title);put(d,'p',l.body.slice(0,95)+(l.body.length>95?'…':''))
   put(d,'button','Ver tutorial').onclick=()=>{
    const viewer=put(document.body,'dialog','','mdDialog')
    put(viewer,'h2',l.title);put(viewer,'p',l.body)
    put(viewer,'button','Volver').onclick=()=>viewer.close()
    viewer.onclose=()=>viewer.remove();viewer.showModal()
   }
   if(!l.done)put(d,'button','Marcar como leído').onclick=()=>run(async()=>{await rpc('learn',{lesson:l.id});await course()})
  }
  if(!p.lessons)put(box,'small','Tutoriales en preparación.')
 }
 $('academy').ontoggle=()=>{if($('academy').open)run(course)}
 return {pending,clear}
}
