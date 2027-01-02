import {report} from './care.js'
export function workspace(api,run,refresh,money,address,labels,uid,home){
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
   const rules=await rpc('bonuses'),key='mp-live:'+uid(),pending='yape:'+uid()
   content.replaceChildren()
   content.className='yapeFields'
   const minimum=()=>Date.now()>=Date.parse('2026-12-30T05:00:00Z')&&Date.now()<Date.parse('2027-01-02T05:00:00Z')?2:10
   function field(label,type,mode,limit){
    const box=put('label',label,content)
    const input=put('input','',box)
    input.type=type;input.inputMode=mode;input.required=true;input.autocomplete='off'
    input.setAttribute('aria-label',label)
    if(limit)input.maxLength=limit
    return input
   }
   const amount=field('Monto en soles','number','decimal')
   amount.min=minimum();amount.max=500;amount.step='0.01';amount.placeholder='0.00'
   put('small','Mínimo S/ 10.00',content)
   for(const rule of rules)put('p','Recarga desde '+money(rule.minimum)+' y recibe '+rule.percent+' % más',content).className='fareTag'
   const hint=put('small','',content)
   const phone=field('Celular afiliado a Yape','tel','numeric',9)
   phone.placeholder='9XXXXXXXX'
   const otp=field('Código de aprobación','password','numeric',6)
   otp.placeholder='6 dígitos'
   put('small','Genéralo en Yape. Nunca ingreses tu clave personal.',content)
   const note=put('p','');note.className='yapeStatus';note.role='status'
   const pay=put('button','Pagar')
   const check=put('button','Verificar recarga');check.className='alt'
   const sync=()=>{
    check.hidden=!localStorage.getItem(key)
    pay.hidden=!!localStorage.getItem(pending)
    content.hidden=pay.hidden
   }
   sync()
   if(pay.hidden)note.textContent='Hay una recarga por confirmar. Verifica su estado antes de volver a pagar.'
   const cents=()=>Math.round(amount.valueAsNumber*100)
   amount.oninput=()=>{
    amount.min=minimum()
    const n=cents(),rule=rules.find(r=>r.minimum<=n)
    hint.textContent=amount.validity.valid&&rule?'Recibes '+money(n+Math.floor(n*rule.percent/100)):''
   }
   for(const field of [phone,otp])field.oninput=()=>{field.value=field.value.replace(/[^0-9]/g,'')}
   modal.addEventListener('close',()=>{otp.value=phone.value=''},{once:true})
   const checkout=data=>api('/functions/v1/recarga-live',data)
   const showError=result=>{
    note.textContent=result.restricted?'El importe no está habilitado para esta cuenta. Revisa el monto antes de continuar.':({
     configuration:'Yape aún no está habilitado para este comercio.',limit:'Espera unos minutos antes de volver a intentar.',amount:'Revisa el importe de la recarga.',access:'Mercado Pago no autorizó la conexión del comercio.',request:'Mercado Pago rechazó la solicitud. Comprueba tu saldo antes de reintentar.',expired:'La solicitud venció. Genera un código nuevo.',invalid:'Revisa tu celular y genera otro código.'
    })[result.error]||'No pudimos confirmar el pago. Revisa tu saldo antes de reintentar.'
   }
   const finish=async(result,ref)=>{
    if(localStorage.getItem(key)!==ref||key!=='mp-live:'+uid())return
    if(!result.paid&&!result.declined&&!result.absent){
     check.hidden=false;note.textContent='Pago sin confirmar. Verifica la recarga antes de volver a pagar.'
     return
    }
    localStorage.removeItem(key);localStorage.removeItem(pending);sync()
    if(result.absent){note.textContent='No se encontró la operación. Comprueba en Yape que no hubo un débito antes de intentar otra vez.';return}
    if(result.declined){note.textContent='Pago rechazado. Revisa tu celular y genera otro código.';return}
    content.hidden=pay.hidden=true
    check.hidden=true
    note.className='paidSuccess'
    note.innerHTML='<svg aria-hidden="true" viewBox="0 0 80 80"><circle cx="40" cy="40" r="38" fill="#dbf4df"/><circle cx="40" cy="40" r="29" fill="#147448"/><path d="M26 40l10 10 19-21" fill="none" stroke="white" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/></svg>'
    put('strong','Recarga acreditada.',note)
    const done=put('button','Continuar')
    const leave=()=>{modal.close();home()}
    done.onclick=close.onclick=leave
    try{await refresh()}catch{put('small','Actualiza tu saldo cuando recuperes la conexión.',note)}
   }
   pay.onclick=()=>task(async()=>{
    if(localStorage.getItem(pending))return
    amount.oninput()
    if(!amount.validity.valid){note.textContent='Revisa el monto. Máximo S/ 500.00.';return}
    if(!/^9[0-9]{8}$/.test(phone.value)){note.textContent='Ingresa los 9 dígitos de tu celular Yape.';return}
    if(!/^[0-9]{6}$/.test(otp.value)){note.textContent='Ingresa el código de aprobación de 6 dígitos.';return}
    const data={checkout:'yape',cents:cents(),confirm:true},number=phone.value
    amount.disabled=phone.disabled=otp.disabled=true
    note.textContent='Validando…'
    try{
     const setup=await checkout(data)
     if(!setup.publicKey||!setup.ref)return showError(setup)
     if(!modal.open||!otp.isConnected||key!=='mp-live:'+uid())return
     const ref=setup.ref
     const body=JSON.stringify({phoneNumber:number,otp:otp.value,requestId:crypto.randomUUID()})
     otp.value=''
     const response=await fetch('https://api.mercadopago.com/platforms/pci/yape/v1/payment?public_key='+encodeURIComponent(setup.publicKey),{
      method:'POST',headers:{'Content-Type':'application/json'},body,credentials:'omit',redirect:'error',cache:'no-store',referrerPolicy:'no-referrer',signal:AbortSignal.timeout?.(12000)
     })
     const token=await response.json().catch(()=>({}))
     if(!response.ok||!token.id||token.live_mode!==true||token.site_id!=='MPE'||String(token.client_id)!=='3179654895939475'){
      note.textContent='No se pudo validar Yape. Revisa tu celular y genera un código nuevo.';return
     }
     if(!modal.open||!otp.isConnected||key!=='mp-live:'+uid())return
     localStorage.setItem(key,ref);localStorage.setItem(pending,ref);sync()
     check.hidden=true;note.textContent='Procesando pago…'
     const result=await checkout({...data,ref,phone:number,yapeToken:token.id})
     if(['invalid','expired','request','access','configuration','amount'].includes(result.error)){
      localStorage.removeItem(pending);localStorage.removeItem(key);sync();return showError(result)
     }
     await finish(result,ref)
    }catch{sync();note.textContent=localStorage.getItem(pending)?'Verifica la recarga antes de volver a pagar.':'No se pudo conectar con Yape. Revisa tu conexión.'}
    finally{amount.disabled=phone.disabled=otp.disabled=false;otp.value=''}
   })
   check.onclick=()=>task(async()=>{
    const ref=localStorage.getItem(key)
    if(ref)await finish(await checkout({ref}),ref)
   })
  })
 }
 document.getElementById('topUp').onclick=()=>open('topUp')
 let prompted=''
 async function welcome(){
  if(prompted===uid()||modal.open)return
  const offer=await rpc('welcome')
  if(!offer.pending||modal.open||prompted===uid())return
  prompted=uid()
  const d=put('dialog','',document.body);d.className='mdDialog gift'
  put('div','🎁',d).className='present'
  put('h2','¡Tienes '+money(offer.amount??1000)+' de bono de bienvenida!',d)
  const claim=put('button','Reclamar bono',d),cancel=put('button','Cancelar',d)
  cancel.className='alt';cancel.onclick=()=>d.close()
  d.onclose=()=>d.remove()
  claim.onclick=async()=>{
   claim.disabled=true
   try{
    const result=await rpc('claim',{expected:offer.amount??1000})
    if(result.changed)prompted=''
    d.replaceChildren()
    put('h2',result.credited?'¡Se agregaron '+money(result.credited)+' a tu saldo disponible!':result.changed?'El bono cambió. Vuelve a consultar.':result.paused?'El bono está pausado':'Ya reclamaste el bono',d)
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
