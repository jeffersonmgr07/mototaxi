import assert from 'node:assert/strict'
import {safety,report,operations,vehicle} from '../web/care.js'
import {moto} from '../web/market.js'
class Node {
 constructor(tag){this.tag=tag;this.children=[];this.textContent='';this.value=''}
 append(...nodes){this.children.push(...nodes)}
 add(option){this.append(option);this.value||=option.value}
 replaceChildren(){this.children=[]}
 showModal(){this.open=true}
 close(){this.open=false;this.onclose?.()}
 remove(){this.removed=true}
 all(){return [this,...this.children.flatMap(n=>n instanceof Node?n.all():[])]}
 find(key){return this.all().find(n=>n.tag===key||n.textContent===key)}
}
const elements={},body=new Node('body'),get=id=>elements[id]??=new Node(id)
global.document={getElementById:get,body,createElement:tag=>new Node(tag)}
global.localStorage={getItem:()=>null,removeItem:()=>{}}
global.Option=class {constructor(text,value){this.text=text;this.value=value}}
const calls=[],data={emergency:null}
async function rpc(op,args){
 calls.push([op,args])
 if(op==='emergency')data.emergency=args.contact
 if(op==='recover')return {}
 if(op==='my_vehicle')return {plate:'ABC123',model:'Torito',color:'Rojo',change:'Solicitada'}
 if(op==='groups')return [{id:'g',people:5,units:[{fare:300,status:'completed'},{fare:400,status:'accepted'},{fare:900,status:'cancelled'}]}]
 return data
}
const load=safety(rpc,()=>1,true)
await load()
assert(get('emergency').find('No se ha guardado ningún número'))
await get('emergency').find('Editar').onclick()
let modal=body.children.at(-1)
const inputs=modal.all().filter(n=>n.tag==='input')
inputs[0].value='Contacto';inputs[1].value='911111111'
assert.equal(modal.find('select').value,'PE')
assert(modal.find('select').children.length>200)
const send=dialog=>dialog.find('form').onsubmit({preventDefault(){}})
await send(modal)
 if(modal.find('h2').textContent!=='Contacto de emergencia')assert(!modal.find('form'))
assert.equal(data.emergency.phone,'+51911111111')
assert(get('emergency').find('Contacto · Familiar · +51911111111'))
for(const kind of ['lost','incident','found']){
 report(rpc,{id:'trip',recent_trip:true},kind!=='found',kind)
 modal=body.children.at(-1)
 if(kind==='lost'){
  await Promise.resolve()
  assert(!modal.find('a'))
  await modal.find('Contactar con soporte').onclick()
 }
 modal.find('textarea').value='Prueba'
 await send(modal)
 if(modal.find('h2').textContent!=='Contacto de emergencia')assert(!modal.find('form'))
 const [op,args]=calls.at(-1)
 assert.equal(op,'report');assert.equal(args.ride,'trip');assert.equal(args.kind,kind)
}
await vehicle(rpc,null,()=>1,moto)
assert(!get('vehicleCard').find('Registrar nueva unidad'))
assert.equal(get('defaultMoto').innerHTML,moto('Rojo'))
assert.notEqual(moto('Rojo'),moto('Azul'))
assert(!moto('<script>').includes('<script>'))
operations(rpc,null,'')
const section=get('carePanel').children.find(n=>n.find('Servicios múltiples'))
section.open=true;section.ontoggle();await Promise.resolve()
assert(section.all().some(n=>n.textContent.includes('S/ 7.00')))
console.log('Emergency editor, reports, private recovery, avatar, replacement lock and group totals OK (mock DOM)')
