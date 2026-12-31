const el=id=>document.getElementById(id)
function add(box,tag,text='',cls=''){
 const node=document.createElement(tag)
 node.textContent=text;node.className=cls;box.append(node);return node
}
function header(d){
 if(d.id==='contactDialog'&&d.open&&d.querySelector('.careBar')){const h=d.querySelector('#contactInfo h2');if(h){d.querySelector('.careBar h2').replaceWith(h);d.setAttribute('aria-label',h.textContent)}}
 if(!d.open||d.matches('#drawer,#list,#finder,.fullPage')||d.querySelector('.careBar'))return
 const title=d.querySelector('h2')||add(d,'h2','MotoDriver')
 const close=d.querySelector('.roundX,.closeReview')||add(d,'button','×')
 if(!close.onclick&&!close.form)close.onclick=()=>d.close()
 close.type=close.form?.method==='dialog'?'submit':'button'
 const bar=add(d,'div','','careBar')
 if(close.form?.method==='dialog')close.onclick=()=>d.close()
 close.classList.add('roundX');close.ariaLabel||='Cerrar'
 d.setAttribute('aria-label',title.textContent)
 bar.append(title,close);d.prepend(bar)
}
new MutationObserver(records=>{
 for(const {target} of records)if(target.tagName==='DIALOG')header(target)
}).observe(document.body,{attributes:true,subtree:true,attributeFilter:['open']})
function dialog(title){
 const d=add(document.body,'dialog','','mdPrompt care')
 add(d,'h2',title);d.addEventListener('close',()=>setTimeout(()=>d.remove(),0));return d
}
function picker(select){
 if(select.disabled||select.multiple)return
 const d=dialog(select.ariaLabel||select.labels?.[0]?.firstChild?.textContent?.trim()||'Selecciona una opción')
 const search=select.length>10&&add(d,'input')
 const list=add(d,'div','','pickList')
 const clean=s=>s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'')
 function fill(){
  list.replaceChildren()
  for(const opt of select.options){
   if(opt.hidden||opt.disabled||search&&!clean(opt.text).includes(clean(search.value.trim())))continue
   const b=add(list,'button',opt.text,'alt')
   b.setAttribute('aria-pressed',String(opt.selected))
   b.onclick=()=>{
    d.close()
    if(!select.isConnected||opt.selected)return
    select.selectedIndex=opt.index
    for(const type of ['input','change'])select.dispatchEvent(new Event(type,{bubbles:true}))
   }
  }
  if(!list.childElementCount)add(list,'p','Sin resultados')
 }
 if(search){search.placeholder=select.length>100?'Buscar país o prefijo':'Buscar';search.oninput=fill}
 fill();d.showModal()
 d.onkeydown=e=>{
  if(!['ArrowDown','ArrowUp'].includes(e.key))return
  e.preventDefault()
  const buttons=[...list.querySelectorAll('button')],i=buttons.indexOf(document.activeElement)
  buttons[i<0?0:i+(e.key==='ArrowDown'?1:-1)]?.focus()
 }
 if(!search)list.querySelector('[aria-pressed=true]')?.focus()
}
document.addEventListener('pointerdown',()=>document.body.classList.add('touchMode'),true)
for(const type of ['keydown','mousedown','click'])document.addEventListener(type,e=>{
 if(type==='keydown')document.body.classList.remove('touchMode')
 if(e.target.tagName!=='SELECT'||e.target.multiple)return
 if(type==='keydown'&&!['ArrowUp','ArrowDown','Enter',' '].includes(e.key))return
 e.preventDefault()
 if(type!=='mousedown')picker(e.target)
},true)
export function profileMode(driver,rpc,icon,verify){
 const registered=el('consent').checked,profile=el('profile'),read=el('profileRead'),pay=el('payInfo')
 el('editPerson').hidden=read.hidden=!registered
 pay.hidden=!driver||!registered
 el('consent').parentElement.hidden=registered&&!driver
 el('first').readOnly=el('last').readOnly=driver&&registered&&el('evidence').hidden
 el('defaultMoto').innerHTML=driver?icon():''
 if(!driver)el('vehicleCard').replaceChildren()
 profile.hidden=registered
 read.replaceChildren();pay.replaceChildren()
 if(!registered)return
 const photo=el('avatar').getAttribute('src')
 if(photo)add(read,'img').src=photo
 else if(driver)add(read,'div','','unitAvatar').innerHTML=icon()
 add(read,'strong',[el('first').value,el('last').value].join(' '))
 add(read,'p',el('profileEmail').value)
 add(read,'div',[el('country').selectedOptions[0]?.text,el('mobile').value].join(' '))
 add(read,'span',el('verified').textContent,'chip')
 if(el('verified').textContent!=='Verificado')add(read,'button','Verificar celular','plain').onclick=()=>verify(dialog,add)
 if(driver)add(read,'div',el('gender').selectedOptions[0]?.text)
 el('editPerson').onclick=e=>{
  e.preventDefault()
  const d=dialog('Editar datos'),snapshot=Array.from(profile.querySelectorAll('input,select'),i=>[i,i.value,i.checked])
  const badge=el('verified').textContent
  const marker=document.createComment('perfil')
  profile.before(marker);d.append(profile);profile.hidden=false
  const output=add(d,'output')
  const observer=new MutationObserver(()=>output.textContent=el('msg').textContent)
  observer.observe(el('msg'),{childList:true})
  d.onclose=()=>{
   observer.disconnect()
   if(d.returnValue!=='saved'&&!document.body.classList.contains('signedOut')){
    for(const [i,value,checked] of snapshot){i.value=value;if(i.type==='checkbox')i.checked=checked}
    el('verified').textContent=badge
    if(photo)el('avatar').src=photo
    else el('avatar').removeAttribute('src')
    el('avatar').hidden=el('removePhoto').hidden=!photo
   }
   profile.hidden=true;marker.replaceWith(profile)
  }
  d.showModal()
 }
 if(!driver)return
 const bar=add(pay,'div','','between')
 add(bar,'h3','Información para pagos')
 const edit=add(bar,'button','Editar','miniEdit')
 for(const key of ['yape','plin'])add(pay,'p',(key==='yape'?'Yape':'Plin')+' · '+(el(key).value||'Sin registrar'))
 add(pay,'small','El pasajero verá estos números al iniciar el viaje de tu unidad.')
 edit.onclick=()=>{
  const d=dialog('Información para pagos'),form=add(d,'form')
  add(form,'p','Deja en blanco los medios de pago que no utilizas o que no deseas compartir.')
  for(const key of ['yape','plin']){
   const i=el(key).cloneNode();i.removeAttribute('id');i.name=key;i.value=el(key).value
   add(form,'label',key==='yape'?'Yape':'Plin').append(i)
  }
  const status=add(form,'output'),save=add(form,'button','Guardar','primary')
  form.onsubmit=async e=>{
   e.preventDefault();if(save.disabled)return
   save.disabled=true
   const data=Object.fromEntries(new FormData(form))
   try{
    await rpc('payments',data)
    if(!d.open)return
    for(const k of ['yape','plin'])el(k).value=data[k]
    d.close();profileMode(driver,rpc,icon,verify)
   }catch{status.textContent='No se guardaron los cambios. Revisa los números y tu acceso.'}
   finally{save.disabled=false}
  }
  d.showModal()
 }
}
