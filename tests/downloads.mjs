import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import vm from 'node:vm'
const html=readFileSync('web/index.html','utf8')
const admin=readFileSync('web/admin/index.html','utf8')
for(const app of [html,readFileSync('web/piloto.html','utf8'),readFileSync('web/city.js','utf8')])assert(!/Panel de operaciones|id="review"|id="mfa"|\/admin\//.test(app))
for(const path of ['market','territory','fleet']){
 for(const [,id] of readFileSync('web/'+path+'.js','utf8').matchAll(/\$\('([^']+)'\)/g))assert((path==='market'?html:admin).includes('id="'+id+'"'),id)
}
console.log('Download center and DOM bindings OK')
const center=readFileSync('web/descargas/index.html','utf8')
assert(!center.includes('<select')&&!center.includes('versions.js'))
assert.equal((center.match(/\.apk"/g)||[]).length,2)
assert.deepEqual([...new Set(center.match(/piloto-v[^"/]+/g))],['piloto-v0.10.4-ensayo'])
for(const role of ['Conductor','Pasajero'])assert(center.includes('/piloto-v0.10.4-ensayo/Mototaxi-'+role+'.apk'))
for(const hostname of ['descargas.motodriver.lat','app.motodriver.lat','appassets.androidplatform.net']){
 let next=''
 vm.runInNewContext(readFileSync('web/download-host.js','utf8'),{location:{hostname,pathname:'/',replace:path=>next=path}})
 assert.equal(next,hostname==='descargas.motodriver.lat'?'/descargas/':'')
}
for(const started of [false,true]){
 let next=''
 const location={hostname:'app.motodriver.lat',pathname:'/piloto',search:'?code=example',replace:path=>next=path}
 vm.runInNewContext(readFileSync('web/download-host.js','utf8'),{location,history:{replaceState(){}},URLSearchParams,sessionStorage:{getItem:k=>started?(k.endsWith('return')?Date.now()+20000:'test'):null}})
 assert.equal(next,started?'/admin/?code=example':'')
}
