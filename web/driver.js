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
      if(t.assigned!==false&&['completed','cancelled'].includes(t.status)){
       const action=(title,kind)=>{const b=put('button',title,row);b.className='alt';b.onclick=()=>report(rpc,t,passenger,kind)}
       if(t.status==='completed')action(passenger?'Olvidé un objeto':'Objeto encontrado',passenger?'lost':'found')
       action('Reportar incidente','incident')
      }
     }
     offset+=rows.length;more.hidden=rows.length<30
    }
    more.onclick=()=>task(page);return page()
   }
   if(view==='earnings'){
    const s=await rpc('earnings')
    content.textContent='Ingresos generados · No acredita liquidaciones'
    for(const [title,n] of [['Servicios completados',s.count],['Neto de hoy',s.today],['Total de tarifas',s.gross],['Comisiones',s.fees],['Total neto',s.gross-s.fees]]){
     const row=put('article',title,content);put('b',title==='Servicios completados'?n+(n===1?' servicio':' servicios'):money(n),row)
     const details=put('details','',row);put('summary','Ver detalles',details)
     const list=put('div','',details),more=put('button','Ver más',details)
     let offset=0,loading=false,done=false
     const day=d=>new Date(d).toLocaleDateString('es-PE',{timeZone:'America/Lima'})
     async function load(){
      if(loading||done)return
      loading=true;more.disabled=true
      try{
       const page=await rpc('history',{offset})
       for(const t of page){
        if(t.status!=='completed'||(title==='Neto de hoy'&&day(t.updated_at||t.created_at)!==day(Date.now())))continue
        const amount=title==='Comisiones'?money(t.fee):title==='Total de tarifas'?money(t.fare):money(t.fare)+' − '+money(t.fee)+' = '+money(t.fare-t.fee)
        put('p',day(t.updated_at||t.created_at)+' · '+address(t.destination)+' · '+amount,list)
       }
       offset+=page.length;done=page.length<30;more.hidden=done
       if(done&&!list.childElementCount)put('p','Sin servicios para este período.',list)
      }catch{more.textContent='Reintentar'}finally{more.disabled=false;loading=false}
     }
     details.ontoggle=()=>{if(details.open&&!offset)load()};more.onclick=load
    }
    return
   }
   const rules=await rpc('bonuses'),key='mp-live:'+uid()
   content.textContent='Ingresa el monto que deseas recargar'
   const minimum=()=>Date.now()>=Date.parse('2026-12-30T05:00:00Z')&&Date.now()<Date.parse('2026-12-31T05:00:00Z')?2:10,minimumLabel=put('small','',content)
   for(const rule of rules)put('p','Recarga desde '+money(rule.minimum)+' y recibe '+rule.percent+' % más',content).className='fareTag'
   const amount=put('input','');amount.type='number';amount.min=minimum();amount.max=500;amount.step='0.01';amount.value=minimum();amount.required=true;amount.setAttribute('aria-label','Monto en soles')
   const hint=put('p','')
   const cents=()=>Math.round(amount.valueAsNumber*100)
   amount.oninput=()=>{
    amount.min=minimum();minimumLabel.textContent='(El monto mínimo es de '+money(minimum()*100)+(minimum()===2?' solo hoy, hora de Lima':'')+')'
    const n=cents(),rule=rules.find(r=>r.minimum<=n)
    hint.textContent=amount.validity.valid?rule?'Recibes '+money(n+Math.floor(n*(rule?.percent||0)/100)):'' : 'Ingresa entre S/ '+minimum()+' y S/ 500.'
   }
   amount.oninput()
   const pay=put('button','Continuar')
   const check=put('button','Verificar recarga');check.hidden=!localStorage.getItem(key)
   const note=put('p','');note.role='status'
   pay.onclick=()=>task(async()=>{
    amount.oninput();if(!amount.validity.valid)return
    if(localStorage.getItem(key)&&!await ask('Hay una recarga anterior. Verifícala antes de repetir el pago. ¿Crear otra recarga?'))return
    if(!await ask('Vas a pagar '+money(cents())+' con dinero real para recargar tu saldo. ¿Abrir Mercado Pago?'))return
    const result=await api('/functions/v1/recarga-live',{cents:cents(),confirm:true})
    if(result.restricted)return note.textContent='Se requiere un expediente aprobado y una unidad habilitada fuera del piloto.'
    if(!result.url)return note.textContent='Recargas aún no habilitadas.'
    const url=new URL(result.url)
    if(url.origin!=='https://www.mercadopago.com.pe'||url.pathname!=='/checkout/v1/redirect')throw Error()
    localStorage.setItem(key,result.ref);check.hidden=false
    if(window.Vault)window.Vault.checkout(url.href)
    else location.assign(url.href)
   })
   check.onclick=()=>task(async()=>{
    const result=await api('/functions/v1/recarga-live',{ref:localStorage.getItem(key)})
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
