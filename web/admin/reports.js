const $=id=>document.getElementById(id)
const scopes={access:'Accesos',people:'Personas',commercial:'Comercial',fleet:'Flota',zones:'Zonas y tarifas',map:'Mapa',support:'Soporte',replacements:'Cambios de vehículo',exports:'Exportaciones'}
const actions={open:'Apertura de consola',csv:'Exportación CSV',print:'Preparación para impresión',active:'Reactivación',suspended:'Suspensión',blocked:'Bloqueo',verified:'Celular verificado',rejected_phone:'Celular rechazado',invite:'Invitación',approved:'Aprobación',rejected:'Rechazo',corrections_required:'Correcciones solicitadas',model:'Modelo',unit:'Permisos de unidad',settings:'Configuración',radius:'Radio y frecuencia',area:'Zona',price:'Tarifa',pair:'Ruta',benchmark:'Calibración'}
const events={hold:'Reserva',charge:'Comisión',release:'Liberación',welcome:'Bienvenida',mp_recharge:'Recarga',sandbox_recharge:'Recarga simulada'}
const states={ok:'Coincide',difference:'Diferencia',orphan:'Sin respaldo',pending:'Sin confirmar',requested:'Solicitado',accepted:'En camino',arrived:'En recojo',started:'En viaje',completed:'Completado',cancelled:'Cancelado'}
const keys={before:'Antes',after:'Después',rows:'Filas',from:'Desde',to:'Hasta',module:'Módulo',filtered:'Con búsqueda',radius:'Radio (km)',refresh:'Intervalo (s)',previous_radius:'Radio anterior',previous_refresh:'Intervalo anterior',active:'Activa',code:'Zona',plate:'Placa',model:'Modelo',seats:'Plazas',origin:'Origen',destination:'Destino',enabled:'Habilitado',priority:'Prioridad',extra:'Recargo en céntimos'}
const dateFmt=new Intl.DateTimeFormat('es-PE',{timeZone:'America/Lima',dateStyle:'short',timeStyle:'medium',hourCycle:'h23'})
const money=n=>n==null?'':(n/100).toFixed(2)
const rate=n=>n==null?'':(n/100).toFixed(2)
function detail(value){
 if(value==null)return ''
 if(value.rules&&value.revision)return ['Versión '+value.revision,rate(value.bps)+' % de comisión','Bono S/ '+money(value.gift),'Descuento '+value.discount+' %','Búsqueda '+value.search+' s','Oferta '+value.bid+' s',...value.rules.map(r=>'Desde S/ '+money(r.minimum)+' +'+r.percent+' % '+(r.enabled?'activo':'inactivo'))].join(' · ')
 if(Array.isArray(value))return value.map(detail).join(', ')
 if(typeof value==='object')return Object.entries(value).filter(([,v])=>v!=null&&v!=='').map(([k,v])=>(keys[k]||k)+' · '+detail(v)).join('\n')
 return typeof value==='boolean'?(value?'Sí':'No'):String(value)
}
const headings={
 audit:['Registro','Administrador','Módulo','Acción','Referencia','Motivo','Detalle'],
 rides:['Viaje','Placa','Estado','Pasajeros','Tarifa S/','Comisión %','Comisión S/'],
 orders:['Solicitado S/','Bono S/','Acreditado S/','Estado'],
 fees:['Tarifa S/','Comisión %','Calculada S/','Cobrada S/','Estado'],
 ledger:['Variación saldo S/','Variación reserva S/','Disponible ± S/'],
 checks:['Esperado S/','Registrado S/','Estado']
}
function matrix(book,rows){
 const finance=!['audit','rides'].includes(book)
 const titles=['Fecha · Lima',...(finance?['Placa','Conductor','Concepto','Referencia','Proveedor']:[]),...headings[book]]
 const records=rows.map(x=>{
  const date=dateFmt.format(new Date(x.ts))
  if(book==='audit')return [date,x.key,[x.name,x.actor].filter(Boolean).join(' · '),scopes[x.module],actions[x.action]||x.action,x.ref,x.note,detail(x.detail)]
  if(book==='rides')return [date,x.ref,x.plate,states[x.status],x.riders,money(x.fare),rate(x.bps),money(x.fee)]
  const expected=x.state==='orphan'?null:x.kind==='orders'?(x.paid?x.amount+x.bonus:0):-x.amount
  return [date,x.plate,x.name,events[x.event],x.ref,x.provider,...{
   orders:[money(x.amount),money(x.bonus),money(x.posted),states[x.state]],
   fees:[money(x.fare),rate(x.bps),money(x.amount),money(x.posted==null?null:-x.posted),states[x.state]],
   ledger:[money(x.posted),money(x.held),money(x.amount)],
   checks:[money(expected),money(x.posted),states[x.state]]
  }[book]]
 })
 return [titles,...records]
}
function add(box,tag,text=''){
 const el=document.createElement(tag);el.textContent=text??'';box.append(el);return el
}
function draw([headers,...records],head,body,compact){
 head.replaceChildren();body.replaceChildren()
 const tr=add(head,'tr')
 for(const label of headers)add(tr,'th',label)
 for(const record of records){
  const row=add(body,'tr')
  record.forEach((v,i)=>{
   const cell=add(row,'td')
   if(compact&&headers[i]==='Detalle'&&v){
    const d=add(cell,'details');add(d,'summary','Ver cambios');add(d,'p',v)
   }else cell.textContent=v==null||v===''?'—':v
  })
 }
}
function quote(value){
 let s=String(value??'')
 // Quote every field and prevent free text from becoming a spreadsheet formula.
 if(/^[\s\u0000-\u001f]*[=+@\-＝＋＠－]/u.test(s)&&!/^-[0-9]+\.\d{2}$/.test(s))s="'"+s
 return '"'+s.replaceAll('"','""')+'"'
}
function download(grid,name){
 const csv=grid.map(row=>row.map(quote).join(';')).join('\r\n')
 const a=document.createElement('a')
 a.href=URL.createObjectURL(new Blob(['\ufeff',csv],{type:'text/csv;charset=utf-8'}))
 a.download=name+'.csv';document.body.append(a);a.click();a.remove()
 setTimeout(()=>URL.revokeObjectURL(a.href),30000)
}
function printReport(grid,title,info){
 const box=add(document.body,'section');box.id='paperReport'
 add(box,'h2','MotoDriver · '+title);add(box,'p',info+' · '+(grid.length-1)+' registros · Generado en Lima el '+dateFmt.format(new Date()))
 const table=add(box,'table')
 draw(grid,add(table,'thead'),add(table,'tbody'),false)
 document.body.classList.add('printing')
 try{window.print()}finally{document.body.classList.remove('printing');box.remove()}
}
export function reports(request){
 const form=$('reportForm'),type=$('reportType'),scope=$('reportScope'),q=$('reportQ'),status=$('reportStatus')
 const back=$('reportBack'),next=$('reportNext'),csv=$('reportCsv'),pdf=$('reportPdf')
 const titles={};for(const o of type.options)titles[o.value]=o.textContent
 const today=new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Lima'}).format(new Date())
 $('reportFrom').value=today.slice(0,8)+'01';$('reportTo').value=today
 let token=0,offset=0,total=0
 function controls(loading){
  back.disabled=loading||!offset;next.disabled=loading||offset+30>=total
  pdf.disabled=csv.disabled=loading||!total||total>5000
 }
 function clear(){
  ++token;offset=total=0;controls(true)
  for(const key of ['reportHead','reportRows','reportCount','reportStatus'])$(key).replaceChildren()
 }
 function options(){
  const book=type.value,checks=book==='checks'
  $('scopeLabel').hidden=book!=='audit'&&!checks
  $('scopeLabel').firstChild.textContent=checks?'Estado':'Módulo'
  scope.replaceChildren(new Option('Todos',''))
  for(const [key,label] of Object.entries(checks?{ok:'Coincide',pending:'Sin confirmar',difference:'Diferencia',orphan:'Sin respaldo'}:scopes))scope.add(new Option(label,key))
  q.placeholder=book==='audit'?'Administrador, motivo o referencia':book==='rides'?'Placa o ID del viaje':'Nombre, placa o referencia'
  $('reportHint').textContent=book==='audit'?'Incluye aperturas verificadas de la consola, decisiones, cambios y solicitudes de exportación.':book==='rides'?'Fecha de creación del servicio. Cada unidad se muestra en una fila.':book==='checks'?'Conciliación interna de pagos, comisiones y saldo. No incluye la liquidación bancaria.':'Importes en soles según los registros de Finanzas.'
 }
 async function load(format='screen'){
  if(!form.reportValidity())return
  const id=++token,book=type.value,from=$('reportFrom').value,to=$('reportTo').value
  const days=(Date.parse(to)-Date.parse(from))/86400000
  if(days<0||days>=366){status.textContent='Elige un intervalo válido de hasta 366 días.';return}
  controls(true);status.textContent=format==='screen'?'Consultando…':'Preparando el reporte completo…'
  try{
   const data={book,format,from,to,offset,q:q.value.trim(),module:book==='audit'?scope.value:'',state:book==='checks'?scope.value:''}
   const r=await request('/rest/v1/rpc/moto_reports',{data})
   if(id!==token)return
   if(r.error==='limit'||(format!=='screen'&&r.rows.length!==r.total)){status.textContent='Reduce el período o filtra los resultados para exportar.';return}
   total=r.total
   const grid=matrix(book,r.rows)
   status.textContent=total>5000?'Reduce el período para exportar.':''
   if(format==='screen'||!total){
    draw(grid,$('reportHead'),$('reportRows'),true)
    $('reportCount').textContent=total?(offset+1)+'–'+(offset+r.rows.length)+' de '+total:'Sin registros para estos filtros'
   }else if(format==='csv')download(grid,'MotoDriver-'+book+'-'+from+'-'+to)
   else printReport(grid,titles[book],[from+' al '+to,scope.value?scope.selectedOptions[0].textContent:'',data.q].filter(Boolean).join(' · '))
  }catch{if(id===token)status.textContent='No se pudo preparar el reporte. Vuelve a consultar.'}
  finally{if(id===token)controls(false)}
 }
 form.oninput=()=>{clear();status.textContent='Pulsa Consultar para aplicar los filtros.'}
 form.onsubmit=e=>{e.preventDefault();clear();load()}
 type.onchange=()=>{q.value='';options();clear();load()}
 scope.onchange=()=>{clear();load()}
 back.onclick=()=>{offset=Math.max(0,offset-30);load()}
 next.onclick=()=>{offset+=30;load()}
 csv.onclick=()=>load('csv');pdf.onclick=()=>load('print')
 options()
 document.addEventListener('businessNav',e=>{clear();if(e.detail==='auditTab')load()})
}
