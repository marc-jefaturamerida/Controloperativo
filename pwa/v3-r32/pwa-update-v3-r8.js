/* MARC: actualización de la aplicación, no de los datos operativos. */
(() => {
 'use strict';
 const page = Number(document.querySelector('meta[name="marc-release"]')?.content);
 const root = new URL('./', location.href), key = 'marc-pwa-release:'+root.pathname;
 const nativeFetch = window.fetch.bind(window);
 let writes=0, lastAction=0, reg, checking=false, lastCheck=0, running=false, reloading=false, controllerRelease=0, readyShown=false, legacySeen=false, manual53=false;const watched=new WeakSet();
 const readHigh=()=>{try{return Number(localStorage.getItem(key))||0;}catch{return 0;}};
 const storeHigh=n=>{try{localStorage.setItem(key,String(Math.max(n,readHigh())));}catch{}};
 // Supabase usa fetch; las mutaciones y RPC no deben interrumpirse por una recarga.
 window.fetch=function(input,init){const method=String(init?.method||input?.method||'GET').toUpperCase();if(['GET','HEAD','OPTIONS'].includes(method))return nativeFetch(input,init);writes++;try{return nativeFetch(input,init).finally(()=>{writes--;lastAction=Date.now();});}catch(e){writes--;throw e;}};
 for(const event of ['pointerdown','keydown','input','change','submit'])document.addEventListener(event,()=>{lastAction=Date.now();},true);
 function label(text){try{pwaLabel8(text);}catch{}}
 function safe(manual=false){try{
  if(window.MarcR6?.isEditing?.())return false;
  if(document.readyState!=='complete'||document.hidden||!navigator.onLine||writes||(!manual&&Date.now()-lastAction<2500))return false;
  if(busy||authBusy||pwaAuthChecks8||syncing7||offline7||checkingEpoch126||adminPending144||liveLoads6||liveRunning6||supervisorReportsLoading213||marcasEnCurso.size||draft||liveDirty6.size)return false;
  if(!$('opDialog').hidden||document.querySelector('dialog[open]')||window.MarcTaller140?.hasAttempt())return false;
  if(document.activeElement?.matches('input,textarea,select,[contenteditable=true],iframe'))return false;
  if(!profile){if($('email')?.value||$('password')?.value)return false;}
  // Módulos con editores o estado local fuera de los diálogos: esperar a salir.
  if(profile&&(['talleres140','calc'].includes(active)||(active==='manage'&&adminSection144&&!(manual&&adminSection144==='config'))))return false;
  return true;
 }catch{return false;}}
 function ask(worker){return new Promise(resolve=>{if(!worker){resolve(0);return;}const ch=new MessageChannel();const finish=n=>{clearTimeout(t);ch.port1.close();resolve(n);};const t=setTimeout(()=>finish(0),2000);ch.port1.onmessage=e=>finish(Number(e.data?.release)||0);try{worker.postMessage({type:'MARC_RELEASE'},[ch.port2]);}catch{finish(0);}});}
 function report(){navigator.serviceWorker.controller?.postMessage({type:'MARC_CLIENT_RELEASE',release:page});}
 function toast(){label('Aplicación actualizada · '+(page===31?'V5.3':page===30?'V5.2':page===29?'V5.1':page===28?'V5':page===22?'V4.2':page===21?'V4.1':'V3-r'+page));setTimeout(()=>{if(controllerRelease===page&&!reg?.waiting)label('');},6500);}
 async function status(){const worker=navigator.serviceWorker.controller;const n=await ask(worker);if(worker!==navigator.serviceWorker.controller)return;if(worker&&!n&&new URL(worker.scriptURL).pathname.endsWith('/sw.js'))legacySeen=true;const priorHigh=readHigh(), priorController=controllerRelease;controllerRelease=n;if(n){storeHigh(n);report();}if(n===page){try{pwaReady8=true;}catch{}if(!readyShown){readyShown=true;let updated=false;try{updated=sessionStorage.getItem(key+':notice')!==String(page)&&sessionStorage.getItem(key+':notice')!==null;sessionStorage.setItem(key+':notice',String(page));}catch{}if(updated||legacySeen||(priorHigh>0&&priorHigh<page)||(priorController>0&&priorController<page))toast();else label('');}}else if(n>page)label('Actualización lista · se aplicará al terminar');}
 async function tick(){if(running||reloading||manual53)return;running=true;try{
  const controller=navigator.serviceWorker.controller;
  if(controllerRelease>page&&safe()){
   // Persistir contexto offline previamente validado; nunca limpiar IndexedDB.
   await saveChain8.catch(()=>{});if(!safe()||controller!==navigator.serviceWorker.controller)return;
   reloading=true;try{sessionStorage.setItem(key+':notice',String(page));}catch{}location.reload();return;
  }
  const waiting=reg?.waiting;if(waiting&&safe()){const n=await ask(waiting);if(n>=page&&n>=readHigh()&&waiting===reg?.waiting&&safe())waiting.postMessage({type:'MARC_ACTIVATE',release:n});}
 }finally{running=false;}}
 function watch(r){reg=r;if(!r)return;if(watched.has(r)){void tick();return;}watched.add(r);r.addEventListener('updatefound',()=>{const w=r.installing;w?.addEventListener('statechange',()=>{if(w.state==='installed')void tick();if(w.state==='redundant'&&!navigator.serviceWorker.controller)label('PWA no preparada · reintento automático');});});void tick();}
 async function check(force=false){if(manual53||checking||!navigator.onLine||(!force&&Date.now()-lastCheck<300000))return;checking=true;lastCheck=Date.now();try{
  const ac=new AbortController(), timer=setTimeout(()=>ac.abort(),10000);let res;try{res=await nativeFetch(new URL('pwa-release.json',root),{cache:'no-store',signal:ac.signal,credentials:'same-origin'});}finally{clearTimeout(timer);}
  if(!res.ok)throw Error('release');const manifest=await res.json(), n=manifest.sequence;
  if(!Number.isSafeInteger(n)||n<page||n<readHigh()||manifest.worker!==`sw-v3-r${n}.js`||!(manifest.version===`V3-r${n}`||/^V\d+(?:\.\d+)*(?:-RC\d+)?$/.test(manifest.version||'')))return;
  const url=new URL(manifest.worker,root).href;
  if(!reg||![reg.active,reg.waiting,reg.installing].some(w=>w?.scriptURL===url))watch(await navigator.serviceWorker.register(url,{scope:root.href,updateViaCache:'none'}));
  await status();void tick();
 }catch{if(!navigator.serviceWorker.controller)label('PWA no preparada · reintento automático');}finally{checking=false;}}
 async function start(){if(!('serviceWorker' in navigator)){label('Navegador sin PWA');return;}
  navigator.serviceWorker.addEventListener('controllerchange',()=>{void status().then(tick);});
  navigator.serviceWorker.addEventListener('message',e=>{if(e.data?.type==='MARC_REPORT_RELEASE'){report();void status();}});
  try{watch(await navigator.serviceWorker.getRegistration(root.href));await status();}catch{}
  if(!controllerRelease)label('Preparando apertura offline…');
  void check(true);setInterval(()=>{void check();},300000);setInterval(()=>{void tick();},2000);
  window.addEventListener('online',()=>{void check(true);void status().then(tick);});
  window.addEventListener('focus',()=>{void check(true);void status().then(tick);});
  window.addEventListener('pageshow',()=>{void check(true);void status().then(tick);});
  document.addEventListener('visibilitychange',()=>{if(!document.hidden){void check(true);void status().then(tick);}});
 }
 async function refreshNow(onStatus=()=>{}){
  if(manual53||reloading)throw Error('Hay una actualización en curso. Inténtalo de nuevo.');
  if(checking||running)throw Error('Se está verificando la versión. Vuelve a pulsar Actualizar aplicación cuando termine.');
  if(!('serviceWorker' in navigator)||!safe(true))throw Error('Conéctate, termina las operaciones o ediciones pendientes y vuelve a intentar.');
  manual53=true;const owner=profile;const assertSafe=()=>{if(profile!==owner||!safe(true))throw Error('La pantalla o sesión cambió; no se recargó la aplicación.');};
  const sleep=ms=>new Promise(r=>setTimeout(r,ms));
  try{
   onStatus('Buscando versión publicada…');const ac=new AbortController(), timer=setTimeout(()=>ac.abort(),12000);let response;try{response=await nativeFetch(new URL('pwa-release.json',root),{cache:'no-store',signal:ac.signal,credentials:'same-origin'});}finally{clearTimeout(timer);}if(!response.ok)throw Error('No se pudo consultar la versión publicada.');const m=await response.json(),n=m.sequence;
   if(!Number.isSafeInteger(n)||n<page||n<readHigh()||m.worker!==`sw-v3-r${n}.js`||!(m.version===`V3-r${n}`||/^V\d+(?:\.\d+)*(?:-RC\d+)?$/.test(m.version||'')))throw Error('La publicación todavía no es válida o está incompleta.');
   assertSafe();const target=new URL(m.worker,root).href;reg=await navigator.serviceWorker.register(target,{scope:root.href,updateViaCache:'none'});watch(reg);onStatus('Preparando archivos verificados…');
   const deadline=Date.now()+60000;let worker;
   while(Date.now()<deadline){assertSafe();const w=reg.waiting;if(w?.scriptURL===target&&await ask(w)===n)w.postMessage({type:'MARC_ACTIVATE',release:n});const c=navigator.serviceWorker.controller;if(c?.scriptURL===target&&await ask(c)===n){worker=c;break;}await sleep(600);}
   if(!worker)throw Error('La nueva versión no pudo activarse. Conservamos la aplicación actual.');assertSafe();onStatus('Renovando caché de MARC; tus capturas se conservan…');
   const result=await new Promise((resolve,reject)=>{const ch=new MessageChannel(),t=setTimeout(()=>{ch.port1.close();reject(Error('No se confirmó la renovación de caché.'));},65000);ch.port1.onmessage=e=>{clearTimeout(t);ch.port1.close();resolve(e.data);};try{worker.postMessage({type:'MARC_REPAIR_CACHE',release:n},[ch.port2]);}catch(e){clearTimeout(t);ch.port1.close();reject(e);}});
   if(!result?.ok||result.release!==n)throw Error(result?.message||'La caché no se renovó.');await saveChain8.catch(()=>{});assertSafe();if(worker!==navigator.serviceWorker.controller)throw Error('Cambió la versión durante la actualización.');storeHigh(n);reloading=true;onStatus('Archivos verificados. Recargando…');location.reload();
  }finally{manual53=false;}
 }
 window.MarcPwaUpdate=Object.freeze({start,refreshNow});
})();
