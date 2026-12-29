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
   label.append(hint,img);div.append(remove)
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
}
