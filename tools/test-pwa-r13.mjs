/* Pruebas deterministas en Node >=20; no acceden a Supabase ni a Internet. */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {webcrypto} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {MessageChannel} from 'node:worker_threads';
import path from 'node:path';
const root=path.dirname(path.dirname(fileURLToPath(import.meta.url))), base='https://marc.test/Controloperativo/', prefix='co-pwa-/Controloperativo/-';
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
corrupt=true;await assert.rejects(lifecycle('install'),/Integridad incorrecta/);assert(!data.has(prefix+'v3-r13-verified'));assert(data.has(prefix+'v3-r7'));console.log('OK instalación incompleta/corrupta rechazada sin borrar versión previa');
corrupt=false;await lifecycle('install');assert.equal(skip,1);assert.equal(data.get(prefix+'v3-r13-verified').size,22);await lifecycle('activate');assert.equal(claimed,1);assert(data.has(prefix+'v3-r7'));console.log('OK instalación íntegra y puente desde r7; caché antigua preservada');
let count=requestCount;offline=true;let res=await request(base,'navigate');assert((await res.text()).includes('Control operativo · V3-r13'));assert.equal(requestCount,count);assert.equal(await (await request(base+'reporte-hoy-217.js?v=3-r2','cors','old')).text(),'r7');assert.equal((await request(base+'pwa/v3-r13/reporte-hoy-217.js')).status,200);assert.equal(await request('https://db.example/rest/v1/ventas'),null);assert.equal(await request('https://db.example/functions/v1/manuales-protegidos','cors','new','POST'),null);assert.equal(await request(base+'pwa-release.json'),null);assert.equal(await request(base+'pwa/v3-r13/reporte-hoy-217.js','cors','new','POST'),null);console.log('OK offline coherente, compatibilidad con página anterior, exclusión de API y POST');
offline=false;count=requestCount;assert((await (await request(base+'index.html','navigate')).text()).includes('V3-r13'));assert.equal(requestCount,count);console.log('OK navegación online no sustituye el HTML activo por una respuesta de red');
await lifecycle('message',{data:{type:'MARC_CLIENT_RELEASE',release:13},source:clients[1]});assert(data.has(prefix+'v3-r7'));clients.shift();await lifecycle('message',{data:{type:'MARC_CLIENT_RELEASE',release:13},source:clients[0]});assert(!data.has(prefix+'v3-r7'));assert(data.has('marc-push-consent-/Controloperativo/'));assert(data.has('co-pwa-/Controloperativo/talleres-piloto/-v3-r7'));console.log('OK limpieza diferida, sin eliminar consentimiento push ni caché piloto');
const snap=base+'pwa/v3-r13/';data.get(prefix+'v3-r13-verified').delete(snap+'index.html');assert((await (await request(base,'navigate')).text()).includes('V3-r13'));assert(data.get(prefix+'v3-r13-verified').has(snap+'index.html'));console.log('OK recuperación de caché desde snapshot verificado');
// Gestor de cliente: operaciones activas, versión candidata, cambio de controlador y no retroceso.
const handlers={},intervals=[],saved=new Map(),session=new Map();let registrations=0,activated=0,reloads=0,manifest=9,dialog=false;
const storage=m=>({getItem:k=>m.get(k)??null,setItem:(k,v)=>m.set(k,v)});
const makeWorker=n=>({scriptURL:base+`sw-v3-r${n}.js`,postMessage(d,ports){if(d.type==='MARC_RELEASE')ports[0].postMessage({release:n});if(d.type==='MARC_ACTIVATE')activated++;}});
const r8=makeWorker(8),r9=makeWorker(9),reg={active:r8,waiting:null,installing:null,addEventListener(){}};
const sw={controller:r8,getRegistration:async()=>reg,register:async()=>{registrations++;reg.waiting=r9;return reg;},addEventListener:(n,cb)=>handlers[n]=cb};
const inputs={email:{value:''},password:{value:''},opDialog:{hidden:true}};
const document={querySelector:q=>q.includes('meta')?{content:'8'}:dialog?{}:null,readyState:'complete',hidden:false,activeElement:{matches:()=>false},addEventListener:(n,cb)=>handlers[n]=cb};
const ctx={URL,Response,MessageChannel,AbortController,Date,console,document,location:{href:base,reload:()=>reloads++},navigator:{onLine:true,serviceWorker:sw},localStorage:storage(saved),sessionStorage:storage(session),setTimeout,clearTimeout,setInterval:(f,n)=>intervals.push([f,n]),fetch:async()=>new Response(JSON.stringify({sequence:manifest,version:`V3-r${manifest}`,worker:`sw-v3-r${manifest}.js`})),addEventListener:(n,cb)=>handlers[n]=cb,$:id=>inputs[id],pwaLabel8(){},pwaReady8:false,busy:true,authBusy:false,pwaAuthChecks8:0,syncing7:false,offline7:false,checkingEpoch126:false,adminPending144:false,liveLoads6:0,liveRunning6:false,supervisorReportsLoading213:false,marcasEnCurso:new Map(),draft:null,liveDirty6:new Set(),profile:null,active:'home',adminSection144:'',saveChain8:Promise.resolve()};ctx.window=ctx;
vm.createContext(ctx);vm.runInContext(file('pwa/v3-r13/pwa-update-v3-r8.js').toString(),ctx);await ctx.MarcPwaUpdate.start();const settle=()=>new Promise(r=>setTimeout(r,100));await settle();assert.equal(registrations,1);assert.equal(activated,0);const tick=intervals.find(x=>x[1]===2000)[0];ctx.busy=false;inputs.email.value='draft';tick();await settle();assert.equal(activated,0);inputs.email.value='';ctx.syncing7=true;tick();await settle();assert.equal(activated,0);ctx.syncing7=false;dialog=true;tick();await settle();assert.equal(activated,0);dialog=false;tick();await settle();assert.equal(activated,1);console.log('OK actualizaciones diferidas por captura, formulario, sincronización o diálogo');
reg.active=r9;reg.waiting=null;sw.controller=r9;dialog=true;handlers.controllerchange();await settle();assert.equal(reloads,0);dialog=false;tick();await settle();assert.equal(reloads,1);assert.equal(saved.get('marc-pwa-release:/Controloperativo/'),'9');manifest=8;handlers.online();await settle();assert.equal(registrations,1);console.log('OK recarga segura y rechazo de manifiesto anterior');
console.log('TODAS LAS PRUEBAS SIMULADAS CORRECTAS');
