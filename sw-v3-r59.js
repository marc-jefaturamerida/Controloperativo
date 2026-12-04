/* MARC: paquete local verificado, navegación fijada a la versión activa. */
'use strict';
const RELEASE=59, BRIDGE=false;
const ROOT=new URL(self.registration.scope), PREFIX='co-pwa-'+ROOT.pathname+'-', CACHE=PREFIX+'v3-r'+RELEASE+'-verified';
const SNAP=new URL('pwa/v3-r'+RELEASE+'/',ROOT), INDEX=new URL('index.html',SNAP).href;
const SDK='https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.49.4/dist/umd/supabase.js';
const FILES={
 "avisos-150.js": "3043ae2218ef1632e491866449b19d5a2fa3a79b366f567a20bc27caa1cc7290",
 "comisiones-r23.js": "def9a789676a38c9f78aa18139c2d7df908f87b2b9639b5968fe97cdba8afa50",
 "contribucion-v3.js": "47484b22eab961dd3540a6895846b52eff8aa9deae187ac335bb804ec8e950f5",
 "coord-motor35.js": "ed58c1013f2bae5667eaf6ea33b834c4a540a0b5cfe10d24933ae46f05ecfcfd",
 "eliminacion-2113.js": "51493d45a4d1cbcb713b83fce2e39330a9b9c92341e77b5037a498b0e4e12a76",
 "enlaces-216.js": "51fb2bf6fa8aa32043cd10c0dc64e5108fc26e3bcd06450d959393004dacaad1",
 "expediente-r56.js": "23c54154471f19b67857c4921ef88d5822168909d2c5cf740c8667fa006ad367",
 "icon-192.png": "6a5f5b055c3cebb4094460f7d8df3cb880447bfdcee2696749f8166aa24772f4",
 "icon-512.png": "b3813368f70e865b6e9bc3b845954fce142627826579793f4ecdbd1896ba8b9e",
 "incidencias-2120.js": "5fbc75b2baae3ce4cb1473167d551d696e2e43fad4a037191d5aa975f05e57c8",
 "index.html": "9ef75c41d21088c2bd7b9a99ca3131980b720fd7a1953883fe2c145e900d7ce6",
 "integracion-r6.js": "30fd11eb0582b6197bef6b343bbce60834cb8944d191af482bc6c3f42f95a202",
 "jefatura-21.js": "5372c0dfdf71d8ff82fc3ff338bbc8aef95ce03905f78aad635b07bb2e5d6591",
 "logo-marc.png": "e46a2282eb530686423ac6db194ac22bd43d9a37478f5ab2b7d04b5cf5bab9f7",
 "manifest.webmanifest": "987238e9c728612297742ac31cce4505745ffac15c840bb7673e3591eb8caab9",
 "manuales-r13.js": "46e38929b0d63a0436996e10a6cecbb4426c336530fe926b666de0e1c109e14a",
 "periodos-v41.js": "3f002a89f3e6737703a022d30aa925b3e6076e0d8802e6afbe1a456f1e6328c5",
 "physical-local-140.js": "64f34fbd1599bcc1f011d68694a97756cb59269d6fa51e55e0c233c80a1b2034",
 "push-140.js": "9e0e34c9e6accc09544e7be55c6716e32b95bed8ad764c2828369b8ca90ec439",
 "pwa-update-v3-r8.js": "fd74b10812363f84e444ce37529a336f4e54fd0e66b82baaed835cd453321c22",
 "record-import-20.js": "62c1aade32309dcdc7f87fa2210ca75d35f27aeb54a0943a9109629e48386a70",
 "record-import-ui-20.js": "15ef07948e7d9ceb3ae1773f1b4f120503e04fc29cc099f442d62af1f13899fb",
 "reporte-coord35.js": "c66e684c5e9e7bf64d9e6aee5a133bcac79e131695c503f2b70939ef7550ca40",
 "reporte-hoy-217.js": "ebd76d62eae574d39a5782c86e04815842888a632498320db4597d10417aa47a",
 "seguimiento-v6.js": "ee86b4944aaff08623222e60957671065acf10188cd01b544f76b295a3311add",
 "stock-import-130.js": "17a313e7e3c5230ffa958fa61ba4d315df0c37e7624d24471aa87bca314931cb",
 "stock-import-ui-130.js": "603b3935985c9da36354b3ffcc8f27d2deb14f625b6363fc96e5ba060dd1fd46",
 "talleres-140.js": "e565faf81584f28a0838007c23844b61c672af5978a45bf0796f82aeb44cccc2",
 "validaciones-r14.js": "aa050813e1290d1ce19b1d509c3fb4b80b000fe1a39cf3b3be03bfc5868ec12c"
};
const assets=new Map(Object.entries(FILES).map(([name,digest])=>[new URL(name,SNAP).href,digest]));
const paths=new Set(Object.keys(FILES).map(name=>new URL(name,ROOT).pathname));
const clientVersions=new Map();
const unavailable=()=>new Response('MARC: archivos de esta versión no disponibles. Conéctate y vuelve a abrir la aplicación.',{status:503,headers:{'Content-Type':'text/plain; charset=utf-8','Cache-Control':'no-store'}});
function shellPath(u){return u.origin===ROOT.origin&&(u.pathname===ROOT.pathname||u.pathname===new URL('index.html',ROOT).pathname);}
async function download(url,digest){
 const ac=new AbortController(), timer=setTimeout(()=>ac.abort(),20000);
 try{const r=await fetch(url,{cache:'no-store',credentials:url===SDK?'omit':'same-origin',mode:url===SDK?'cors':'same-origin',signal:ac.signal});
 if(!r.ok||r.redirected||r.type==='opaque')throw Error('No se pudo preparar '+url);
 const bytes=await r.clone().arrayBuffer();if(!bytes.byteLength)throw Error('Archivo vacío '+url);
 if(digest){const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),b=>b.toString(16).padStart(2,'0')).join('');if(hash!==digest)throw Error('Integridad incorrecta '+url);}
 else if(!/javascript|ecmascript/i.test(r.headers.get('content-type')||''))throw Error('SDK no válido');
 return r;}finally{clearTimeout(timer);}
}
self.addEventListener('install',e=>e.waitUntil((async()=>{
 // Descargar y verificar todo antes de publicar ningún archivo en la caché de la versión.
 const files=await Promise.all([...assets,[SDK,null]].map(async([url,digest])=>[url,await download(url,digest)]));
 const c=await caches.open(CACHE);for(const [url,response] of files)await c.put(url,response);
 // Puente para V3-r7: cambia el controlador sin recargar páginas antiguas ni borrar sus archivos.
 if(BRIDGE&&self.registration.active&&new URL(self.registration.active.scriptURL).pathname===new URL('sw.js',ROOT).pathname)await self.skipWaiting();
})()));
function appWindow(u){return shellPath(u)||(u.origin===ROOT.origin&&u.pathname===new URL('acceso-r59.html',ROOT).pathname);}
async function windows(){return (await self.clients.matchAll({type:'window',includeUncontrolled:true})).filter(c=>appWindow(new URL(c.url)));}
async function prune(){
 const list=await windows();if(list.some(c=>clientVersions.get(c.id)!==RELEASE))return;
 for(const key of await caches.keys()){
  if(!key.startsWith(PREFIX)||key===CACHE)continue;
  const suffix=key.slice(PREFIX.length), m=/^v3-r(\d+)(?:-verified)?$/.exec(suffix);
  if(m&&Number(m[1])<RELEASE-1)await caches.delete(key);
 }
}
self.addEventListener('activate',e=>e.waitUntil((async()=>{await self.clients.claim();for(const c of await windows())c.postMessage({type:'MARC_REPORT_RELEASE'});await prune();})()));
self.addEventListener('message',e=>{
 const data=e.data||{};
 if(data.type==='MARC_RELEASE'){e.ports[0]?.postMessage({release:RELEASE});return;}
 if(data.type==='MARC_ACTIVATE'&&data.release===RELEASE){e.waitUntil(self.skipWaiting());return;}
 if(data.type==='MARC_CLIENT_RELEASE'&&e.source?.id&&appWindow(new URL(e.source.url))){clientVersions.set(e.source.id,data.release);e.waitUntil(prune());}
});
async function verified(c,url){const hit=await c.match(url);if(hit)return hit;try{const response=await download(url,assets.get(url));await c.put(url,response.clone());return response;}catch{return unavailable();}}
async function navigation(){const c=await caches.open(CACHE);const saved=await c.match(INDEX);if(saved){const hits=await Promise.all([...assets.keys(),SDK].map(url=>c.match(url)));if(hits.every(Boolean))return saved;}
 // Si el navegador eliminó parte de la caché, reparar solo desde el snapshot inmutable.
 const results=await Promise.all([...assets.keys(),SDK].map(url=>verified(c,url)));return results.every(r=>r.ok)?await c.match(INDEX)||unavailable():unavailable();}
async function staticFile(req,u,clientId){
 const c=await caches.open(CACHE);
 if(assets.has(u.href)||u.href===SDK)return verified(c,u.href);
 // Las ventanas antiguas pueden seguir trabajando. Nunca sustituir sus JS versionados por los nuevos.
 const keys=(await caches.keys()).filter(k=>k.startsWith(PREFIX)&&k!==CACHE&&/^v3-r\d+(?:-verified)?$/.test(k.slice(PREFIX.length)));
 if(clientVersions.get(clientId)!==RELEASE||u.search){for(const key of keys){const old=await caches.open(key), hit=await old.match(req);if(hit)return hit;}}
 if(!paths.has(u.pathname)||(u.search&&u.search!=='?v=3-r'+RELEASE))return unavailable();
 // Recursos raíz utilizados por el manifest o código existente.
 const alias=new URL(u.pathname.slice(ROOT.pathname.length),SNAP);
 return verified(c,alias.href);
}
self.addEventListener('fetch',e=>{const req=e.request;if(req.method!=='GET')return;const u=new URL(req.url);if(req.mode==='navigate'&&shellPath(u)){e.respondWith(navigation());return;}if(u.href===SDK||(u.origin===ROOT.origin&&(paths.has(u.pathname)||/^pwa\/v3-r\d+\/[^/]+$/.test(u.pathname.slice(ROOT.pathname.length))&&u.pathname.startsWith(ROOT.pathname))))e.respondWith(staticFile(req,u,e.clientId));});

// Web Push: nunca usa datos de usuario ni respuestas de evaluación en la pantalla de bloqueo.
self.addEventListener('push',e=>e.waitUntil((async()=>{
 const c=await caches.open('marc-push-consent-'+ROOT.pathname);
 if(!await c.match(new URL('__marc_push_consent__',ROOT).href))return;
 let data;try{data=e.data?.json();}catch{return;}
 if(!data||typeof data.title!=='string'||typeof data.body!=='string'||typeof data.id!=='string')return;
 await self.registration.showNotification(data.title.slice(0,120),{body:data.body.slice(0,300),icon:new URL('icon-192.png',ROOT).href,tag:'marc-push-'+data.id.slice(0,80),data:{url:ROOT.href}});
})()));
self.addEventListener('notificationclick',e=>{e.notification.close();e.waitUntil((async()=>{const list=await self.clients.matchAll({type:'window',includeUncontrolled:true});const client=list.find(c=>{const u=new URL(c.url);return shellPath(u);});if(client){await client.focus();return;}await self.clients.openWindow(ROOT.href);})());});
