'use strict';
if(unifiedR6){document.documentElement.classList.add('unified-r6','r6-single-scroll');window.MARC_R6_DIRTY=()=>!!dirty||!!loading||!!R5.hasPending?.()||!!goalEdit||!!R4.hasPending?.();const main=document.querySelector('main');let pending=false;const measure=()=>{if(pending)return;pending=true;requestAnimationFrame(()=>{pending=false;try{const height=Math.ceil(main.getBoundingClientRect().top+window.scrollY+Math.max(main.getBoundingClientRect().height,main.scrollHeight));parent.MarcR6?.resize?.(window,height)}catch{}})};new ResizeObserver(measure).observe(main);new MutationObserver(measure).observe(main,{childList:true,subtree:true,attributes:true,characterData:true});document.addEventListener('toggle',measure,true);window.addEventListener('load',measure);window.addEventListener('resize',measure);document.fonts?.ready.then(measure);measure();}
(async()=>{try{if(window.parent===window||!parent.MarcR6)throw Error('Abre esta sección desde MARC principal.');const desired=new URLSearchParams(location.search).get('page');page=Object.hasOwn(names,desired)?desired:'control';if(page==='admin')adminTab='r6';await read();}catch(e){note(e.message||String(e),true);if(unifiedR6)try{parent.MarcR6?.childError?.(window,e.message)}catch{};}})();

// Refresh only read-oriented views. Avoid replacing forms, drafts or manual simulations.
if(unifiedR6){
 let checkingGoals53=false,lastInteraction53=0;
 for(const ev of ['pointerdown','keydown','input','change'])document.addEventListener(ev,()=>lastInteraction53=Date.now(),true);
 async function refreshGoals53(){
  if(checkingGoals53||!data||isAdmin()||!navigator.onLine||document.hidden||loading||dirty||goalEdit||R4.hasPending?.()||R5.hasPending?.()||Date.now()-lastInteraction53<2500||document.activeElement?.matches('input,textarea,select,[contenteditable=true]'))return;
  if(!['control','objetivos','comparativas','contribucion','jefatura'].includes(page))return;
  if(!parent.MarcR6?.canAutoRefresh?.(window))return;
  checkingGoals53=true;try{const q=await rpc('goal_sync',{p_publish:false});if(!q||q.revision===goalsSeen53)return;if(loading||dirty||goalEdit||R4.hasPending?.()||R5.hasPending?.()||Date.now()-lastInteraction53<2500||!parent.MarcR6?.canAutoRefresh?.(window)||!['control','objetivos','comparativas','contribucion','jefatura'].includes(page))return;R4.refreshBatch?.();await read();note('Objetivos actualizados desde Administración.');}catch(e){console.warn('Sincronización de objetivos pendiente:',e.message)}finally{checkingGoals53=false;}
 }
 setInterval(()=>void refreshGoals53(),20000);window.addEventListener('online',()=>void refreshGoals53());document.addEventListener('visibilitychange',()=>{if(!document.hidden)void refreshGoals53()});window.addEventListener('focus',()=>void refreshGoals53());
}
