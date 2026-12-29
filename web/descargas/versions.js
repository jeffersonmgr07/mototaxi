const choice=document.getElementById('release')
function change(){
 const path='https://github.com/jeffersonmgr07/mototaxi/releases/'
 const tag='piloto-v'+choice.value
 for(const role of ['Pasajero','Conductor']){
  const a=document.getElementById(role)
  a.href=path+'download/'+tag+'/Mototaxi-'+role+'.apk'
  a.textContent='Descargar APK '+choice.value+' ↓'
  a.setAttribute('aria-label','Descargar '+role+' '+choice.value)
 }
 document.getElementById('checks').href=path+'tag/'+tag
}
choice.onchange=change
change()
