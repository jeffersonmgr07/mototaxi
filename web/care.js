import {svg} from './city.js'
import {countries} from './countries.js'
const $=id=>document.getElementById(id)
function add(box,tag,text='',cls=''){
 const e=document.createElement(tag);e.textContent=text;e.className=cls;box.append(e);return e
}
function button(box,title,fn){
 const b=add(box,'button',title,'alt');b.type='button'
 b.onclick=async()=>{
  b.disabled=true
  try{await fn()}catch{add(box,'p','No se pudo completar la operación. Vuelve a intentarlo.','careError')}
  finally{b.disabled=false}
 }
 return b
}
function sheet(title){
 const d=add(document.body,'dialog','','mdPrompt care')
 const x=button(d,'×',()=>d.close());x.className='roundX';x.ariaLabel='Cerrar'
 add(d,'h2',title);d.onclose=()=>d.remove();d.showModal()
 return d
}
function field(form,label,tag='input',options=[]){
 const e=add(add(form,'label',label),tag);e.required=true
 for(const val of options)e.add(new Option(val,val))
 return e
}
function submit(form,title,fn){
 const status=add(form,'output'),b=add(form,'button',title,'primary')
 form.onsubmit=async e=>{
  e.preventDefault();if(b.disabled)return
  b.disabled=true;status.textContent='Enviando…'
  try{await fn();status.textContent=''}
  catch(err){status.textContent=err.message||'No se pudo guardar. Intenta de nuevo.'}
  finally{b.disabled=false}
 }
}
export function report(rpc,t,passenger,kind){
 const incident=kind==='incident',lost=kind==='lost'
 const modal=sheet(incident?'Reportar incidente':lost?'Olvidé un objeto':'Objeto encontrado')
 const d=add(modal,'div')
 function describe(){
  d.replaceChildren()
  if(lost)add(d,'p','MotoDriver no se responsabiliza por objetos olvidados o extraviados, pero puede ayudar con el seguimiento y la recuperación, sin limitar las responsabilidades legales que correspondan.')
  const form=add(d,'form'),choices=passenger?['Mala conducción','Vehículo malogrado o en mal estado','Problemas con el cobro','Incidentes de seguridad']:['Pasajero ensució el vehículo','Daños ocasionados al vehículo','Problemas con el pago']
  const category=incident&&field(form,'Categoría','select',[...choices,'Agresión o comportamiento inapropiado','Otros incidentes'])
  const desc=field(form,incident?'Describe lo ocurrido':'Describe el objeto sin incluir datos privados','textarea')
  desc.minLength=3;desc.maxLength=1500
  submit(form,'Enviar reporte',async()=>{
   await rpc('report',{ride:t.id,kind,category:incident?category.value:'Objeto',description:desc.value.trim()})
   d.replaceChildren();add(d,'p','Nuestro equipo de soporte analizará tu caso y se pondrá en contacto contigo a la brevedad posible. Gracias por ayudarnos a mejorar nuestros servicios.')
  })
 }
 if(!lost)return describe()
 add(d,'p','Puedes coordinar la recuperación con el conductor si autorizó el contacto.'+(t.recent_trip&&Date.now()-Date.parse(t.updated_at)<15*60000?' Es posible que todavía esté cerca de la zona.':''))
 const links=add(d,'div','Consultando disponibilidad…')
 rpc('recover',{ride:t.id}).then(({phone})=>{
  links.className='contactNote';links.textContent='El conductor no ha dejado un número de contacto. Puedes solicitar ayuda a soporte.'
  if(!/^\+[1-9]\d{6,14}$/.test(phone))return
  const remaining=Date.parse(t.report_until)-Date.now()
  if(remaining<=0)return
  if(Number.isFinite(remaining))setTimeout(()=>{links.replaceChildren();next.remove();links.textContent='El plazo de recuperación terminó.'},remaining)
  links.textContent='';next.textContent='No obtuve respuesta del conductor'
  const wa=add(links,'a','Contactar por WhatsApp');wa.insertAdjacentHTML('afterbegin',svg('whatsapp'));wa.href='https://wa.me/'+phone.slice(1)
  add(links,'a','Llamar al conductor').href='tel:'+phone
 }).catch(()=>links.textContent='Sin conexión. Puedes reintentar desde el historial.')
 add(d,'p','Ten en cuenta que el conductor podría incurrir en gastos de traslado y tiempo adicional para regresar a tu punto de encuentro. Agradecemos tu consideración.')
 const next=button(d,'Contactar con soporte',()=>{next.remove();links.remove();describe()})
}
export function safety(rpc,uid,driver){
 let stamp=0
 async function load(){
  const ticket=++stamp,id=uid(),box=$('emergency'),key='emergency:'+id
  box.replaceChildren();$('emergencyPhone').value=''
  add(box,'h3','Contacto de emergencia')
  const info=add(box,'p','Consultando…')
  try{
   const data=await rpc('my_data')
   if(ticket!==stamp||uid()!==id)return
   const c=data.emergency,legacy=localStorage.getItem(key)
   $('emergencyPhone').value=c?.phone||''
   info.textContent=c?[c.name,c.relation,c.phone].join(' · '):'No se ha guardado ningún número'
   add(box,'p','Este contacto se utilizará en casos de emergencias o incidentes cuando viajes con nosotros')
   if(!c&&legacy)add(box,'small','Completa los datos de tu número anterior para guardarlo en la cuenta.')
   button(box,'Editar',()=>{
    const d=sheet('Contacto de emergencia'),form=add(d,'form')
    const name=field(form,'Nombre');name.maxLength=60;name.value=c?.name||''
    const region=field(form,'País','select'),labels=new Intl.DisplayNames(['es'],{type:'region'})
    const phone=field(form,'Celular');phone.type='tel';phone.inputMode='numeric'
    const relation=field(form,'Parentesco','select',['Papá','Mamá','Hermano','Hermana','Amigo','Amiga','Familiar','Pareja','Otro'])
    for(const [iso,dial] of countries){
     const flag=String.fromCodePoint(...Array.from(iso,l=>127397+l.charCodeAt(0)))
     region.add(new Option(flag+' '+labels.of(iso)+' +'+dial,iso))
    }
    region.value=c?.country||'PE';relation.value=c?.relation||'Familiar'
    const dialCode=()=>countries.find(([iso])=>iso===region.value)
    const old=c?.phone||legacy||''
    phone.value=old.startsWith('+'+dialCode()[1])?old.slice(dialCode()[1].length+1):old
    submit(form,'Guardar',async()=>{
     const [country,dial,pattern]=dialCode(),n=phone.value.replace(/\s/g,'')
     if(!new RegExp('^('+pattern+')$').test(n))throw Error('Revisa el país y escribe el número sin prefijo.')
     if(uid()!==id)return d.close()
     await rpc('emergency',{contact:{country,phone:'+'+dial+n,name:name.value.trim(),relation:relation.value}})
     localStorage.removeItem(key);d.close();await load()
    })
    if(c)button(d,'Eliminar contacto',async()=>{if(uid()===id){await rpc('emergency',{});localStorage.removeItem(key);d.close();await load()}})
   })
   button(box,'Ayuda por un incidente grave',()=>{
    const d=sheet('Ayuda de seguridad')
    add(d,'p','Puedes informar un incidente aunque ya no aparezca el botón del viaje. El equipo de soporte revisará tu caso.')
    add(d,'a','Marcar 105').href='tel:105'
    const f=add(d,'form'),description=field(f,'Describe lo ocurrido','textarea')
    description.minLength=3;description.maxLength=1500
    submit(f,'Solicitar ayuda',async()=>{
     await rpc('safety_help',{description:description.value.trim()})
     f.remove();add(d,'p','Solicitud recibida. Consulta su estado en Notificaciones.')
    })
   })
   if(driver){
    const label=add(box,'label'),check=add(label,'input');check.type='checkbox';check.checked=!!data.recovery_phone
    label.append(' Permitir que el pasajero me contacte por objetos olvidados durante las '+(data.hours||24)+' horas posteriores a la finalización del servicio.')
    check.onchange=async()=>{
     check.disabled=true
     try{
      check.checked=!!(await rpc('recover_opt',{allow:check.checked})).recovery_phone
      if(!check.checked&&!data.recovery_phone)add(box,'small','Necesitas un teléfono verificado.')
     }catch{check.checked=!check.checked;add(box,'small','No se guardó el cambio.')}
     finally{check.disabled=false}
    }
   }
  }catch{if(ticket===stamp){info.textContent='No se pudo consultar tu contacto.';button(box,'Reintentar',load)}}
 }
 return load
}

const documents={vehicle:'Foto de la unidad',permit:'Permiso de circulación',insurance:'SOAT o CAT'}
export async function vehicle(rpc,api,uid,icon){
 const box=$('vehicleCard'),id=uid()
 box.replaceChildren()
 const v=await rpc('my_vehicle')
 if(uid()!==id||!v.plate)return
 add(box,'h3','Mi vehículo')
 const face=$('profileRead').querySelector?.('.unitAvatar')
 if(face)face.innerHTML=icon(v.color)
 add(box,'p',[v.brand,v.model,v.year,v.color,v.plate,v.state==='approved'?'Aprobado':v.state==='pilot'?'Piloto autorizado':v.state].filter(Boolean).join(' · '))
 $('defaultMoto').innerHTML=icon(v.color)
 if(v.change)add(box,'b','Cambio de unidad · '+v.change)
 if(v.note)add(box,'p',v.note)
 if(v.change==='En revisión')return
 if(v.state==='pilot')add(box,'small','Puedes enviar una solicitud. Para aprobarla se requiere un expediente completo.')
 button(box,'Solicitar cambio de vehículo',()=>{
  const d=sheet('Cambio de vehículo'),form=add(d,'form'),inputs={},files={}
  add(form,'p','Ingresa los datos de tu nuevo vehículo. Nuestro equipo revisará la información y documentación antes de autorizar el cambio.')
  const models=v.models||[]
  const model=inputs.model=field(form,'Modelo registrado','select',models.map(m=>m.model))
  const brand=inputs.brand=field(form,'Marca');brand.readOnly=true
  model.onchange=()=>brand.value=models.find(m=>m.model===model.value)?.brand||''
  model.onchange()
  for(const [k,l] of Object.entries({plate:'Placa',year:'Año',color:'Color'})){
   const input=inputs[k]=field(form,l);input.maxLength=k==='plate'?10:60
   if(k==='year'){input.type='number';input.min=1900;input.max=new Date().getFullYear()+1}
  }
  const reason=field(form,'Motivo','select',['Avería','Cambio de unidad alquilada','Renovación','Compra','Venta','Cambio de propietario','Mantenimiento prolongado','Otro motivo'])
  const detail=field(form,'Describe el motivo','textarea');detail.minLength=3;detail.maxLength=400
  reason.onchange=()=>detail.parentElement.hidden=detail.disabled=reason.value!=='Otro motivo'
  reason.onchange()
  for(const [k,l] of Object.entries(documents)){
   const f=files[k]=field(form,l);f.type='file';f.accept='image/jpeg,image/png,application/pdf'
  }
  add(form,'small','Hasta 4 MB por archivo. La unidad necesita aprobación antes de recibir viajes.')
  submit(form,'Enviar a revisión',async()=>{
   const {plate,...vehicle}=Object.fromEntries(Object.entries(inputs).map(([k,e])=>[k,e.value.trim()]))
   const why=detail.disabled?reason.value:detail.value.trim()
   if(why.length<3)throw Error('Describe el motivo.')
   const docs={}
   for(const [k,input] of Object.entries(files)){
    const f=input.files[0],ext=({'image/jpeg':'jpg','image/png':'png','application/pdf':'pdf'})[f.type]
    if(!ext||!f.size||f.size>4194304||uid()!==id)throw Error('Revisa el archivo y la sesión.')
    docs[k]=id+'/'+k+'/'+crypto.randomUUID()+'.'+ext
    await api('/storage/v1/object/moto-evidence/'+docs[k],f)
   }
   await rpc('change_submit',{plate:plate.toUpperCase(),vehicle,docs,reason:why})
   d.close();await reload()
  })
 })
 function reload(){return vehicle(rpc,api,uid,icon)}
}

export function operations(rpc,api,url){
function overview(box,api){
 const panel=add(box,'section','','opsOverview')
 const head=add(panel,'div','','opsHead')
 const stamp=add(head,'small','Consultando datos de hoy…')
 const refresh=button(head,'Actualizar',()=>load())
 const tiles=add(panel,'div','','opsGrid')
 const map=add(panel,'details','','opsMap')
 add(map,'summary','Mapa de pasajeros')
 add(map,'p','Ajusta las motos visibles antes de solicitar un viaje. Estos valores no cambian el radio de despacho.')
 const form=add(map,'form')
 const choice=(text,values,unit)=>{
  const field=add(form,'label',text),select=add(field,'select')
  for(const n of values)select.add(new Option(n+' '+unit,n))
  return select
 }
 const radius=choice('Radio visible',[1,2,3,4,5,6,7,8,9,10],'km')
 const period=choice('Actualizar cada',[10,15,20,30,45,60],'s')
 const save=add(form,'button','Guardar cambios')
 const status=add(panel,'p','','opsStatus');status.role='status'
 const log=add(map,'div','','opsLog')
 const date=iso=>new Date(iso).toLocaleString('es-PE',{timeZone:'America/Lima',dateStyle:'short',timeStyle:'short'})
 const money=n=>'S/ '+(n/100).toFixed(2)
 let last,loading=false
 async function load(data={}){
  if(loading)return
  loading=true;save.disabled=refresh.disabled=true
  status.textContent='Consultando…'
  try{
   const s=await api('/rest/v1/rpc/moto_operations',{data})
   if(!panel.isConnected||$('review').hidden)return
   last=s;stamp.textContent='Hoy en Lima · '+date(s.at)
   tiles.replaceChildren()
   for(const [title,value] of [['GPS reciente · libres',s.online],['En servicio',s.active],['Completados hoy',s.trips],['Comisiones hoy',money(s.fees)],['Recargas hoy',money(s.paid)],['Casos pendientes',s.cases],['Expedientes por revisar',s.files],['Celulares por revisar',s.phones]]){
    const tile=add(tiles,'div')
    add(tile,'small',title);add(tile,'strong',value)
   }
   radius.value=s.radius;period.value=s.refresh
   log.replaceChildren()
   if(s.changes.length)add(log,'b','Últimos cambios')
   for(const item of s.changes)add(log,'p',date(item.ts)+' · '+item.radius+' km · '+item.refresh+' s')
   status.textContent=data.action?'Mapa actualizado.':''
  }catch{
   status.textContent='No se pudo completar la operación. Actualiza el panel y verifica tu sesión.'
  }finally{loading=false;refresh.disabled=false;save.disabled=!last}
 }
 form.onsubmit=e=>{
  e.preventDefault()
  if(last&&!loading&&radius.value&&period.value)load({action:'map',radius:+radius.value,refresh:+period.value,was_radius:last.radius,was_refresh:last.refresh})
 }
 load()
}
 const box=$('carePanel')
 box.replaceChildren();overview(box,api)
 for(const [op,title] of Object.entries({cases:'Incidentes y objetos',changes:'Cambios de vehículo',groups:'Servicios múltiples',cancel_stats:'Cancelaciones'})){
  const section=add(box,'details')
  add(section,'summary',title)
  const content=add(section,'div')
  let offset=0
  async function page(){
   content.replaceChildren()
   const rows=await rpc(op,{offset})
   if(!rows.length)add(content,'p','Sin registros en esta página.')
   for(const t of rows){
    const card=add(content,'article','','careCard')
    add(card,'small',new Date(t.created_at||t.cancelled_at).toLocaleString('es-PE',{timeZone:'America/Lima'}))
    const type=({lost:'Objeto olvidado',found:'Objeto encontrado',incident:'Incidente'})[t.kind]
    add(card,'h3',[type,t.category,t.state||t.status].filter(Boolean).join(' · '))
    add(card,'small','Registro '+t.id)
    if(op==='groups'){
     const units=(t.units||[]).filter(r=>r.status!=='cancelled')
     const total=units.reduce((n,r)=>n+r.fare,0)
     const missing=Math.max(0,t.people-units.reduce((n,r)=>n+(r.seats||0),0))
     add(card,'p',t.people+' pasajeros · '+units.length+' unidades confirmadas · Mínimo requerido '+Math.ceil(t.people/3))
     add(card,'b','Total confirmado S/ '+(total/100).toFixed(2))
     if(missing)add(card,'p',missing+' pasajeros sin plaza confirmada')
     for(const r of t.units||[]){
      add(card,'p',[r.unit?.plate,r.status,r.seats+' pasajeros','S/ '+(r.fare/100).toFixed(2)].join(' · '))
      add(card,'small','Conductor '+r.driver+' · Servicio '+r.ride)
      for(const [event,at] of r.events||[])add(card,'small',event+' · '+new Date(at).toLocaleString('es-PE'))
     }
     continue
    }
    if(op==='cancel_stats'){
     add(card,'p',t.cancel_note||'Sin motivo registrado')
     add(card,'small',t.cancelled_by?t.cancelled_by+' · '+t.cancellations+' cancelaciones':'Sin actor registrado')
     continue
    }
    if(op==='cases'){
     add(card,'p',t.description)
     if(!t.ride)add(card,'small','Solicitud general · '+t.author)
     else{
     add(card,'small','Servicio '+t.ride+' · '+(t.unit_snapshot?.plate||'Sin placa histórica'))
     add(card,'p','Conductor '+t.driver+' · Pasajero '+t.passenger+' · Reportó '+(t.author===t.driver?'conductor':'pasajero'))
     }
    }else{
     add(card,'p','Conductor '+t.driver+' · Placa actual al solicitar '+t.prior.plate)
     const prior=t.prior.vehicle
     if(prior)add(card,'p',[prior.brand,prior.model,prior.color].filter(Boolean).join(' · '))
     if(t.proposal){
      if(t.proposal.reason)add(card,'p',t.proposal.reason)
      add(card,'p',[t.proposal.plate,...Object.values(t.proposal.vehicle)].join(' · '))
      for(const [k,title] of Object.entries(documents)){
       button(card,title,async()=>{
        const result=await api('/storage/v1/object/sign/moto-evidence/'+t.proposal.docs[k],{expiresIn:60})
        const link=add(card,'a','Abrir documento durante 60 segundos')
        link.href=url+'/storage/v1'+result.signedURL;link.rel='noreferrer noopener';link.target='_blank'
        setTimeout(()=>link.remove(),60000)
       })
      }
     }
    }
    for(const item of t.log||[])add(card,'p',item.state+' · '+item.note)
    const states=op==='cases'?['En revisión','Recuperado','Resuelto'].filter(s=>s!=='Recuperado'||t.kind!=='incident'):
      ({Solicitada:['Autorizada','Rechazada'],Autorizada:['Rechazada'],'En revisión':['Aprobada','Observada','Rechazada']})[t.state]
    if(!states||t.state==='Resuelto')continue
    const form=add(card,'form'),state=field(form,'Decisión','select',states)
    let seats
    if(states.includes('Aprobada')){
     seats=field(form,'Plazas autorizadas');seats.type='number';seats.min=1;seats.max=3
     state.onchange=()=>seats.disabled=state.value!=='Aprobada'
    }
    const note=field(form,'Nota de revisión','textarea');note.minLength=3;note.maxLength=1000
    submit(form,'Registrar decisión',async()=>{
     await rpc(op==='cases'?'resolve':'change_review',{id:t.id,note:note.value,state:state.value,seats:seats?.valueAsNumber})
     await page()
    })
   }
   if(offset)button(content,'Anterior',()=>{offset-=50;return page()})
   if(rows.length===50)button(content,'Siguiente',()=>{offset+=50;return page()})
  }
  section.ontoggle=()=>{if(section.open)page().catch(()=>content.textContent='No se pudieron consultar los registros. Comprueba tu acceso.') }
 }
}
