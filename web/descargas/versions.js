const choice=document.getElementById('release')
function change(){
 const path='https://github.com/jeffersonmgr07/mototaxi/releases/'
 const tag='piloto-v'+choice.value
 for(const role of ['Pasajero','Conductor']){
  const a=document.getElementById(role)
  a.href=path+'download/'+tag+'/Mototaxi-'+role+'.apk'
  a.textContent='Descargar APK '+choice.value.replace('-ensayo',' · Ensayo')+' ↓'
  a.setAttribute('aria-label','Descargar '+role+' '+choice.value)
 }
 document.getElementById('checks').href=path+'tag/'+tag
}
choice.onchange=change
change()
// Keep the previous release available until both signed apps and checksums exist.
if(typeof fetch==='function'){
 let selected=false
 choice.addEventListener('change',()=>{selected=true})
 fetch('https://api.github.com/repos/jeffersonmgr07/mototaxi/releases/tags/piloto-v0.9.5',{referrerPolicy:'no-referrer'})
  .then(r=>r.ok?r.json():null).then(release=>{
   if(!release||!['Mototaxi-Pasajero.apk','Mototaxi-Conductor.apk','SHA256SUMS.txt'].every(name=>release.assets?.some(a=>a.name===name&&a.size>0)))return
   const previous=choice.value
   choice.prepend(new Option('0.9.5 · Firma permanente','0.9.5'))
   choice.value=selected?previous:'0.9.5'
   change()
  }).catch(()=>{})
}
