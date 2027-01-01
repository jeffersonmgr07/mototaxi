import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
const html=readFileSync('web/index.html','utf8')
assert.equal(html,readFileSync('web/piloto.html','utf8'))
const ids=Array.from(html.matchAll(/ id="([^"]+)"/g),m=>m[1])
assert.equal(ids.length,new Set(ids).size)
const src=readFileSync('web/city.js','utf8')
for(const [,id] of src.matchAll(/\$\('([^']+)'\)/g))assert(ids.includes(id),id)
for(const name of ['Marketplace','Ciudad a Ciudad','Flete'])assert(!src.includes(name))
for(const name of ['city.js','steps.js','city.css','leaflet.js','leaflet.css','session.js'])assert(readFileSync('web/'+name).length>0)
const {point,coords,encode,valid,plaza}=await import('data:text/javascript;base64,'+Buffer.from(src+'\nexport {point,coords,encode,valid,plaza}').toString('base64'))
assert(valid(plaza))
assert(!valid({...plaza,lng:NaN}))
assert.equal(coords(plaza),'-12.22991, -76.85946')
assert(encode({...plaza,name:'a'.repeat(100)}).length<=100)
assert.notEqual(encode(plaza),encode({...plaza,lat:point(plaza)[0]+0.004}))
console.log('Map pages, controls, assets and trip serialization OK')
// Run the actual planner against deterministic GPS, search, map and storage adapters.
const moduleURL='data:text/javascript;base64,'+Buffer.from(src).toString('base64')
const {city}=await import(moduleURL)
class Element {
 constructor(){this.children=[];this.classList={contains:()=>false,add(){},toggle(){}};this.value='';this.clientHeight=520}
 addEventListener(name,f){this['on'+name]=f}
 insertAdjacentHTML(){}
 append(...nodes){this.children.push(...nodes)}
 replaceChildren(){this.children=[]}
 get lastElementChild(){return this.children.at(-1)}
 get childElementCount(){return this.children.length}
 focus(){}
 querySelector(){return null}
 showModal(){this.open=true}
 close(){this.open=false;this.onclose?.()}
 click(){this.onclick()}
}
const elements=Object.fromEntries(ids.map(k=>[k,new Element()]))
const get=id=>elements[id]
get('markerLabel').append(new Element())
global.document={getElementById:get,querySelectorAll:()=>[],createElement:()=>new Element(),body:new Element()}
global.ResizeObserver=class{observe(){}}
global.matchMedia=()=>({matches:false})
const values=new Map()
global.localStorage=global.sessionStorage={setItem:(k,v)=>values.set(k,v),getItem:k=>values.get(k),removeItem:k=>values.delete(k)}
const dummy={addTo(){return this},on(){},clearLayers(){}}
const fakeMap={on(){},invalidateSize(){},setView(){},fitBounds(){},getSize(){return {divideBy:()=>({add(){}})}},containerPointToLatLng(){return {...plaza,wrap:()=>({...plaza,lat:-12.234})}},distance:(a,[b])=>Math.abs((a.lat??a[0])-b)*111000}
global.L={map:()=>fakeMap,control:{zoom:()=>dummy,attribution:()=>dummy},tileLayer:()=>dummy,marker:()=>dummy,layerGroup:()=>dummy,divIcon:()=>({})}
let view,order
const config={account:v=>view=v,request:(a,b)=>order=[a,b]}
city(config)
get('where').click()
get('address').value='Mercado'
global.fetch=async()=>({ok:true,json:async()=>({features:[{properties:{name:'Mercado'},geometry:{coordinates:[-76.86,-12.22]}}]})})
await get('query').onsubmit({preventDefault(){}})
get('results').children[0].click()
assert(!get('plan').hidden)
get('to').click()
get('choose').click()
assert(!get('reference'))
get('confirmPoint').click()
await new Promise(resolve=>setTimeout(resolve,0))
get('order').click()
assert.equal(view,'login')
assert(!order)
get('google').click()
const signIn=city(config)
get('active').hidden=true
signIn('tester')
get('order').click()
assert(order[1].includes('Mercado (-12.23400'))
assert(values.has('recent:tester'))
assert(!values.has('city-draft'))
get('menu').click()
get('drawerBody').lastElementChild.click()
assert.equal(view,'driver')
console.log('Mock planner: map adjustment, search, OAuth draft restoration, pilot request and menu OK')
const {nearby}=await import(moduleURL)
assert.deepEqual(nearby([{properties:{name:'Posta',street:'Jirón Grau',district:'Pachacámac'}}]),{name:'Posta',detail:'Jirón Grau · Pachacámac'})
assert.equal(nearby([{properties:{street:'Avenida Manuel Valle'}}]).name,'Avenida Manuel Valle')
assert.equal(nearby([]),undefined)
for(const file of ['service','territory','piloto']){
 const code=readFileSync('web/'+file+'.js','utf8')
 for(const [,id] of code.matchAll(/(?:\$|el)\('([^']+)'\)/g))assert(file==='territory'?readFileSync('web/admin/index.html','utf8').includes('id="'+id+'"'):ids.includes(id),id)
}
Element.prototype.setAttribute=function(k,v){this[k]=v}
Element.prototype.getAttribute=function(k){return this[k]}
Element.prototype.querySelectorAll=function(){return this.children.filter(b=>b['aria-pressed']==='true')}
Element.prototype.remove=function(){this.removed=true}
const {community}=await import('data:text/javascript;base64,'+readFileSync('web/service.js').toString('base64'))
let payload,result,returned=false
Element.prototype.dataset={}
const social=community(async(path,{op,data})=>{
 if(op==='pending')return [{id:'ride',passenger:true,destination:'Mercado'}]

 payload=data
},fn=>{result=fn()},()=>{returned=true})
await social.pending()
const form=document.body.lastElementChild.children[1]
const [,,stars,tags,note]=form.children
stars.children[2].click();assert(!note.hidden);note.value='Test'
stars.children[4].click();assert(note.hidden);tags.children[1].click()
form.onsubmit({preventDefault(){}});await result
assert(returned)
assert.deepEqual(payload,{ride:'ride',stars:5,badges:['Vehículo limpio'],note:''})
console.log('Place names, trip links and five-star feedback OK')
for(let i=2;i<=12;i++){
 get('more').click()
 assert.equal(get('order').hidden,false)
 if(i>3)assert(get('capacity').textContent.includes(String(Math.ceil(i/3)).padStart(2,'0')+' mototaxis'))
}
get('less').click()
assert.equal(get('riders').textContent,11)
console.log('Capacity planner for 1–12 passengers OK')
const {street,searchLocal}=await import(moduleURL)
for(const q of ['Girón Comercio','Jr. Comercio','Jirón Comercio','Comercio'])assert.equal(street(q),'comercio')
const queries=[]
global.fetch=async url=>{
 const q=url.searchParams.get('q')
 queries.push(q)
 const names=q==='comercio'?['Jirón Comercio']:q==='Calle 10'?['Calle 100','Calle 10']:[]
 return {ok:true,json:async()=>({features:names.map(name=>({properties:{name,district:'Pachacámac'},geometry:{coordinates:[-76.86,-12.23]}}))})}
}
assert.equal((await searchLocal('Girón Comercio',plaza))[0].name,'Jirón Comercio')
assert.deepEqual(queries,['Jirón Comercio','comercio'])
assert.deepEqual((await searchLocal('Calle 10',plaza)).map(p=>p.name),['Calle 10'])
console.log('Pachacámac aliases and numbered streets OK')
const {address}=await import(moduleURL)
assert.equal(address('Jirón Grau, Pachacámac (-12.23100, -76.85333)'),'Jirón Grau, Pachacámac')
assert.equal(address('Plaza de Armas (Centro) (-12.23100, -76.85333)'),'Plaza de Armas (Centro)')
assert.equal(address('Punto elegido (-12.23100, -76.85333)'),'Ver punto en el mapa')
assert(!readFileSync('android/MainActivity.java','utf8').includes('FLAG_SECURE'))
const {spreadMotos}=await import(moduleURL)
const position={x:100,y:120},overlap=Array.from({length:2},()=>{
 const svg={style:{}}
 return {svg,marker:{getLatLng:()=>position,getElement:()=>({querySelector:()=>svg})}}
})
spreadMotos({getZoom:()=>15,getSize:()=>({x:360}),latLngToContainerPoint:p=>p},overlap,[position])
assert.notEqual(overlap[0].svg.style.transform,overlap[1].svg.style.transform)
assert.deepEqual(position,{x:100,y:120})
console.log('Two co-located drivers remain separate from each other and pickup')
