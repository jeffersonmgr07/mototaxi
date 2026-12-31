import {report} from './care.js'
import {ask} from './city.js'
export function workspace(api,run,refresh,money,address,labels,uid){
 const rpc=(op,data={})=>api('/rest/v1/rpc/moto_market',{op,data})
 const modal=document.createElement('dialog')
 modal.id='driverSheet';document.body.append(modal)
 const put=(tag,text,box=modal)=>{
  const node=document.createElement(tag);node.textContent=text;box.append(node);return node
 }
 function open(view){
  if(modal.open)return
  modal.replaceChildren()
  modal.classList.toggle('fullPage',view!=='topUp')
  const bar=put('div','');bar.className='between'
  if(view!=='topUp'){
   const menu=put('button','',bar);menu.className='roundX';menu.setAttribute('aria-label','Menú')
   menu.innerHTML=document.getElementById('menu').innerHTML
   menu.onclick=()=>{modal.close();document.getElementById('menu').click()}
  }
  const close=put('button','×',bar);close.className='roundX';close.setAttribute('aria-label','Cerrar')
  close.onclick=()=>{modal.close();if(view!=='topUp')document.getElementById('goMap').click()}
  put('h2',({passengerHistory:'Historial de viajes',history:'Historial de servicios',earnings:'Mis ingresos',topUp:'Recargar saldo'})[view],bar)
  bar.append(close)
  const content=put('div','Cargando…')
  modal.showModal()
  const task=fn=>run(async()=>{
   try{await fn()}catch{content.textContent='No se pudo completar la operación. Vuelve a intentarlo.'}
  })
  task(async()=>{
   if(view==='history'||view==='passengerHistory'){
    const passenger=view==='passengerHistory'
    let offset=0
    const more=put('button','Ver más')
    async function page(){
     const rows=await rpc(passenger?'my_history':'history',{offset})
     if(!offset)content.textContent=rows.length?'':'Todavía no tienes servicios.'
     for(const t of rows){
      const row=put('article','',content)
      put('small',new Date(t.created_at).toLocaleString('es-PE',{timeZone:'America/Lima',dateStyle:'medium',timeStyle:'short'}),row).className='chip'
      put('b',(labels[t.status]||t.status)+' · '+money(t.fare),row)
      if(!passenger&&t.status==='completed')put('small','Comisión '+money(t.fee)+' · Neto '+money(t.fare-t.fee),row)
      for(const [icon,stop] of [['●',t.pickup],['⚑',t.destination]])put('div',icon+'  '+address(stop),row).className='stopLine'
      const remaining=Date.parse(t.report_until)-Date.now()
      if(remaining>0&&t.assigned!==false&&['completed','cancelled'].includes(t.status)){
       const actions=put('div','',row);actions.className='historyActions'
       setTimeout(()=>actions.remove(),remaining)
       const action=(title,kind)=>{const b=put('button',title,actions);b.className='alt';b.onclick=()=>report(rpc,t,passenger,kind)}
       if(t.status==='completed')action(passenger?'Olvidé un objeto':'Objeto encontrado',passenger?'lost':'found')
       action('Reportar incidente','incident')
      }
     }
     offset+=rows.length;more.hidden=rows.length<30
    }
    more.onclick=()=>task(page);return page()
   }
   if(view==='earnings'){
    content.textContent=''
    put('h3','Ingresos generados',content)
    const period=put('select','',content);period.setAttribute('aria-label','Periodo')
    for(const [value,label] of Object.entries({today:'Hoy',yesterday:'Ayer',week:'Esta semana',last_week:'Semana pasada',month:'Este mes',last_month:'Mes pasado'}))period.add(new Option(label,value))
    const summary=put('div','',content);summary.className='metrics'
    const details=put('details','',content);details.className='incomeList'
    put('summary','Ver detalles',details)
    const list=put('div','',details),more=put('button','Ver más',details)
    let offset=0
    async function load(){
     period.disabled=more.disabled=true
     try{
      const s=await rpc('income',{period:period.value,offset})
      summary.replaceChildren()
      for(const [label,n] of [['Servicios completados',s.count],['Total de tarifas',money(s.gross)],['Comisiones',money(s.fees)],['Ganancia neta',money(s.gross-s.fees)]]){
       const card=put('div','',summary);put('small',label,card);put('b',n,card)
      }
      if(!s.count)put('p','Sin servicios en este periodo.',list)
      for(const t of s.rows){
       const row=put('section','',list)
       put('small',new Date(t.updated_at).toLocaleString('es-PE',{timeZone:'America/Lima',dateStyle:'short',timeStyle:'short'}),row).className='chip'
       put('small','Comisión '+money(t.fee),row).className='chip'
       put('div',address(t.pickup)+' → '+address(t.destination),row)
       put('b','Tarifa '+money(t.fare)+' · Neto '+money(t.fare-t.fee),row)
      }
      offset+=s.rows.length;more.hidden=offset>=s.count
     }catch{more.hidden=false;more.textContent='Reintentar';details.open=true}
     finally{period.disabled=more.disabled=false}
    }
    period.onchange=()=>{offset=0;list.replaceChildren();summary.replaceChildren();return load()}
    more.onclick=load
    return load()
   }
   const rules=await rpc('bonuses'),key='mp-live:'+uid()
   content.textContent='Ingresa el monto que deseas recargar'
   const minimum=()=>Date.now()>=Date.parse('2026-12-30T05:00:00Z')&&Date.now()<Date.parse('2027-01-02T05:00:00Z')?2:10,minimumLabel=put('small','',content)
   for(const rule of rules)put('p','Recarga desde '+money(rule.minimum)+' y recibe '+rule.percent+' % más',content).className='fareTag'
   const amount=put('input','');amount.type='number';amount.min=minimum();amount.max=500;amount.step='0.01';amount.value=10;amount.required=true;amount.setAttribute('aria-label','Monto en soles')
   const hint=put('p','')
   const cents=()=>Math.round(amount.valueAsNumber*100)
   amount.oninput=()=>{
    amount.min=minimum();minimumLabel.textContent='Monto mínimo de recarga: S/ 10.00'
    const n=cents(),rule=rules.find(r=>r.minimum<=n)
    hint.textContent=amount.validity.valid?rule?'Recibes '+money(n+Math.floor(n*(rule?.percent||0)/100)):'' : 'Revisa el monto. Máximo S/ 500.00.'
   }
   amount.oninput()
   const pay=put('button','Continuar')
   const check=put('button','Verificar recarga');check.hidden=!localStorage.getItem(key)
   const note=put('p','');note.role='status'
   const checkout=async data=>{
    note.textContent='Procesando…'
    try{
     const result=await api('/functions/v1/recarga-live',data)
     if(result.restricted){note.textContent='El importe no está habilitado para esta cuenta. Revisa el monto antes de continuar.';return}
     if(result.error){
      note.textContent=({access:'Mercado Pago no autorizó la conexión del comercio. Contacta con soporte.',limit:'Se alcanzó el límite de intentos. Espera unos minutos.',request:'Mercado Pago rechazó la solicitud de recarga. Contacta con soporte.',ledger:'No pudimos registrar la recarga. Comprueba tu saldo antes de reintentar.',link:'No se pudo validar el enlace de Mercado Pago. Contacta con soporte.'})[result.error]||'Mercado Pago no respondió. Comprueba tu saldo antes de reintentar.'
      return
     }
     note.textContent=''
     return result
    }catch{note.textContent='No se pudo conectar con el servicio de recargas. Verifica tu conexión.'}
   }
   pay.onclick=()=>task(async()=>{
    note.textContent=''
    amount.oninput();if(!amount.validity.valid)return
    const confirmedCents=cents()
    if(localStorage.getItem(key)&&!await ask('Hay una recarga anterior. Verifícala antes de repetir el pago. ¿Crear otra recarga?'))return
    if(!await ask('Monto a pagar · '+money(confirmedCents)+'. El saldo se acreditará cuando Mercado Pago confirme el pago.',{title:'Confirmar recarga',yes:'Ir a Mercado Pago'}))return
    const result=await checkout({cents:confirmedCents,confirm:true,checkout:'preference'})
    if(!result||!modal.open||!note.isConnected||key!=='mp-live:'+uid())return
    if(!result.url)return note.textContent='Las recargas aún no están disponibles.'
    if(!/^https:\/\/www[.]mercadopago[.]com(?:[.]pe\/checkout\/v1\/redirect\/?|(?:[.]pe)?\/mpe\/checkout\/start)[?]pref_id=[0-9]{1,20}-[a-f0-9-]{36}$/.test(result.url))return note.textContent='No se pudo validar el enlace de pago.'
    const url=new URL(result.url)
    localStorage.setItem(key,result.ref);check.hidden=false
    if(window.Vault)window.Vault.checkout(url.href)
    else location.assign(url.href)
    note.textContent='Cuando vuelvas, verifica el estado de tu recarga.'
   })
   const resume=()=>{if(!document.hidden&&modal.open&&check.isConnected&&!check.hidden&&!check.disabled)check.click()}
   document.addEventListener('visibilitychange',resume)
   modal.addEventListener('close',()=>document.removeEventListener('visibilitychange',resume),{once:true})
   check.onclick=()=>task(async()=>{
    const ref=localStorage.getItem(key)
    if(!ref)return
    const result=await checkout({ref})
    if(!result||localStorage.getItem(key)!==ref)return
    if(!result.paid)return note.textContent='Todavía no hay un pago aprobado.'
    localStorage.removeItem(key);check.hidden=true;note.textContent='Recarga acreditada.'
    await refresh()
   })
  })
 }
 document.getElementById('topUp').onclick=()=>open('topUp')
 let prompted=''
 async function welcome(){
  if(prompted===uid()||modal.open||!(await rpc('welcome')).pending)return
  prompted=uid()
  const d=put('dialog','',document.body);d.className='mdDialog gift'
  put('div','🎁',d).className='present'
  put('h2','¡Tienes S/ 10.00 de bono de bienvenida!',d)
  const claim=put('button','Reclamar bono',d),cancel=put('button','Cancelar',d)
  cancel.className='alt';cancel.onclick=()=>d.close()
  d.onclose=()=>d.remove()
  claim.onclick=async()=>{
   claim.disabled=true
   try{
    const result=await rpc('claim')
    d.replaceChildren()
    put('h2',result.credited?'¡Se agregaron S/ 10.00 a tu saldo disponible!':'Ya reclamaste el bono',d)
    put('button','Listo',d).onclick=()=>d.close()
    if(result.credited&&!matchMedia('(prefers-reduced-motion: reduce)').matches)for(let i=0;i<50;i++){
     const bit=put('i','',d);bit.style.background=['#ffca43','#69ca88','#ff796e','#58abed'][i%4]
     bit.animate([{transform:'translate(0,0)'},{transform:'translate('+ (Math.random()*400-200)+'px,'+(Math.random()*320-180)+'px) rotate(460deg)',opacity:0}],{duration:1100,fill:'forwards'})
    }
    await refresh()
   }catch{claim.disabled=false;claim.textContent='Reintentar'}
  }
  d.showModal()
 }
 open.welcome=welcome
 return open
}
