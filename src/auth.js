import {countries} from '../web/countries.js'
import {AuthClient} from '@supabase/auth-js'
const url='https://efoymqtsceiouueiezxa.supabase.co', apikey='sb_publishable_P96cZewSRxDw_L03wEE13g_yp4Jy8AS'
const el=id=>document.getElementById(id)
export const native=location.hostname==='appassets.androidplatform.net'
export const options={passkeys:false,sms:false,google:true}
export const callback=native?('pe.mototaxi.'+(window.Vault?.role()||'passenger')+'://auth/callback'):location.origin+'/piloto.html'
const storage=native?{
 getItem:k=>window.Vault.read(k),
 setItem:(k,v)=>{if(!window.Vault.save(k,v))throw Error('No se pudo proteger la sesión.')},
 removeItem:k=>window.Vault.erase(k)
}:undefined
export const auth=new AuthClient({url:url+'/auth/v1',headers:{apikey},storageKey:'moto-04',
 flowType:'pkce',detectSessionInUrl:true,persistSession:true,autoRefreshToken:true,storage,
 experimental:{passkey:options.passkeys}})
export function checked(r){
 if(r.error){
  const code=r.error.code
  throw Error(({email_not_confirmed:'Confirma el correo antes de ingresar.',invalid_credentials:'Revisa el correo y la contraseña.',over_email_send_rate_limit:'Límite de correos alcanzado. Espera antes de reenviar.',weak_password:'Usa una contraseña más segura.'})[code]||'No se completó el acceso. Revisa tu conexión o vuelve a intentarlo.')
 }
 return r.data
}
export const settings=fetch(url+'/auth/v1/settings',{headers:{apikey},cache:'no-store'}).then(r=>r.json()).catch(()=>({}))
async function request(path,body){
 const session=checked(await auth.getSession()).session
 if(!session)throw Error('Inicia sesión de nuevo.')
 const file=body instanceof File
 const r=await fetch(url+path,{method:'POST',headers:{apikey,Authorization:'Bearer '+session.access_token,'Content-Type':file?body.type:'application/json'},body:file?body:JSON.stringify(body),cache:'no-store'})
 const data=await r.json().catch(()=>null)
 if(!r.ok){
  if(r.status===401)throw Error('Sesión vencida. Vuelve a ingresar.')
  if(data?.message==='Cuenta no disponible'){el('panel').hidden=true;el('review').hidden=true;throw Error('Cuenta suspendida o sin confirmar.')}
  if(data?.code==='23505')throw Error('Ya existe un registro verificado. Solicita revisión.')
  throw Error('Solicitud rechazada. Revisa tus permisos, datos y archivos.')
 }
 return data
}
export const call=(op='view',data={})=>request('/rest/v1/rpc/moto_account',{op,data})
const review=(op,target,note,expires)=>request('/rest/v1/rpc/moto_review',{op,target,note,expires})
const pass=async()=>options.passkeys&&!native&&window.isSecureContext&&!!window.PublicKeyCredential&&(await settings).passkeys_enabled
export function doLogin(run,refresh){
 el('google').onclick=()=>run(async()=>{
  if(!options.google||!(await settings).external?.google){el('mail').open=true;return 'Google aún no está conectado. Puedes usar tu correo.'}
  const result=checked(await auth.signInWithOAuth({provider:'google',options:{redirectTo:callback,skipBrowserRedirect:native}}))
  if(native)window.Vault.browse(result.url)
 })
 let registering=false
 el('changeLogin').onclick=()=>{
  registering=!registering
  el('password').value=el('repeatPassword').value=''
  el('intro').textContent=registering?'Crea tu cuenta':'Inicia sesión'
  el('signButton').value=registering?'register':'enter'
  el('signButton').textContent=registering?'Crear cuenta':'Iniciar sesión'
  el('password').autocomplete=registering?'new-password':'current-password'
  el('password').placeholder=registering?'Al menos 12 caracteres':'Tu contraseña'
  el('changeLogin').textContent=registering?'Ya tengo cuenta · Iniciar sesión':'Regístrate'
  el('forgot').hidden=el('repeatPassword').required=registering
  el('repeatRow').hidden=!registering
  el('msg').textContent=''
 }
 el('credentials').onsubmit=e=>{
  e.preventDefault()
  const register=registering
  run(async()=>{
   const email=el('email').value.trim(),password=el('password').value
   if(register&&password!==el('repeatPassword').value)return 'Las contraseñas no coinciden.'
   if(register&&password.length<12)return 'Usa al menos 12 caracteres.'
   el('password').value=el('repeatPassword').value=''
   const result=checked(register?await auth.signUp({email,password,options:{emailRedirectTo:callback}}):await auth.signInWithPassword({email,password}))
   if(!result.session)return 'Si corresponde, recibirás un correo. Confirma la cuenta y vuelve a ingresar aquí.'
   await refresh()
  })
 }
 el('forgot').onclick=()=>run(async()=>{
  if(!el('email').reportValidity())return
  checked(await auth.resetPasswordForEmail(el('email').value.trim(),{redirectTo:callback}))
  return 'Si el correo está registrado, abre el enlace en este mismo dispositivo.'
 })
 el('newPassword').onsubmit=e=>{e.preventDefault();run(async()=>{
  checked(await auth.updateUser({password:el('replacement').value}));el('replacement').value='';el('newPassword').hidden=true;return 'Contraseña actualizada.'
 })}
 for(const [id,scope] of Object.entries({logout:'local',others:'others',global:'global'}))el(id).onclick=e=>{
  e.preventDefault();run(async()=>{if(scope!=='local'&&!confirm('¿Confirmas el cierre de otras sesiones?'))return
   checked(await auth.signOut({scope}));return 'Sesiones cerradas.'
  })
 }
 pass().then(on=>{el('keyLogin').hidden=!on})
 el('keyLogin').onclick=()=>run(async()=>{checked(await auth.signInWithPasskey());await refresh()})
 el('addKey').onclick=()=>run(async()=>{checked(await auth.registerPasskey());await refresh()})
 if(options.sms)settings.then(s=>{el('auth').hidden=!s.external?.phone})
 el('auth').onsubmit=e=>{e.preventDefault();run(async()=>{
  if(!options.sms)return
  const phone='+51'+el('cell').value
  if(el('otp').disabled){checked(await auth.signInWithOtp({phone}));el('otp').disabled=el('challenge').hidden=false;el('otp').required=true;el('send').textContent='Validar código';return}
  checked(await auth.verifyOtp({phone,token:el('otp').value,type:'sms'}));await refresh()
 })}
}
const labels={birth:'Fecha de nacimiento',expiry:'Vencimiento del documento',year:'Año de fabricación',plate:'Placa',document:'DNI o CE',license:'Licencia',brand:'Marca',model:'Modelo',color:'Color'}
const files={reverse:'Reverso de identificación',identity:'Frente de identificación',license:'Licencia',portrait:'Foto personal',vehicle:'Foto del vehículo',insurance:'SOAT o CAT',permit:'Permiso de circulación'}
let runner,restore,uid,dossier,people=[]
function field(parent,label,id,type='text',value=''){
 const l=document.createElement('label'),i=document.createElement('input')
 l.textContent=label;i.type=type;i.id=id;i.required=true
 if(type==='file')i.accept='image/jpeg,image/png,application/pdf'
 else {i.value=value;i.maxLength=60;i.minLength=2}
 l.append(i);parent.append(l);return i
}
function button(parent,label,task){
 const b=document.createElement('button');b.textContent=label;b.type='button';b.className='alt';b.onclick=()=>runner(task);parent.append(b)
}
function line(parent,text){const p=document.createElement('p');p.textContent=text;parent.append(p)}
function queue(){
 const list=el('queue');list.replaceChildren()
 for(const {person:p,file:f,pilot} of people){
  const label=[p.given_name,p.surname,p.phone,p.state,p.verification==='review'?'Celular en revisión':p.verification,f?.state].join(' ')
  if(!label.toLowerCase().includes(el('filter').value.toLowerCase()))continue
  const box=document.createElement('details'),summary=document.createElement('summary')
  summary.textContent=label;box.append(summary);list.append(box)
  if(f){
   line(box,[f.plate,...Object.keys(labels).slice(1).map(k=>f.vehicle[k])].join(' · '))
   if(f.state==='pending_review')for(const [key,title] of Object.entries(files))if(f.docs[key])button(box,title,async()=>{
    const path=f.docs[key]
    if(!path?.startsWith(p.id+'/'+(key==='reverse'?'identity':key)+'/'))throw Error('Ruta inválida')
    const result=await request('/storage/v1/object/sign/moto-evidence/'+path,{expiresIn:60})
    const a=document.createElement('a');a.href=url+'/storage/v1'+result.signedURL;a.rel='noreferrer noopener';a.target='_blank';a.textContent='Abrir durante 60 segundos';box.append(a)
   })
  }
  for(const [op,name] of Object.entries({verified:'Verifiqué el teléfono',rejected_phone:'Rechazar celular',...(!pilot?{invite:'Invitar al piloto'}:{}),...(f?.state==='pending_review'?{approved:'Aprobar conductor',rejected:'Rechazar expediente',corrections_required:'Solicitar corrección'}:{}),...(p.state==='active'?{suspended:'Suspender'}:{active:'Reactivar'})})){
   button(box,name,async()=>{
    const note=prompt(name+' · Motivo de 5 a 250 caracteres (sin datos sensibles)')
    if(!note)return
    const expires=op==='approved'?prompt('Vencimiento más próximo AAAA-MM-DD'):null
    if(op==='approved'&&!expires)return
    await review(op,p.id,note,expires);await restore()
   })
  }
  button(box,'Historial',async()=>{for(const r of await review('history',p.id))line(box,[r.ts,r.action,r.reason].join(' · '))})
 }
}
export function bindProfile(run,refresh){
 runner=run;restore=refresh
 el('removePhoto').onclick=()=>portrait('')
 el('photo').onchange=()=>run(async()=>{
  const f=el('photo').files[0];el('photo').value=''
  if(!f)return
  if(!['image/jpeg','image/png'].includes(f.type)||f.size>6000000)return 'Elige un JPG o PNG de hasta 6 MB.'
  const img=await createImageBitmap(f),size=Math.min(img.width,img.height)
  const canvas=document.createElement('canvas');canvas.width=canvas.height=200
  canvas.getContext('2d').drawImage(img,(img.width-size)/2,(img.height-size)/2,size,size,0,0,200,200)
  img.close();portrait(canvas.toDataURL('image/jpeg',.78))
 })
 const regions=new Intl.DisplayNames(['es'],{type:'region'})
 const choices=countries.map(([iso,dial,pattern])=>({iso,dial,name:regions.of(iso),valid:new RegExp('^('+pattern+')$')})).sort((a,b)=>a.name.localeCompare(b.name,'es'))
 for(const c of choices)el('country').add(new Option(String.fromCodePoint(...Array.from(c.iso,l=>127397+l.charCodeAt(0)))+' '+c.name+'  +'+c.dial,c.iso))
 el('country').value='PE'
 const resetSharing=()=>{el('optPhone').checked=false;el('verified').textContent='Sin verificar'}
 el('country').addEventListener('change',resetSharing)
 el('mobile').addEventListener('input',resetSharing)
 el('profile').onsubmit=e=>{e.preventDefault();run(async()=>{
  const region=choices.find(c=>c.iso===el('country').value)
  if(!region?.valid.test(el('mobile').value)||region.dial.length+el('mobile').value.length>15)return 'Revisa el celular y el país seleccionado.'
  await request('/rest/v1/rpc/moto_market',{op:'profile',data:{country:region.iso,gender:el('wallet').hidden?undefined:el('gender').value,city:el('locality').value,share:el('optPhone').checked,share_active:el('optPhone').checked,avatar:el('avatar').getAttribute('src'),personal_only:true,first:el('first').value,last:el('last').value,phone:'+'+region.dial+el('mobile').value,accept:el('consent').checked}})
  el('profile').closest('dialog')?.close('saved')
  await refresh()
 })}
 el('filter').oninput=queue
 let pendingFactor
 el("enroll").onclick=()=>run(async()=>{
  if(checked(await auth.mfa.listFactors()).totp.length)return "Ya hay un autenticador vinculado."
  const factor=checked(await auth.mfa.enroll({factorType:"totp"}));pendingFactor=factor.id
  el("qr").src=factor.totp.qr_code;el("qr").hidden=false;return "Escanea este QR privado y valida el código."
 })
 el('elevate').onclick=()=>run(async()=>{
  if(!/^\d{6}$/.test(el('totp').value.trim()))return 'Ingresa los seis dígitos de tu autenticador.'
  const factor=pendingFactor?{id:pendingFactor}:checked(await auth.mfa.listFactors()).totp[0]
  if(!factor)return 'Configura primero el autenticador con el operador.'
  checked(await auth.mfa.challengeAndVerify({factorId:factor.id,code:el('totp').value.trim()}));el('totp').value='';pendingFactor=null;el('qr').removeAttribute('src');el('qr').hidden=true;await refresh()
  if(!el('review').hidden){
   el('review').scrollIntoView({block:'start'})
   return 'Panel de operaciones habilitado.'
  }
 })
 el('evidence').onsubmit=e=>{
  e.preventDefault();const op=e.submitter.value
  run(async()=>{
   if(!el('d_plate').reportValidity())return
   const vehicle={},docs={...dossier?.docs}
   for(const k of Object.keys(labels))if(k!=='plate')vehicle[k]=el('d_'+k).value
   for(const k of Object.keys(files)){
    const file=el('f_'+k).files[0];if(!file)continue
    const ext=({'image/jpeg':'jpg','image/png':'png','application/pdf':'pdf'})[file.type]
    if(!ext||file.size>4194304||!file.size)return 'Revisa el formato y tamaño de los archivos.'
    docs[k]=uid+'/'+(k==='reverse'?'identity':k)+'/'+crypto.randomUUID()+'.'+ext
    await request('/storage/v1/object/moto-evidence/'+docs[k],file)
   }
   await call(op,{plate:el('d_plate').value,vehicle,docs});await refresh();return op==='draft'?'Borrador guardado.':'Expediente enviado.'
  })
 }
}
export async function renderAccount(driver){
 const user=checked(await auth.getUser()).user;uid=user.id
 const {contact:c,file:f,admin,staff,tester}=await call()
 const prefs=await request('/rest/v1/rpc/moto_service',{op:'settings'})
 el('profileEmail').value=user.email||'Sin correo'
 el('locality').value=prefs.city||'Lima'
 el('optPhone').checked=!!prefs.share&&!!prefs.shared_number
 for(const k of ['yape','plin'])el(k).value=prefs[k]||''
 portrait(prefs.avatar)
 dossier=f
 el('name').textContent=c?.given_name||'Completa tu perfil'
 el('personal').open=!c
 el('first').value=c?.given_name||user.user_metadata?.given_name||''
 el('last').value=c?.surname||user.user_metadata?.family_name||''
 const region=countries.find(([iso])=>iso===prefs.country)||countries.find(([,dial])=>c?.phone?.startsWith('+'+dial))||['PE','51']
 el('country').value=region[0]
 el('gender').value=prefs.gender||'N'
 el('mobile').value=c?.phone?.slice(1+region[1].length)||''
 el('consent').checked=!!c
 el('verified').textContent=({verified:'Verificado',changing:'Sin verificar',rejected:'Observado',pending:'Sin verificar',review:'En revisión'})[c?.verification]||'Sin verificar'
 el('notice').textContent=!c?'':!tester?'Confirma tu correo y guarda el perfil para solicitar viajes.':''
 el('onboard').hidden=!c||!driver
 el('progress').textContent=(({pending_review:'En revisión',approved:'Aprobado',corrections_required:'Por corregir',rejected:'Rechazado',draft:'Borrador'})[f?.state]||'Nueva solicitud')+' '+(f?.reason||'')
 el('evidence').hidden=!!f&&!['draft','corrections_required'].includes(f.state)
 const parent=el('fields')
 for(const img of parent.querySelectorAll('img[src]'))URL.revokeObjectURL(img.src)
 parent.replaceChildren()
 for(const [k,title] of Object.entries(labels))field(parent,title,'d_'+k,['birth','expiry'].includes(k)?'date':k==='year'?'number':'text',k==='plate'?f?.plate:f?.vehicle?.[k])
 el('d_plate').pattern='[A-Za-z0-9\\-]{5,10}'
 for(const [k,title] of Object.entries(files))field(parent,title+(f?.docs[k]?' · cargado':''),'f_'+k,'file').required=!f?.docs[k]
 parent.dispatchEvent(new Event('ready'))
 el('keys').hidden=!(await pass())
 el('keyList').replaceChildren()
 if(!el('keys').hidden)for(const key of checked(await auth.passkey.list()))button(el('keyList'),'Eliminar '+(key.friendly_name||key.created_at),async()=>{
  if(confirm('¿Eliminar esta llave? Conserva otro método de acceso.')){checked(await auth.passkey.delete({passkeyId:key.id}));await restore()}
 })
 if(native&&window.Vault.canLock()){
  const b=el('lock');b.hidden=false;b.textContent=window.Vault.locked()?'Desactivar bloqueo local':'Activar bloqueo local'
  b.onclick=()=>window.Vault.toggle()
 }
 el('review').hidden=!admin||native;el('mfa').hidden=!staff||admin||native
 if(admin&&!native){people=await review('list');queue()}
 return !!c&&tester
}

function portrait(src){
 const img=el('avatar')
 if(src)img.src=src
 else img.removeAttribute('src')
 img.hidden=el('removePhoto').hidden=!src
}
