/* Pruebas deterministas en Node >=20; no acceden a Supabase ni a Internet. */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {webcrypto} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {MessageChannel} from 'node:worker_threads';
import path from 'node:path';
const root=path.dirname(path.dirname(fileURLToPath(import.meta.url))), base='https://marc.test/Controloperativo/', prefix='co-pwa-/Controloperativo/-';
const release=JSON.parse(fs.readFileSync(path.join(root,'pwa-release.json'),'utf8')).sequence;
const expected=Object.keys(JSON.parse(fs.readFileSync(path.join(root,`sw-v3-r${release}.js`),'utf8').match(/const FILES=(\{[\s\S]*?\});/)[1])).length+1;
const sdk='https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.49.4/dist/umd/supabase.js';
const file=n=>fs.readFileSync(path.join(root,n));
const data=new Map();
const key=r=>typeof r==='string'?r:r.url;
const caches={async keys(){return [...data.keys()]},async delete(k){return data.delete(k)},async open(k){if(!data.has(k))data.set(k,new Map());const m=data.get(k);return {async put(r,v){m.set(key(r),v.clone())},async match(r){return m.get(key(r))?.clone()}}}};
let offline=false, corrupt=false, requestCount=0, skip=0, claimed=0;
const clients=[{id:'old',url:base,postMessage(){}},{id:'new',url:base,postMessage(){}}];
const events={};
const worker={registration:{scope:base,active:{scriptURL:base+'sw.js'},showNotification:async()=>{}},clients:{matchAll:async()=>clients,claim:async()=>claimed++,openWindow:async()=>{}},skipWaiting:async()=>skip++,addEventListener:(n,cb)=>events[n]=cb};
async function fetchMock(url){requestCount++;if(offline)throw Error('offline');url=String(url);if(url===sdk)return new Response('/* SDK simulado */',{headers:{'Content-Type':'application/javascript'}});const p=new URL(url).pathname.replace('/Controloperativo/','');if(corrupt&&p.endsWith('/reporte-hoy-217.js'))return new Response('archivo corrupto');return new Response(file(p),{headers:{'Content-Type':p.endsWith('.html')?'text/html':'application/javascript'}})}
vm.runInNewContext(file('sw.js').toString(),{self:worker,URL,Response,fetch:fetchMock,caches,crypto:webcrypto,AbortController,setTimeout,clearTimeout,console});
async function lifecycle(n,args={}){let job;events[n]({...args,waitUntil:p=>job=p});await job;}
async function request(url,mode='cors',id='new',method='GET'){let job;events.fetch({request:{url,mode,method},clientId:id,respondWith:p=>job=p});return job?await job:null;}
const old=await caches.open(prefix+'v3-r7');await old.put(base+'reporte-hoy-217.js?v=3-r2',new Response('r7'));
await (await caches.open('marc-push-consent-/Controloperativo/')).put(base+'__marc_push_consent__',new Response('yes'));
await (await caches.open('co-pwa-/Controloperativo/talleres-piloto/-v3-r7')).put('pilot',new Response('yes'));
corrupt=true;await assert.rejects(lifecycle('install'),/Integridad incorrecta/);assert(!data.has(prefix+`v3-r${release}-verified`));assert(data.has(prefix+'v3-r7'));console.log('OK instalación incompleta/corrupta rechazada sin borrar versión previa');
corrupt=false;await lifecycle('install');assert.equal(skip,1);assert.equal(data.get(prefix+`v3-r${release}-verified`).size,expected);await lifecycle('activate');assert.equal(claimed,1);assert(data.has(prefix+'v3-r7'));console.log('OK instalación íntegra y puente desde r7; caché antigua preservada');
let count=requestCount;offline=true;let res=await request(base,'navigate');assert.equal(await res.text(),file(`pwa/v3-r${release}/index.html`).toString());assert.equal(requestCount,count);assert.equal(await (await request(base+'reporte-hoy-217.js?v=3-r2','cors','old')).text(),'r7');assert.equal((await request(base+`pwa/v3-r${release}/reporte-hoy-217.js`)).status,200);assert.equal(await request('https://db.example/rest/v1/ventas'),null);assert.equal(await request('https://db.example/functions/v1/manuales-protegidos','cors','new','POST'),null);assert.equal(await request(base+'pwa-release.json'),null);assert.equal(await request(base+`pwa/v3-r${release}/reporte-hoy-217.js`,'cors','new','POST'),null);console.log('OK offline coherente, compatibilidad con página anterior, exclusión de API y POST');
offline=false;count=requestCount;assert.equal(await (await request(base+'index.html','navigate')).text(),file(`pwa/v3-r${release}/index.html`).toString());assert.equal(requestCount,count);console.log('OK navegación online no sustituye el HTML activo por una respuesta de red');
await lifecycle('message',{data:{type:'MARC_CLIENT_RELEASE',release:release},source:clients[1]});assert(data.has(prefix+'v3-r7'));clients.shift();await lifecycle('message',{data:{type:'MARC_CLIENT_RELEASE',release:release},source:clients[0]});assert(!data.has(prefix+'v3-r7'));assert(data.has('marc-push-consent-/Controloperativo/'));assert(data.has('co-pwa-/Controloperativo/talleres-piloto/-v3-r7'));console.log('OK limpieza diferida, sin eliminar consentimiento push ni caché piloto');
const snap=base+`pwa/v3-r${release}/`;data.get(prefix+`v3-r${release}-verified`).delete(snap+'index.html');assert.equal(await (await request(base,'navigate')).text(),file(`pwa/v3-r${release}/index.html`).toString());assert(data.get(prefix+`v3-r${release}-verified`).has(snap+'index.html'));console.log('OK recuperación de caché desde snapshot verificado');

console.log('OK: pruebas del worker de la versión activa');
