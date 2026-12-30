import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import vm from 'node:vm'
const dom={release:{value:'0.9.5-ensayo'},Pasajero:{setAttribute(){}},Conductor:{setAttribute(){}},checks:{}}
vm.runInNewContext(readFileSync('web/descargas/versions.js','utf8'),{document:{getElementById:id=>dom[id]}})
for(const v of ['0.9.5','0.9.5-ensayo','0.9.4-ensayo','0.9.3-ensayo','0.9.2-ensayo','0.9.1','0.9.1-ensayo','0.8','0.7','0.6']){
 dom.release.value=v;dom.release.onchange()
 for(const role of ['Conductor','Pasajero'])assert(dom[role].href.endsWith('/piloto-v'+v+'/Mototaxi-'+role+'.apk'))
 assert(dom.checks.href.endsWith('piloto-v'+v))
}
const html=readFileSync('web/index.html','utf8')
for(const path of ['market','territory','fleet']){
 for(const [,id] of readFileSync('web/'+path+'.js','utf8').matchAll(/\$\('([^']+)'\)/g))assert(html.includes('id="'+id+'"'),id)
}
console.log('Download center and DOM bindings OK')
const center=readFileSync('web/descargas/index.html','utf8')
assert(center.includes('<option value="0.9.5-ensayo">'))
for(const role of ['Conductor','Pasajero'])assert(center.includes('/piloto-v0.9.5-ensayo/Mototaxi-'+role+'.apk'))
for(const hostname of ['descargas.motodriver.lat','app.motodriver.lat','appassets.androidplatform.net']){
 let next=''
 vm.runInNewContext(readFileSync('web/download-host.js','utf8'),{location:{hostname,pathname:'/',replace:path=>next=path}})
 assert.equal(next,hostname==='descargas.motodriver.lat'?'/descargas/':'')
}
