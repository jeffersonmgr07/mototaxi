import re
from playwright.sync_api import sync_playwright
from http.server import SimpleHTTPRequestHandler,ThreadingHTTPServer
import threading,os
os.chdir('web')
class H(SimpleHTTPRequestHandler):
 def log_message(self,*a):pass
srv=ThreadingHTTPServer(('127.0.0.1',0),H)
threading.Thread(target=srv.serve_forever,daemon=True).start()
with sync_playwright() as p:
 b=p.chromium.launch(channel='chrome')
 t=b.new_page(viewport={'width':390,'height':844})
 t.set_default_timeout(10000)
 errors=[];t.on('pageerror',lambda e:errors.append(str(e)))
 t.route(re.compile(r'^https://.*'),lambda r:r.abort())
 t.route('**/piloto.js',lambda r:r.fulfill(body="""
import {market} from './market.js'
import {city} from './city.js'
city({account:()=>{},native:false})
document.body.className='accountView'
document.body.dataset.screen='market'
for(const id of ['account','panel'])document.getElementById(id).hidden=false
for(const id of ['login','loading','try'])document.getElementById(id).hidden=true
let search={},rides=[]
const a='Jirón Grau, Pachacámac (-12.23000, -76.86000)',z='Plaza de Armas, Pachacámac (-12.24000, -76.85000)'
const expires=new Date(Date.now()+60000).toISOString()
async function api(path,{op,data}){
 if(op==='preview')return {price:300,low:300,high:450}
 if(op==='post')search={id:'x',people:1,pickup:a,destination:z,expires,offer:data.price,maximum:450,bids:[{id:'y',name:'Carlos',stars:4.9,trips:35,capacity:3,model:'Torito',price:350,expires}]}
 if(op==='post')search.bids.push({...search.bids[0],id:'z2',minutes:3,price:300,name:'Marcos'})
 if(op==='decline')search.bids=search.bids.filter(b=>b.id!==data.bid)
 if(op==='confirm'){search={};rides=[{ride:'abc',plate:'MDT001',status:'accepted',fare:350,riders:1,pickup:a,destination:z,fix:{lat:-12.23,lon:-76.862,seen:new Date()}}]}
 if(op==='details')return {name:'Carlos',color:'Rojo',phone:'+51900000001',yape:'900000001'}
 if(op==='options')return search
 if(op==='tracking')return rides
 if(op==='requests')return [{id:'z',people:1,offer:300,maximum:450,lat:-12.23,lon:-76.86,endlat:-12.24,endlon:-76.85,from_label:'Jirón Grau',to_label:'Plaza de Armas',expires,suggested:300}]
}
// Reproduce piloto.update() switching out of the negotiation after assignment.
const m=market(api,fn=>fn(),async()=>{if(rides.length){document.body.dataset.screen='trip';document.body.classList.add('inRide')}})
m.start()
await m.plan(a,z,1)
window.expireOffer=()=>{search.bids[0].expires=new Date(0).toISOString()}
window.newOffer=()=>{search.bids[0].expires=expires;m.start()}
window.pendingDemo=on=>{
 search=on?{id:'second',people:5,covered:3,assigned:1,total:400,pickup:a,destination:z,expires,offer:300,bids:[{id:'two',name:'Ejemplo',price:350,capacity:3,trips:4,model:'Torito',minutes:1,expires}]}:{}
 m.start()
}
window.tripStage=(stage)=>{
 rides[0].status=stage==='arrived'?'arrived':'started'
 if(stage==='arrived'||stage==='driverArrival'){rides[0].me=stage==='driverArrival';rides[0].status='arrived'}
 if(stage==='arrived')rides[0].boarding=new Date(Date.now()-61500).toISOString()
 if(stage==='group'){
  rides[0].people=5;rides[0].unit_no=1
  rides.push({...rides[0],unit_no:2,ride:'def',plate:'MDT002',status:'accepted',fix:null})
 }
 if(stage==='both')rides[1].status='started'
 if(stage==='stale')rides[0].fix=null
 m.start()
}
window.driverDemo=()=>{m.reset();document.body.classList.remove('inRide');document.body.dataset.screen='driver';document.getElementById('driver').open=true;document.getElementById('checkOffers').click()}
""",content_type="application/javascript"))
 t.goto('http://127.0.0.1:%d/'%srv.server_port)
 for i,sel in enumerate(['#proposal','#board','#live','#feed']):
  t.locator(sel).wait_for()
  if i==3:
   t.locator('#feed article').wait_for();t.locator('#feed').scroll_into_view_if_needed()
   t.locator('#feed .riderBar button').last.click()
   assert '3.50' in t.locator('#feed output').inner_text()
  print(sel,t.locator(sel).inner_text()[:180])
  assert '-12.' not in t.locator(sel).inner_text()
  t.screenshot(path='/tmp/state%d.png'%i)
  if i==0:
   assert t.locator('#map .pin').count()==2
   assert t.locator('#map .leaflet-overlay-pane svg').bounding_box()['width']>100
   assert 'Máximo' not in t.locator('#proposal').inner_text()
   t.locator('#proposal .riderBar button').last.click()
   assert '3.10' in t.locator('#proposal output').inner_text()
   t.locator('#proposal .riderBar button').first.click()
  if i==0:t.get_by_text('Buscar conductores',exact=True).click()
  if i==1:
   t.locator('#board').get_by_text('Cancelar solicitud',exact=True).click()
   t.locator('#keepSearch').click()
   assert t.locator('#board.hasOffers .bidCard').count()==2
   assert 'Llegada aprox.: 3 min' in t.locator('#board').inner_text()
   assert t.locator('[data-bid]').first.evaluate("e=>!!e.style.getPropertyValue('--remaining')")
   t.get_by_text('Rechazar',exact=True).last.click()
   t.wait_for_function("document.querySelectorAll('#board .bidCard').length===1")
   t.locator('[data-bid]').evaluate("e=>e.dataset.bid=new Date(0).toISOString()")
   t.evaluate("window.expireOffer()")
   t.get_by_text('Buscando conductores',exact=True).wait_for()
   t.evaluate('window.newOffer()')
   t.get_by_text('Aceptar',exact=True).click()
  if i==2:
   assert t.locator('.tripPin').count()==3
   assert 'Rojo' in t.locator('#units').inner_text()
   assert '900000001' not in t.locator('#units').inner_text()
   t.locator('.people').get_by_text('Llamar').click()
   assert t.locator('#contactInfo a').last.get_attribute('href')=='tel:+51900000001'
   assert t.locator('#contactInfo a').first.get_attribute('href')=='https://wa.me/51900000001'
   assert '900000001' not in t.locator('#contactInfo').inner_text()
   t.locator('#contactDialog button').click()
   t.evaluate('pendingDemo(true)')
   t.locator('#board .bidCard').wait_for()
   for width in (320,360,390,430):
    t.set_viewport_size({'width':width,'height':800})
    assert t.locator('#board .bidCard').evaluate('e=>e.scrollWidth<=e.clientWidth')
    assert t.locator('#board [data-bid]').evaluate("e=>getComputedStyle(e).backgroundImage==='none'&&parseFloat(getComputedStyle(e,'::after').height)>=e.clientHeight-1&&e.clientWidth===e.previousElementSibling.clientWidth")
   t.locator('#board .bidCard').screenshot(path='/tmp/second.png')
   t.evaluate('pendingDemo(false)')
   t.locator('#board').wait_for(state='hidden')
   t.evaluate("tripStage('arrived')")
   t.get_by_text('Listo para abordar').wait_for()
   t.locator('.waitAlert').wait_for()
   assert t.locator('.boarding').inner_text().startswith('−1:')
   assert 'Superaste' in t.locator('.waitAlert').inner_text()
   t.evaluate("tripStage('driverArrival')")
   t.get_by_text('Si el pasajero aún no sale',exact=False).wait_for()
   assert t.locator('.boarding').inner_text().startswith('−1:')
   t.evaluate("tripStage('arrived')")
   t.get_by_text('Superaste el tiempo',exact=False).wait_for()
   assert not t.locator('.payment').count()
   t.evaluate("tripStage('started')")
   t.locator('.payment').wait_for()
   assert not t.locator('.waitAlert').count()
   assert '900000001' in t.locator('#units').inner_text()
   assert 'Llegarás aprox.' in t.locator('.rideEta').inner_text()
   t.evaluate("tripStage('group')")
   t.locator('article[data-ride=def]').wait_for()
   assert t.locator('#units .payment').count()==1
   t.evaluate("tripStage('both')")
   t.get_by_text('Conductor 2 · En viaje').wait_for()
   assert t.locator('#units .payment').count()==2
   assert 'no disponible' in t.locator('.rideEta').last.inner_text()
   for width in (320,360,390,430):
    t.set_viewport_size({'width':width,'height':800})
    assert t.evaluate('document.documentElement.scrollWidth<=innerWidth'),width
   t.evaluate("tripStage('stale')")
   t.wait_for_function("document.querySelector('.rideEta').textContent.includes('no disponible')")
   assert t.locator('#units h2').filter(has_text='En viaje').count()==2
   t.evaluate("driverDemo()")
 assert not errors,errors
 t.close()
 t=b.new_page(viewport={'width':360,'height':800},has_touch=True)
 t.set_default_timeout(7000)
 t.route(re.compile(r'^https://.*'),lambda r:r.abort())
 t.route('**/piloto.js',lambda r:r.fulfill(body="""
import {city} from './city.js'
import {moto} from './market.js'
document.body.className=''
const makeMap=L.map
L.map=(...args)=>window.viewMap=makeMap(...args)
Object.defineProperty(navigator,'geolocation',{value:{watchPosition(cb){window.fix=()=>cb({coords:{latitude:-12.23,longitude:-76.86,accuracy:10},timestamp:Date.now()});return 1},clearWatch(){}}})
const rpc=async op=>op==='nearby'?{vehicles:[1,2].map(()=>({lat:-12.23,lon:-76.86,color:'verde',remaining:55}))}:{}
city({rpc,icon:moto,native:false,account:()=>{}})('demo')
window.fix()
""",content_type='application/javascript'))
 t.goto('http://127.0.0.1:%d/'%srv.server_port)
 t.wait_for_function("document.querySelectorAll('.nearMoto svg').length===2")
 assert t.evaluate('''()=>{const [a,b]=[...document.querySelectorAll('.nearMoto svg')].map(m=>m.getBoundingClientRect());return a.width===51&&Math.abs(b.x-a.x)>=51}''')
 t.locator('#map .leaflet-control-zoom-in').click()
 t.wait_for_function("window.viewMap.getZoom()===17")
 t.evaluate('window.fix()')
 assert t.evaluate('window.viewMap.getZoom()')==17
 t.locator('#where').click()
 t.locator('#choose').click()
 assert t.locator('#terrain').bounding_box()['height']==800
 assert not t.locator('#reference').count()
 t.locator('#back').click()
 t.locator('#home').wait_for()
 print('Co-located markers, GPS refresh, user zoom and full map OK')
 b.close()
with sync_playwright() as p:
 b=p.chromium.launch(channel='chrome')
 for role in ['driver','passenger']:
  for signed in [False,True]:
   t=b.new_page(viewport={'width':390,'height':844})
   t.set_default_timeout(6000)
   errors=[];t.on('pageerror',lambda e:errors.append(str(e)))
   t.add_init_script("Object.defineProperty(navigator,'geolocation',{value:{getCurrentPosition:cb=>cb({timestamp:Date.now(),coords:{latitude:-12.23,longitude:-76.86,accuracy:10}})}});window.Vault={role:()=>'%s'};window.signed=%s"%(role,str(signed).lower()))
   t.route(re.compile(r'^https://.*'),lambda r:r.abort())
   t.route('**/session.js',lambda r:r.fulfill(content_type='application/javascript',body="""
export const native=true,checked=x=>x,callback='',options={},settings={},call=()=>{},bindProfile=()=>{},doLogin=()=>{}
export const auth={initialize:async()=>({}),onAuthStateChange:()=>{},getSession:async()=>({session:window.signed?{access_token:'dummy',user:{id:'dummy'}}:null})}
export async function renderAccount(){
 document.getElementById('consent').checked=true
 const c=document.getElementById('country')
 for(let n=0;n<120;n++)c.add(new Option(n===0?'🇵🇪 Perú +51':n===1?'🇨🇱 Chile +56':'País '+n,n===0?'PE':n===1?'CL':'t'+n))
 return true
}
window.fetch=async(url,opts)=>{
 if(url.startsWith('https://api.mercadopago.com/platforms/pci/yape/v1/payment?public_key=')){
  const b=JSON.parse(opts.body)
  if(b.otp!=='012345'||b.phoneNumber!=='900000000'||opts.credentials!=='omit')throw Error('invalid tokenization')
  window.tokens=(window.tokens||0)+1
  return Response.json({live_mode:true,id:'mock-token-only',client_id:'3179654895939475',site_id:'MPE'})
 }
 if(url.endsWith('/functions/v1/recarga-live')){
  const data=JSON.parse(opts.body)
  if(opts.body.includes('012345'))throw Error('OTP leaked to server')
  if(data.ref&&!data.checkout)return Response.json({paid:true})
  if(data.cents!==200||data.checkout!=='yape'||!data.confirm)return Response.json({restricted:true})
  if(!data.ref)return Response.json({ref:'mock',publicKey:'public-test'})
  if(data.yapeToken!=='mock-token-only'||data.phone!=='900000000')throw Error('invalid Yape order')
  return Response.json({paid:false})
 }
 const op=JSON.parse(opts.body||'{}').op
 if(op==='pending'&&window.Vault.role()==='passenger')return Response.json(['sample','second'].filter(id=>!window.rated?.includes(id)).map(id=>({id,destination:'Plaza de Armas',passenger:true})))
 if(op==='rate')(window.rated??=[]).push(JSON.parse(opts.body).data.ride)
 if(op==='requests')window.requestPosition=JSON.parse(opts.body).data.lat
 const result=op==='state'?{application:'approved',available:1000,held:0,promo:1000}:['tracking','pending','requests','bonuses'].includes(op)?[]:{}
 return new Response(JSON.stringify(result))
}
"""))
   t.goto('http://127.0.0.1:%d/piloto.html?role=%s'%(srv.server_port,'passenger' if role=='driver' else 'driver'))
   t.wait_for_function("document.getElementById('loading').hidden && !document.getElementById('google').disabled")
   assert not errors, errors
   assert not t.locator('#tabs').is_visible()
   if not signed:
    assert t.locator('#login').is_visible() and not t.locator('#goMap').is_visible()
    t.evaluate("document.getElementById('goMap').click()")
    assert not t.locator('#city').is_visible()
   else:
    if role=='passenger':
     t.locator('.reviewSheet .stars button').last.click()
     t.get_by_text('Excelente',exact=True).wait_for()
     t.locator('.reviewSheet .primary').click()
     t.get_by_text('Valoración 2 de 2',exact=True).wait_for()
     t.locator('.reviewSheet .stars button').first.click()
     t.locator('.reviewSheet .primary').click()
     t.locator('#home').wait_for()
     t.wait_for_function("window.rated?.length===2")
     assert t.evaluate('window.rated')==['sample','second'] and not t.locator('.reviewSheet').is_visible()
    t.locator('#menu').click()
    items=t.locator('#drawerBody').inner_text()
    assert 'Panel de operaciones' not in items
    assert 'Modo conductor' not in items
    assert ('Mis ingresos' in items)==(role=='driver')
    t.locator('#drawerBody button').first.click()
    assert t.locator('#goMap').evaluate('b=>b.offsetWidth===b.offsetHeight')
    assert t.locator('#payInfo').is_visible()==(role=='driver')
    t.locator('#editPerson').click()
    assert t.locator('dialog #profile').is_visible()
    t.locator('dialog #mobile').fill('900000001')
    t.locator('#country').click()
    t.get_by_placeholder('Buscar país o prefijo').fill('+56')
    t.get_by_role('button',name='🇨🇱 Chile +56').click()
    assert t.locator('#mobile').input_value()=='900000001'
    assert t.locator('#country').input_value()=='CL'
    t.get_by_placeholder('Buscar país o prefijo').wait_for(state='detached')
    t.locator('#country').press('Enter')
    t.get_by_placeholder('Buscar país o prefijo').press('Escape')
    assert t.locator('#country').input_value()=='CL'
    t.locator('dialog[open] .careBar .roundX').click()
    t.locator('dialog #profile').wait_for(state='detached')
    assert t.locator('#mobile').input_value()!='900000001'
    assert t.locator('#country').input_value()=='PE'
    if role=='driver':
     t.locator('#payInfo button').click()
     t.locator('dialog[open] [name=yape]').fill('911111111')
     t.locator('dialog[open] .primary').click()
     t.get_by_text('Yape · 911111111',exact=True).wait_for()
    assert not t.locator('#refresh').is_visible()
    t.locator('#goMap').click()
    assert t.locator('#home').is_visible()==(role=='passenger')
    if role=='driver':
     assert t.locator('#checkOffers svg').get_attribute('stroke')=='#a7ef67'
     t.evaluate('''() => {
       navigator.geolocation.watchPosition=cb=>{window.gpsUpdate=lat=>cb({timestamp:Date.now(),coords:{latitude:lat,longitude:-76.86,accuracy:8}});return 77}
       navigator.geolocation.clearWatch=id=>window.cleared=id
       navigator.geolocation.getCurrentPosition=()=>{}
     }''')
     t.locator('#checkOffers').click()
     t.get_by_text('Sin ubicación · Esperando GPS',exact=True).wait_for()
     t.evaluate('window.gpsUpdate(-12.23)')
     assert t.locator('#checkOffers svg').get_attribute('stroke')=='#ff766e'
     t.get_by_text('Esperando nuevas solicitudes…').wait_for()
     t.evaluate("window.Vault.restrictions=()=>'Ahorro de batería activo';window.dispatchEvent(new Event('offline'))")
     t.get_by_text('Sin internet · Reconectando…',exact=True).wait_for()
     t.get_by_text('Ahorro de batería activo',exact=True).wait_for()
     t.evaluate("window.dispatchEvent(new Event('online'))")
     t.get_by_text('En línea · GPS activo',exact=True).wait_for()
     t.evaluate("window.dispatchEvent(new Event('driverResume'))")
     t.evaluate('window.gpsUpdate(-12.24)')
     t.wait_for_function('window.requestPosition===-12.24')
     t.locator('#checkOffers').click()
     t.get_by_text('No se aceptan servicios').wait_for()
     assert t.evaluate('window.cleared===77')
     t.locator('#topUp').click()
     t.get_by_label('Monto en soles',exact=True).wait_for()
     t.evaluate("window.Vault.checkout=url=>window.fakeLink=url;Date.now=()=>Date.parse('2026-12-31T18:00:00Z')")
     t.get_by_label('Monto en soles',exact=True).fill('10')
     t.get_by_label('Celular afiliado a Yape',exact=True).fill('900000000')
     code=t.get_by_label('Código de aprobación',exact=True)
     code.fill('012345')
     t.locator('#driverSheet').get_by_text('Pagar',exact=True).click()
     t.get_by_text('El importe no está habilitado',exact=False).wait_for()
     assert code.input_value()==''
     t.get_by_label('Monto en soles',exact=True).fill('2')
     code.fill('012345')
     t.locator('#driverSheet').get_by_text('Pagar',exact=True).click()
     t.get_by_text('Pago sin confirmar.',exact=False).wait_for()
     assert t.evaluate('!window.fakeLink && window.tokens===1 && !JSON.stringify(localStorage).includes("012345")')
     assert not t.locator('#driverSheet').get_by_text('Pagar',exact=True).is_visible()
     t.get_by_text('Verificar recarga',exact=True).click()
     t.get_by_text('Recarga acreditada.',exact=True).wait_for()
     assert t.locator('.paidSuccess svg').is_visible()
     assert not t.get_by_text('Verificar recarga',exact=True).is_visible()
     t.locator('#driverSheet').get_by_text('Continuar',exact=True).click()
     t.locator('#driverSheet').wait_for(state='hidden')
     t.locator('#available').wait_for()
   assert not errors,errors
   print('OK',role,signed)
   t.close()
 b.close()
# Exercise the bundled auth UI without sending an email or writing to hosted Auth.
with sync_playwright() as p:
 b=p.chromium.launch(channel='chrome')
 for role in ['driver','passenger']:
  t=b.new_page(viewport={'width':390,'height':844})
  t.set_default_timeout(7000)
  calls=[]
  def mock(route):
   req=route.request
   headers={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':req.headers.get('access-control-request-headers','*'),'Access-Control-Allow-Methods':'GET,POST,OPTIONS'}
   if req.method=='OPTIONS':return route.fulfill(status=204,headers=headers)
   if '/auth/v1/settings' in req.url:return route.fulfill(json={},headers=headers)
   if '/auth/v1/signup' in req.url:
    calls.append('signup')
    return route.fulfill(json={'id':'fake','email':'test@example.invalid','identities':[]},headers=headers)
   if '/auth/v1/token' in req.url:
    calls.append('password')
    return route.fulfill(status=400,json={'error_code':'invalid_credentials','message':'Invalid login credentials'},headers=headers)
   route.abort()
  t.route(re.compile(r'^https://.*'),mock)
  t.goto('http://127.0.0.1:%d/piloto.html?role=%s'%(srv.server_port,role))
  t.locator('#changeLogin').click()
  assert t.locator('#country').input_value()=='PE'
  t.locator('#email').fill('test@example.invalid')
  t.locator('#password').fill('Only-For-Local-Mock')
  t.locator('#repeatPassword').fill('Only-For-Local-Mock')
  t.locator('#signButton').click()
  t.get_by_text('Confirma la cuenta',exact=False).wait_for()
  t.locator('#changeLogin').click()
  t.locator('#password').fill('Only-For-Local-Mock')
  t.locator('#signButton').click()
  t.get_by_text('Revisa el correo y la contraseña.',exact=False).wait_for()
  assert calls==['signup','password']
  print('Registration and wrong password OK (mock)',role)
  t.close()
 t=b.new_page(viewport={'width':1440,'height':900})
 t.set_default_timeout(4000)
 errors=[]
 t.on('pageerror',lambda e:errors.append(str(e)))
 t.route('https://**',lambda r:r.abort())
 t.route('**/session.js',lambda r:r.fulfill(content_type='text/javascript',body="""export const auth={initialize:async()=>({}),getSession:async()=>({session:{}}),onAuthStateChange:()=>{}},checked=r=>r,call=async()=>({staff:true,admin:true}),callback='',url='',loadPeople=()=>{},request=async (path,payload)=>path.endsWith('moto_reports')?mockReports(payload.data):path.endsWith('moto_finance')?finance:path.endsWith('moto_business')?mockConfig(payload.data):path.endsWith('moto_people')?mockPeople(payload.data):path.endsWith('territory')?mockZones(payload):path.endsWith('console_access')?{staff:true,admin:true}:path.endsWith('map')?{at:new Date(),units:['available','started','disabled','offline','stale','accepted','arrived'].map((state,i)=>({plate:'TEST00'+i,state,model:'Torito',seats:3,...(i<2&&!window.stale?{lat:-12.23,lon:-76.86,age:1,remaining:50}:{})}))}:{at:new Date(),changes:[],online:1,fees:0,paid:0}
 function mockReports(data){
  if(data.book==='orders')return finance
  const rows=Array.from({length:33},(_,i)=>({key:'E'+i,name:'Demo',module:'people',note:'=TEST(); "ejemplo"',ts:new Date(),action:'verified',detail:{before:'pending',after:'verified'}}))
  return {rows:data.format==='screen'?rows.slice(data.offset,data.offset+30):rows,total:rows.length}
 }
 const finance={total:1,paid:1000,extra:200,welcome:0,fees:0,differences:0,pending:0,rows:[{ts:new Date(),kind:'orders',event:'mp_recharge',state:'ok',paid:true,plate:'XYZ123',name:'Demo',ref:'test-order',amount:1000,bonus:200,posted:1200}]}
 function mockConfig(data){
  if(data.config)window.bizSaved=data.config
  return {config:window.bizSaved||{revision:1,gift:1000,bps:1000,search:120,bid:15,discount:20,rules:[{minimum:3000,percent:50,enabled:false}]},history:[]}
 }
 const person={name:'Demo Uno',id:'demo',state:'active',driver:'approved',plate:'XYZ123',metrics:{driven:3,live:0,taken:2,cancelled:0},verification:'verified',pilot:true,version:[1]}
 function mockPeople(d){
  if(d.action){if(d.action!=='suspended'||d.note!=='Prueba local'||d.version[0]!==1)throw Error();person.state=d.action;return {result:d.action}}
  if(d.id)return person
  return {counts:{all:1,drivers:1,passengers:1,pending:0,review:0},total:1,rows:[person]}
 }
 const areas=[{code:'Centro',kind:'urbana',active:false,extra:0,geometry:{type:'Polygon',coordinates:[[[-76.86,-12.23],[-76.859,-12.23],[-76.859,-12.231],[-76.86,-12.23]]]},attributes:{}}]
 function mockZones({op,data}){
  if(op==='area')areas.push(data)
  if(op==='pair')window.route=data
  return {areas,price:{base:300,included:2,rate1:100,rate2:150,rate3:90,max_km:15},pairs:window.route?[window.route]:[]}
 }
"""))
 t.goto('http://127.0.0.1:%d/admin/'%srv.server_port)
 t.locator('.unit').nth(1).wait_for()
 assert t.locator('.unit').count()==2
 assert t.locator('.unit').first.bounding_box()['x']!=t.locator('.unit').last.bounding_box()['x']
 t.locator('#search').fill('TEST001')
 assert t.locator('#rows button').count()==t.locator('.unit').count()==1
 t.locator('#fit').click()
 t.locator('#ops').click()
 t.locator('.opsGrid strong').first.wait_for()
 t.locator('#live').click()
 t.evaluate('window.stale=true')
 t.locator('.unit').first.wait_for(state='detached',timeout=9000)
 assert t.locator('.unit').count()==0 and t.locator('#rows button').count()==7
 assert not errors,errors
 print('Admin fleet, overlap, search, operations and refresh OK (mock)')
 t.locator('#geo').click()
 t.locator('#sector').select_option(index=1)
 t.locator('#prepare').click()
 assert '4.80' in t.locator('#verdeRange').inner_text()
 for x,y in [(130,130),(230,130),(240,250),(140,215)]:
  t.locator('#editor').click(position={'x':x,'y':y})
 t.locator('#undo').click()
 assert '3 vértices' in t.locator('#measure').inner_text()
 t.locator('#saveTitle').click()
 t.locator('#saved button').last.wait_for()
 assert 'Borrador' in t.locator('#saved button').last.inner_text()
 t.locator('#routeTab').click()
 t.locator('#pair [name=origin]').select_option('Centro')
 t.locator('#pair [name=destination]').select_option(index=2)
 assert '4.80' in t.locator('#simulation').inner_text(),t.locator('#simulation').inner_text()
 t.locator('#pair [name=fixed]').fill('5')
 assert '4.00' in t.locator('#simulation').inner_text()
 t.locator('#pair [name=source]').fill('Simulación')
 t.locator('#pair button').click()
 t.locator('#pairs button').wait_for()
 assert t.evaluate('window.route.fixed')==500
 assert not errors,errors
 print('Geo editor draft, route, discount and cents OK (mock)')
 t.locator('#directory').click()
 t.locator('#which').select_option('drivers')
 t.locator('#lookup').fill('XYZ123')
 t.locator('#persons button').first.click()
 t.get_by_role('button',name='Suspender cuenta').click()
 t.locator('.decision textarea').fill('Prueba local')
 t.locator('.decision button[type=submit]').click()
 t.get_by_role('button',name='Reactivar cuenta').wait_for()
 assert 'Decisión registrada' in t.locator('#personStatus').inner_text()
 t.locator('#dismiss').click()
 t.locator('#live').click()
 assert not errors,errors
 print('People search, detail and suspension OK (mock)')
 t.locator('#financeTab').click()
 t.locator('#bookRows tr').first.wait_for()
 assert '12.00' in t.locator('#bookRows').inner_text()
 t.locator('[data-book=checks]').click()
 assert 'Coincide' in t.locator('#bookRows').inner_text()
 t.locator('#businessTab').click()
 t.locator('#commercial [name=bps]').fill('12.5')
 t.locator('.tier input[type=checkbox]').check()
 assert '75.00' in t.locator('#estimate').inner_text()
 t.locator('#reason').fill('Prueba simulada')
 t.locator('#saveBiz').click()
 t.get_by_role('button',name='Aplicar cambios').click()
 t.locator('#bizStatus').filter(has_text='Configuración guardada.').wait_for()
 assert t.evaluate('window.bizSaved.bps')==1250
 assert not errors,errors
 print('Finance report, reconciliation and commercial configuration OK (mock)')
 t.locator('#auditTab').click()
 t.locator('#reportNext').click()
 assert t.locator('#reportRows tr').count()==3
 with t.expect_download() as export:
  t.locator('#reportCsv').click()
 import csv
 with open(export.value.path(),encoding='utf-8-sig',newline='') as f:
  report=list(csv.reader(f,delimiter=';'))
 assert len(report)==34 and report[-1][1]=='E32' and report[1][6].startswith("'=")
 t.evaluate("window.print=()=>{window.printed=document.querySelectorAll('#paperReport tbody tr').length}")
 t.locator('#reportPdf').click()
 t.wait_for_function('window.printed===33')
 t.locator('#reportType').select_option('orders')
 assert '12.00' in t.locator('#reportRows').inner_text()
 assert not errors,errors
 print('Audit pagination, CSV escaping, full export, print and finance OK (mock)')
 b.close()
