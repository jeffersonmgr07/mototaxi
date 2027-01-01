import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import vm from 'node:vm'
const html=readFileSync('web/index.html','utf8')
for(const path of ['market','territory','fleet']){
 for(const [,id] of readFileSync('web/'+path+'.js','utf8').matchAll(/\$\('([^']+)'\)/g))assert(html.includes('id="'+id+'"'),id)
}
console.log('Download center and DOM bindings OK')
const center=readFileSync('web/descargas/index.html','utf8')
assert(!center.includes('<select')&&!center.includes('versions.js'))
assert.equal((center.match(/\.apk"/g)||[]).length,2)
assert.deepEqual([...new Set(center.match(/piloto-v[^"/]+/g))],['piloto-v0.10.3-ensayo'])
for(const role of ['Conductor','Pasajero'])assert(center.includes('/piloto-v0.10.3-ensayo/Mototaxi-'+role+'.apk'))
for(const hostname of ['descargas.motodriver.lat','app.motodriver.lat','appassets.androidplatform.net']){
 let next=''
 vm.runInNewContext(readFileSync('web/download-host.js','utf8'),{location:{hostname,pathname:'/',replace:path=>next=path}})
 assert.equal(next,hostname==='descargas.motodriver.lat'?'/descargas/':'')
}
