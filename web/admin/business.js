import {ask} from '../city.js'
const $=id=>document.getElementById(id)
const money=n=>n==null?'—':'S/ '+(n/100).toFixed(2)
const date=t=>new Date(t).toLocaleString('es-PE',{timeZone:'America/Lima',dateStyle:'short',timeStyle:'short'})
const cents=v=>Math.round(+v*100)
function add(parent,tag,text,cls=''){
 const n=document.createElement(tag);n.className=cls;n.textContent=text??'—';parent.append(n);return n
}
const events={mp_recharge:'Recarga',sandbox_recharge:'Recarga simulada',hold:'Reserva',release:'Liberación',welcome:'Bienvenida',charge:'Comisión'}
const states={ok:'Coincide',pending:'Sin confirmar',difference:'Diferencia',orphan:'Sin respaldo'}
const descriptions={
 orders:'Fecha de pago para las acreditadas y de creación para las pendientes. El cobro excluye el bono.',
 fees:'Servicios terminados. La comisión calculada se compara con el débito registrado.',
 ledger:'Disponible = movimiento de saldo menos variación de la reserva. Una comisión ya reservada no se descuenta dos veces.',
 checks:'Conciliación interna de órdenes y viajes con los movimientos de saldo. Los pagos pendientes no se cuentan como ingresos. El depósito bancario de Mercado Pago se verifica aparte.'
}
function describe(c){
 return [c.bps/100+' % de comisión',money(c.gift)+' de bienvenida',c.search+' s de búsqueda',c.bid+' s por oferta',c.discount+' % de descuento máximo',
  ...c.rules.map(r=>money(r.minimum)+' → +'+r.percent+' % '+(r.enabled?'activo':'inactivo'))].join(' · ')
}
export function business(request){
 const rpc=(name,data)=>request('/rest/v1/rpc/moto_'+name,{data})
 const today=new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Lima'}).format(new Date())
 $('first').value=today.slice(0,8)+'01';$('last').value=today
 let tab='orders',offset=0,seq=0,filters
 const status=$('bookStatus'),rows=$('bookRows'),head=$('bookHead'),state=$('matchState')
 function submit(){
  if(!$('period').reportValidity())return
  filters={from:$('first').value,to:$('last').value,q:$('reference').value}
  offset=0;report()
 }
 $('period').onsubmit=e=>{e.preventDefault();submit()}
 for(const b of $('bookTabs').querySelectorAll('button'))b.onclick=()=>{tab=b.dataset.book;state.value='';submit()}
 state.onchange=submit
 $('prevBook').onclick=()=>{offset=Math.max(0,offset-30);report()}
 $('nextBook').onclick=()=>{offset+=30;report()}
 async function report(){
  const token=++seq
  $('prevBook').disabled=$('nextBook').disabled=true
  for(const b of $('bookTabs').querySelectorAll('button'))b.setAttribute('aria-pressed',b.dataset.book===tab)
  state.hidden=tab!=='checks'
  $('bookHelp').textContent=descriptions[tab]
  head.replaceChildren();rows.replaceChildren();$('totals').replaceChildren()
  const days=(Date.parse(filters.to)-Date.parse(filters.from))/86400000
  if(days<0||days>=366){status.textContent='Selecciona un intervalo de 1 a 366 días.';return}
  status.textContent='Consultando movimientos…'
  try{
   const r=await rpc('finance',{...filters,tab,offset,state:state.value})
   if(token!==seq)return
   for(const [key,label] of Object.entries({paid:'Recargas pagadas',extra:'Bonos de recarga',welcome:'Bienvenida',fees:'Comisiones cobradas',pending:'Sin confirmar',differences:'Diferencias'})){
    const card=add($('totals'),'div','')
    add(card,'small',label);add(card,'strong',['pending','differences'].includes(key)?r[key]:money(r[key]))
   }
   const fields={orders:['Pagado o solicitado','Bono','Abonado'],fees:['Tarifa','Tasa','Comisión','Débito'],ledger:['Saldo ±','Reserva ±','Disponible ±'],checks:['Esperado','Registrado']}[tab]
   const tr=add(head,'tr','')
   for(const label of ['Fecha · Lima','Conductor','Concepto y referencia',...fields,...(tab==='ledger'?[]:['Estado'])])add(tr,'th',label)
   for(const x of r.rows){
    const row=add(rows,'tr','')
    add(row,'td',date(x.ts));const who=add(row,'td',x.plate);add(who,'small',x.name)
    const type=add(row,'td',events[x.event]);add(type,'small',x.ref)
    if(x.provider)add(type,'small',x.provider)
    const expected=x.state==='orphan'?null:x.kind==='orders'?(x.paid?x.amount+x.bonus:0):-x.amount
    const values={orders:[x.amount,x.bonus,x.posted],fees:[x.fare,x.bps/100+' %',x.amount,x.posted==null?null:-x.posted],ledger:[x.posted,x.held,x.amount],checks:[expected,x.posted]}[tab]
    for(const v of values)add(row,'td',typeof v==='string'?v:money(v))
    if(tab!=='ledger')add(add(row,'td',''),'span',states[x.state],'badge '+(x.state==='ok'?'active':x.state==='pending'?'pending':'blocked'))
   }
   status.textContent=(r.total?(offset+1)+'–'+(offset+r.rows.length)+' de '+r.total:'Sin registros')+' · Totales del período y la búsqueda, antes del filtro de estado.'
   $('prevBook').disabled=!offset;$('nextBook').disabled=offset+r.rows.length>=r.total
  }catch{if(token===seq)status.textContent='No se pudo consultar el período. Intenta de nuevo.'}
 }
 const form=$('commercial'),notice=$('bizStatus'),tiers=$('tiers')
 let previous,loading=false,dirty=false
 const field=k=>form.elements.namedItem(k)
 const discount=c=>document.dispatchEvent(new CustomEvent('discountChanged',{detail:c.discount}))
 function tier(rule){
  const box=add(tiers,'div','','tier')
  function input(label,type,value,max){
   const el=add(add(box,'label',label),'input','')
   el.type=type
   if(type==='number'){el.min=max===500?10:1;el.max=max;el.step=max===500?'.01':'1';el.value=value;el.required=true}
   else el.checked=value
   return el
  }
  input('Desde (S/)','number',rule.minimum/100,500)
  input('Bono (%)','number',rule.percent,100)
  input('Activa','checkbox',rule.enabled)
  const del=add(box,'button','Eliminar','alt');del.type='button';del.onclick=()=>{box.remove();edit()}
 }
 function values(){
  return {revision:previous.revision,bps:cents(field('bps').value),gift:cents(field('gift').value),discount:+field('discount').value,
   bid:+field('bid').value,search:+field('search').value,rules:[...tiers.children].map(box=>{
    const [min,pct,on]=box.querySelectorAll('input')
    return {minimum:cents(min.value),percent:+pct.value,enabled:on.checked}
   }).sort((a,b)=>a.minimum-b.minimum)}
 }
 function preview(){
  const c=values(),n=cents($('example').value)
  const level=c.rules.filter(r=>r.enabled&&n>=r.minimum).at(-1)
  $('estimate').textContent='Saldo a recibir · '+money(n+Math.floor(n*(level?.percent||0)/100))
  $('summaryBiz').textContent=describe(c)
  $('newTier').disabled=tiers.children.length>=12
 }
 function edit(){dirty=true;preview()}
 form.oninput=edit
 $('newTier').onclick=()=>{tier({minimum:1000,percent:10,enabled:false});edit()}
 function render(r){
  const c=previous=r.config;discount(c)
  for(const k of ['gift','bps','search','bid','discount'])field(k).value=['gift','bps'].includes(k)?c[k]/100:c[k]
  tiers.replaceChildren();c.rules.forEach(tier)
  $('reason').value='';$('bizHistory').replaceChildren()
  if(!r.history.length)$('bizHistory').textContent='Sin cambios registrados.'
  for(const row of r.history){
   add($('bizHistory'),'b',date(row.ts)+' · '+row.actor)
   add($('bizHistory'),'p',row.reason)
   add($('bizHistory'),'p','Antes · '+describe(row.before_value))
   add($('bizHistory'),'p','Después · '+describe(row.after_value))
  }
  form.hidden=false;dirty=false;preview()
 }
 async function load(data={}){
  if(loading)return
  loading=true;notice.textContent='Consultando…'
  for(const el of form.querySelectorAll('fieldset'))el.disabled=true
  try{
   const result=await rpc('business',data)
   if(result.error){notice.textContent='Otra persona cambió la configuración. Consulta los valores vigentes.';return}
   render(result)
   notice.textContent=data.config?'Configuración guardada.':'Valores vigentes · Versión '+previous.revision
  }catch{notice.textContent='No se pudo confirmar la operación. Consulta los valores vigentes antes de reintentar.'}
  finally{loading=false;for(const el of form.querySelectorAll('fieldset'))el.disabled=false}
 }
 $('reloadBiz').onclick=async()=>{if(!dirty||await ask('¿Descartar cambios sin guardar?',{yes:'Descartar'}))load()}
 form.onsubmit=async e=>{
  e.preventDefault()
  const config=values(),reason=$('reason').value.trim()
  const reject=text=>ask(text,{title:'Revisa la configuración',notice:true})
  if(reason.length<5)return reject('Describe el motivo en al menos 5 caracteres.')
  if(config.bid>config.search)return reject('La oferta no puede durar más que la búsqueda.')
  if(new Set(config.rules.map(x=>x.minimum)).size!==config.rules.length)return reject('Usa un mínimo distinto para cada promoción.')
  if(describe(config)===describe(previous))return reject('No hay cambios para guardar.')
  if(await ask('Antes · '+describe(previous)+'\n\nDespués · '+describe(config)+'\n\nLos viajes y órdenes existentes conservan sus importes.',{title:'Confirmar condiciones comerciales',yes:'Aplicar cambios'}))await load({config,reason})
 }
 document.addEventListener('businessNav',async e=>{
  ++seq
  if(e.detail==='financeTab')submit()
  else {rows.replaceChildren();$('totals').replaceChildren()}
  if(e.detail==='businessTab'&&!dirty)load()
  if(e.detail==='geo'){
   try{discount((await rpc('business',{})).config)}catch{document.dispatchEvent(new CustomEvent('discountChanged',{detail:null}))}
  }
 })
}
