if(location.hostname==='descargas.motodriver.lat'&&location.pathname==='/')location.replace('/descargas/')
// Return the Google authorization code only to the tab that initiated the console flow.
if(location.hostname==='app.motodriver.lat'&&['/','/piloto','/piloto.html'].includes(location.pathname)&&location.search){
 const q=new URLSearchParams(location.search)
 if((q.has('code')||q.has('error'))&&Number(sessionStorage.getItem('md-console-return'))>Date.now()&&sessionStorage.getItem('md-console-v1-code-verifier')){
  const target='/admin/'+location.search
  history.replaceState(null,'',location.pathname)
  location.replace(target)
 }
}
