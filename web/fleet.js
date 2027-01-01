export function fleet(api,run){
 const $=id=>document.getElementById(id)
 const send=(op,data={})=>api('/rest/v1/rpc/moto_fleet',{op,data})
 if(!$('fleet'))return send
 function fill(form,row){
  for(const [key,value] of Object.entries(row)){
   const input=form.elements.namedItem(key)
   if(!input)continue
   if(input.type==='checkbox')input.checked=value
   else input.value=Array.isArray(value)?value.join(', '):typeof value==='object'?JSON.stringify(value):value
  }
 }
 function render({models,units}){
  const select=$('unitModel')
  select.replaceChildren()
  for(const model of models)select.add(new Option(model.brand+' · '+model.model,model.model))
  for(const [id,rows] of [['model',models],['unit',units||[]]]){
   const box=$(id+'List');box.replaceChildren()
   for(const row of rows){
    const button=document.createElement('button')
    button.className='alt'
    button.textContent=(row.plate||row.model)+' · '+row.seats+' plazas'+(row.enabled?'':' · Inactivo')
    button.onclick=()=>fill($(id),row)
    box.append(button)
   }
  }
 }
 $('fleet').ontoggle=()=>{if($('fleet').open)run(async()=>render(await send('list')))}
 for(const op of ['model','unit'])$(op).onsubmit=e=>{
  e.preventDefault()
  const data=Object.fromEntries(new FormData($(op)))
  data.enabled=!!data.enabled
  run(async()=>{
   if(op==='model'){
    try{data.specs=JSON.parse(data.specs)}catch{return 'Corrige la ficha técnica JSON.'}
   }else{
    for(const key of ['approved_areas','blocked_areas'])data[key]=data[key].split(',').map(x=>x.trim()).filter(Boolean)
   }
   render(await send(op,data));return 'Flota actualizada.'
  })
 }
 return send
}
