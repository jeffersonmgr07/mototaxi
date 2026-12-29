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
get('reference').value='Puerta lateral'
get('confirmPoint').click()
get('order').click()
assert.equal(view,'trip')
assert(!order)
get('google').click()
const signIn=city(config)
get('active').hidden=true
signIn('tester')
get('order').click()
assert(order[1].includes('Puerta lateral (-12.23400'))
assert(values.has('recent:tester'))
assert(!values.has('city-draft'))
get('menu').click()
get('drawerBody').lastElementChild.click()
assert.equal(view,'driver')
console.log('Mock planner: map adjustment, search, OAuth draft restoration, pilot request and menu OK')
