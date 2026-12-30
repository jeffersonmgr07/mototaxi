const el=id=>document.getElementById(id)
export function steps(parent){
 const form=el('evidence'),send=form.querySelector('[value=submit]'),draft=form.querySelector('[value=draft]')
 form.querySelector('.steps')?.remove()
 const bar=document.createElement('progress'),title=document.createElement('h3')
 bar.max=3;parent.prepend(bar,title)
 const groups=[
 ['Datos personales','f_portrait','d_birth'],
 ['Identificación oficial','f_identity','f_reverse','d_document','d_expiry','d_license','f_license'],
 ['Tu mototaxi','f_vehicle','d_brand','d_model','d_color','d_plate','d_year','f_insurance','f_permit']]
 const panels=groups.map(([, ...ids])=>{
  const div=document.createElement('div')
  for(const id of ids){
   const input=el(id),label=input.parentElement
   div.append(label)
   if(input.type!=='file')continue
   label.className='upload'
   const img=document.createElement('img'),hint=document.createElement('small'),remove=document.createElement('button')
   img.alt='Vista previa';img.hidden=remove.hidden=true
   hint.textContent=id==='f_vehicle'?'Incluye la placa y el vehículo completo.':id==='f_portrait'?'Usa una imagen ficticia.':'Incluye las cuatro esquinas y evita reflejos.'
   remove.type='button';remove.className='plain';remove.textContent='Quitar selección'
   label.append(hint,img);div.append(remove);sourcePicker(input,id,label)
   remove.onclick=()=>{input.value='';input.onchange()}
   input.onchange=()=>{
    const f=input.files[0]
    if(img.src)URL.revokeObjectURL(img.src)
    img.removeAttribute('src');img.hidden=true;remove.hidden=!f
    const invalid=f&&(!['image/png','image/jpeg','application/pdf'].includes(f.type)||!f.size||f.size>4194304)
    input.setCustomValidity(invalid?'Usa JPG, PNG o PDF de hasta 4 MB.':'')
    if(invalid)return input.reportValidity()
    if(f?.type.startsWith('image/')){img.src=URL.createObjectURL(f);img.hidden=false}
   }
  }
  parent.append(div);return div
 })
 const name=document.createElement('p')
 name.textContent=el('first').value+' '+el('last').value+' · Edita tus datos en Mi perfil.'
 panels[0].prepend(name)
 const select=document.createElement('button')
 select.type='button';select.className='vehicleChoice'
 select.innerHTML='<img src="./icon.svg" alt=""><span>Mototaxi<small>Tres ruedas · Pachacámac</small></span><b>›</b>'
 const choice=document.createElement('div'),question=document.createElement('h3')
 question.textContent='Elige tu vehículo'
 choice.append(question,select);parent.prepend(choice)
 select.onclick=()=>{choice.hidden=true;display(0)}
 const today=new Date().toLocaleDateString('sv-SE')
 el('d_birth').max=today;el('d_expiry').min=today
 Object.assign(el('d_year'),{min:'1950',max:String(new Date().getFullYear()+1)})
 const nav=document.createElement('div');nav.className='between steps'
 const prev=document.createElement('button'),next=document.createElement('button')
 prev.type=next.type='button';prev.className='alt';next.className='forward'
 prev.textContent='Atrás';next.textContent='Siguiente →'
 nav.append(prev,next);form.insertBefore(nav,draft)
 let page=0
 function display(n){
  page=n;bar.value=n+1;title.textContent=(n+1)+' de 3 · '+groups[n][0]
  panels.forEach((p,i)=>p.hidden=i!==n)
  prev.hidden=n===0;send.hidden=false
  next.hidden=n===2;send.hidden=draft.hidden=n!==2
 }
 prev.onclick=()=>display(page-1)
 next.onclick=()=>{
  for(const input of panels[page].querySelectorAll('input'))if(!input.reportValidity())return
  display(page+1);title.scrollIntoView({block:'center'})
 }
 form.onkeydown=e=>{if(e.key==='Enter'&&e.target.tagName==='INPUT'&&page<2){e.preventDefault();next.click()}}
 display(0)
 if(!el('d_plate').value){
  panels[0].hidden=bar.hidden=nav.hidden=title.hidden=true
  select.addEventListener('click',()=>{bar.hidden=nav.hidden=title.hidden=false})
 }else choice.hidden=true
}
function sourcePicker(input,id,label){
 const sheet=document.createElement('dialog')
 const heading=document.createElement('h2'),guide=document.createElement('p')
 heading.textContent=label.firstChild.textContent.split(' · ')[0]
 guide.textContent=id==='f_vehicle'?'Fotografía el vehículo completo, de frente y con la placa visible.':id==='f_portrait'?'Centra el rostro en un lugar con buena luz.':'Evita reflejos, sombras y recortes. Deben verse las cuatro esquinas.'
 const example=document.createElement('div')
 example.className='example'
 example.innerHTML='<svg viewBox="0 0 180 100" fill="none" stroke="currentColor" stroke-width="4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path stroke="#008957" d="M8 25V8h20m124 0h20v17m0 50v17h-20M28 92H8V75"/>'+
  (id==='f_vehicle'?'<path d="M50 72l6-44q0-10 10-10h48q10 0 10 10l6 44zM57 51h66M90 19v31M53 41l-11-9m84 9 11-9M59 74v9m62-9v9"/><rect x="75" y="55" width="30" height="12" fill="#28df89"/>':id==='f_portrait'?'<circle cx="90" cy="36" r="18"/><path d="M53 83q8-48 37-19 29-29 37 19"/>':'<rect x="39" y="19" width="102" height="62" rx="7"/><path d="M91 37h35m-35 12h28m-28 12h33"/><rect x="51" y="33" width="26" height="33" fill="#28df89"/>')+'</svg>'
 const note=document.createElement('strong');note.textContent='Solo material ficticio de prueba'
 sheet.append(heading,guide,example,note)
 function action(name,fn,cls='row'){
  const button=document.createElement('button')
  button.type='button';button.className=cls;button.textContent=name;button.onclick=fn;sheet.append(button)
 }
 function choose(accept,capture){
  input.accept=accept
  if(capture)input.setAttribute('capture',id==='f_portrait'?'user':'environment')
  else input.removeAttribute('capture')
  sheet.close();input.click()
 }
 if(location.hostname!=='appassets.androidplatform.net')action('Tomar foto',()=>choose('image/jpeg,image/png',true))
 action('Elegir de la galería',()=>choose('image/jpeg,image/png',false))
 action('Elegir un archivo',()=>choose('image/jpeg,image/png,application/pdf',false))
 action('×',()=>sheet.close(),'roundX');sheet.lastChild.setAttribute('aria-label','Cerrar');sheet.prepend(sheet.lastChild)
 const open=document.createElement('button')
 open.type='button';open.className='addPhoto';open.textContent='+ Agregar archivo'
 open.onclick=()=>sheet.showModal()
 input.addEventListener('change',()=>{open.textContent=input.files.length?'Cambiar archivo':'+ Agregar archivo'})
 label.after(open,sheet)
}
