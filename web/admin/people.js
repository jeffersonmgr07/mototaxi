const $=id=>document.getElementById(id)
const labels={active:'Activa',suspended:'Suspendida',blocked:'Bloqueada',incomplete:'Incompleta',pending:'Sin verificar',review:'En revisión',changing:'En cambio',verified:'Verificado',pending_review:'Por revisar',approved:'Aprobado',submitted:'Presentado',rejected:'Rechazado',corrections_required:'Con observaciones',draft:'Borrador',requested:'Solicitado',accepted:'En camino',arrived:'En recojo',started:'En viaje',completed:'Completado',cancelled:'Cancelado'}
const actions={verified:'Verificar celular',rejected_phone:'Rechazar celular',invite:'Habilitar para el piloto',approved:'Aprobar expediente',rejected:'Rechazar expediente',corrections_required:'Solicitar correcciones',active:'Reactivar cuenta',suspended:'Suspender cuenta'}
const docs={identity:'Identificación',reverse:'Reverso',license:'Licencia',portrait:'Retrato',vehicle:'Vehículo',insurance:'SOAT o CAT',permit:'Permiso'}
const date=t=>t?new Date(t).toLocaleString('es-PE',{timeZone:'America/Lima',dateStyle:'medium',timeStyle:'short'}):'—'
function add(parent,tag,text,cls=''){
 const el=document.createElement(tag)
 el.className=cls;el.textContent=text??'—';parent.append(el);return el
}
function button(parent,name,handler,cls='alt'){
 const b=add(parent,'button',name,cls);b.type='button';b.onclick=handler;return b
}
function status(parent,key){add(parent,'span',labels[key]||'—','badge '+(key||''))}
function section(parent,title){
 const box=add(parent,'details','')
 add(box,'summary',title);return box
}
export function directory(request,url){
 const api=data=>request('/rest/v1/rpc/moto_people',{data})
 const table=$('persons'),dialog=$('record'),body=$('recordBody'),info=$('personStatus')
 let page=0,seq=0,timer,detail=0,writing=false
 async function load(){
  const token=++seq
  const category=$('which').value,filter=$('condition').value
  table.replaceChildren();$('directoryStatus').textContent='Consultando cuentas…'
  $('previousPage').disabled=$('nextPage').disabled=true
  try{
   const {rows,total,counts}=await api({category,filter,offset:page,q:$('lookup').value})
   if(token!==seq)return
   if(!rows.length&&page){page=0;return load()}
   const header=$('peopleCounts');header.replaceChildren()
   for(const [key,title] of Object.entries({all:'Personas',drivers:'Conductores y postulantes',passengers:'Pasajeros',pending:'Expedientes por revisar',review:'Celulares por revisar'})){
    const role=['drivers','passengers'].includes(key)?key:'all',mode=['pending','review'].includes(key)?key:'all'
    const b=button(header,'',()=>{$('which').value=role;$('condition').value=mode;$('lookup').value='';refresh()})
    b.setAttribute('aria-pressed',category===role&&filter===mode);add(b,'strong',counts[key]);add(b,'span',title)
   }
   for(const row of rows){
    const tr=add(table,'tr',''),first=add(tr,'td','')
    add(first,'b',row.name);add(first,'small',row.email);add(first,'small',row.phone)
    const roles=[row.driver?'Conductor':row.dossier?'Postulante':'',row.passenger?'Pasajero':'',row.staff?'Administración':'']
    add(tr,'td',roles.filter(Boolean).join(' · '))
    for(const key of ['state','verification','dossier'])status(add(tr,'td',''),row[key])
    add(tr,'td',row.plate)
    button(add(tr,'td',''),'Ver ficha',()=>open(row.id))
   }
   $('directoryStatus').textContent=total?(page+1)+'–'+(page+rows.length)+' de '+total+' · Una persona puede tener varios perfiles.':'Sin resultados para estos filtros.'
   $('previousPage').disabled=!page;$('nextPage').disabled=page+rows.length>=total
  }catch{if(token===seq)$('directoryStatus').textContent='No se pudo cargar el directorio. Pulsa Actualizar.'}
 }
 function refresh(){page=0;clearTimeout(timer);load()}
 $('previousPage').onclick=()=>{page=Math.max(0,page-20);load()}
 $('nextPage').onclick=()=>{page+=20;load()}
 $('lookup').oninput=()=>{++seq;clearTimeout(timer);timer=setTimeout(refresh,300)}
 $('refreshPeople').onclick=$('which').onchange=$('condition').onchange=refresh
 $('people').addEventListener('showDirectory',refresh)
 $('people').addEventListener('hideDirectory',()=>{++seq;clearTimeout(timer);table.replaceChildren();$('lookup').value=''})
 $('dismiss').onclick=()=>dialog.close()
 dialog.oncancel=e=>{if(writing)e.preventDefault()}
 dialog.onclose=()=>{++detail;body.replaceChildren();info.textContent='';$('personName').textContent=''}
 async function open(id,notice=''){
  const token=++detail
  $('personName').textContent='Ficha de cuenta';body.replaceChildren();info.textContent='Consultando…'
  if(!dialog.open)dialog.showModal()
  try{
   const p=await api({id})
   if(token!==detail||!dialog.open)return
   info.textContent=notice;$('personName').textContent=p.name
   const block=add(body,'div','','personGrid')
   function item(name,value){const box=add(block,'div','');add(box,'small',name);add(box,'b',value)}
   item('Cuenta',labels[p.state]);item('Registro',date(p.since));item('Correo',p.email);item('Celular',p.phone);item('Verificación',labels[p.verification]);item('Piloto',p.pilot?'Habilitado':'Sin habilitar')
   if(p.driver||p.dossier){
    item('Conductor',labels[p.driver]||'Postulante');item('Expediente',labels[p.dossier]||'Sin expediente')
    item('Placa',p.plate);item('Vigencia',p.expires)
    item('Unidad',p.model?[p.model,p.seats+' plazas',p.enabled?'Habilitada':'Inhabilitada'].join(' · '):'Sin asignar')
   }
   item('Servicios completados',p.metrics.driven);item('Viajes como pasajero',p.metrics.taken)
   item('Cancelaciones',p.metrics.cancelled);item('En curso',p.metrics.live)
   item('Valoración como conductor',p.stars?.driver);item('Valoración como pasajero',p.stars?.passenger)
   if(p.reason)add(body,'p',p.reason)
   if(p.vehicle){
    const box=section(body,'Revisar documentos y vehículo')
    for(const [key,title] of Object.entries({document:'Documento',license:'Licencia',expiry:'Vencimiento',birth:'Nacimiento',brand:'Marca',model:'Modelo',color:'Color',year:'Año'}))add(box,'p',title+' · '+(p.vehicle[key]||'—'))
    for(const [key,title] of Object.entries(docs)){
     const path=p.docs?.[key]
     if(!path?.startsWith(id+'/'+(key==='reverse'?'identity':key)+'/'))continue
     button(box,title,async e=>{
      const b=e.currentTarget;b.disabled=true
      try{
       const result=await request('/storage/v1/object/sign/moto-evidence/'+path,{expiresIn:60})
       if(token!==detail)return
       const a=add(box,'a','Abrir '+title+' · 60 s')
       a.href=url+'/storage/v1'+result.signedURL;a.target='_blank';a.rel='noopener noreferrer'
       setTimeout(()=>{a.remove();b.disabled=false},60000)
      }catch{b.disabled=false;info.textContent='No se pudo preparar el documento.'}
     })
    }
   }
   if(p.protected||p.state==='incomplete')add(body,'p',p.protected?'Cuenta protegida · Solo consulta.':'La persona todavía debe completar el perfil.')
   else controls(p)
   const trips=section(body,'Últimos servicios · '+(p.trips?.length||0))
   for(const t of p.trips||[])add(trips,'p',[date(t.updated_at),t.driving?'Conductor':'Pasajero',labels[t.status],'S/ '+(t.fare/100).toFixed(2)].join(' · '))
   const history=section(body,'Decisiones recientes · '+(p.history?.length||0))
   for(const h of p.history||[]){
    add(history,'b',actions[h.action]||h.action);add(history,'small',date(h.ts)+' · '+(h.actor||'Administración'));add(history,'p',h.reason)
   }
   dialog.scrollTop=0
  }catch{if(token===detail)info.textContent='No se pudo consultar la ficha. Vuelve a abrirla.'}
 }
 function controls(p){
  const group=add(body,'div','','personActions'),form=add(body,'form','','decision')
  form.hidden=true
  const active=p.state==='active'
  const options=active?[]:['active']
  if(active){
   if(p.verification!=='verified')options.push('verified','rejected_phone')
   if(!p.pilot)options.push('invite')
   if(p.dossier==='pending_review'){
    if(p.verification==='verified')options.push('approved')
    else add(group,'p','Verifica el celular antes de aprobar el expediente.')
    options.push('corrections_required','rejected')
   }
   if(!p.metrics.live)options.push('suspended')
   else add(group,'p','Suspensión no disponible durante el servicio.')
  }
  for(const action of options)button(group,actions[action],()=>{
   if(writing)return
   info.textContent='';form.replaceChildren();form.hidden=false
   add(form,'b',actions[action]+' · '+p.name)
   if(action==='verified')add(form,'p','Confirma que comprobaste la titularidad de '+p.phone+'.')
   let expiry
   if(action==='approved'){
    add(form,'p','Confirma que revisaste los documentos. Registra el vencimiento más próximo.')
    expiry=add(add(form,'label','Vigencia hasta'),'input','');expiry.type='date';expiry.required=true
   }
   const note=add(add(form,'label','Motivo de la decisión · Sin datos sensibles'),'textarea','')
   note.required=true;note.minLength=5;note.maxLength=250
   const save=add(form,'button','Confirmar');save.type='submit'
   const cancel=button(form,'Cancelar',()=>{form.hidden=true})
   form.onsubmit=async e=>{
    e.preventDefault()
    if(writing)return
    if(note.value.trim().length<5){info.textContent='Escribe un motivo de al menos 5 caracteres.';return}
    writing=save.disabled=cancel.disabled=$('dismiss').disabled=true
    try{
     const result=await api({id:p.id,version:p.version,action,note:note.value.trim(),expires:expiry?.value})
     const reasons={busy:'Hay un servicio en curso.',changed:'La ficha cambió. Revísala antes de volver a decidir.',phone:'Primero verifica el celular.'}
     await open(p.id,result.error?reasons[result.error]:'Decisión registrada.');load()
    }catch{info.textContent='No se confirmó el cambio. Reabre la ficha y revisa los datos antes de repetir.'}
    finally{writing=save.disabled=cancel.disabled=$('dismiss').disabled=false}
   }
   note.focus()
  },action==='suspended'||action==='rejected'?'danger':'alt')
 }
}
