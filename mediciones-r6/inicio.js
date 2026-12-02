'use strict';
if(unifiedR6){document.documentElement.classList.add('unified-r6','r6-single-scroll');window.MARC_R6_DIRTY=()=>!!dirty||!!loading||!!R5.hasPending?.()||!!goalEdit||!!R4.hasPending?.()||!!R6.isWorking?.()||!!R5.isWorking?.()||goalSending54;const main=document.querySelector('main');let pending=false;const measure=()=>{if(pending)return;pending=true;requestAnimationFrame(()=>{pending=false;try{const height=Math.ceil(main.getBoundingClientRect().top+window.scrollY+Math.max(main.getBoundingClientRect().height,main.scrollHeight));parent.MarcR6?.resize?.(window,height)}catch{}})};new ResizeObserver(measure).observe(main);new MutationObserver(measure).observe(main,{childList:true,subtree:true,attributes:true,characterData:true});document.addEventListener('toggle',measure,true);window.addEventListener('load',measure);window.addEventListener('resize',measure);document.fonts?.ready.then(measure);measure();}
(async()=>{try{if(window.parent===window||!parent.MarcR6)throw Error('Abre esta sección desde MARC principal.');const desired=new URLSearchParams(location.search).get('page');page=Object.hasOwn(names,desired)?desired:'control';if(page==='admin')adminTab='r6';await read();}catch(e){note(e.message||String(e),true);if(unifiedR6)try{parent.MarcR6?.childError?.(window,e.message)}catch{};}})();

// V5.4: refresh the canonical read after revision changes, without replacing local forms.
if(unifiedR6){
 let checkingGoals54=false,lastInteraction54=0,lastCheck54=0,lastCompactRead33=0;
 for(const ev of ['pointerdown','keydown','input','change'])document.addEventListener(ev,()=>lastInteraction54=Date.now(),true);
 const eligible54=()=>!!data&&navigator.onLine&&!document.hidden&&!loading&&!dirty&&!goalEdit&&!R4.hasPending?.()&&!R5.hasPending?.()&&!R5.isWorking?.()&&Date.now()-lastInteraction54>=2500&&!document.activeElement?.matches('input,textarea,select,[contenteditable=true]')&&['control','objetivos','comparativas','contribucion','jefatura','remuneraciones'].includes(page)&&parent.MarcR6?.canAutoRefresh?.(window);
 async function refreshGoals54(force=false){
  if(checkingGoals54||!eligible54()||!force&&Date.now()-lastCheck54<10000)return;
  checkingGoals54=true;lastCheck54=Date.now();try{const q=await rpc('goal_sync',{p_publish:false});if(!q||!eligible54())return;
   if(q.revision===goalsSeen53){if((coordEntry34||compactEntry33&&role()==='supervisor')&&Date.now()-lastCompactRead33>=30000){lastCompactRead33=Date.now();const w=M.monday(today());ranges(w,M.day(w,6));await read();return;}if(goalsAck54!==q.revision)await acknowledgeGoals54(q.revision);return}
   if(compactEntry33||coordEntry34){lastCompactRead33=Date.now();const w=M.monday(today());ranges(w,M.day(w,6));}const recalc=page==='remuneraciones'&&R5.prepareGoalRefresh?.();R4.refreshBatch?.();await read();if(recalc&&page==='remuneraciones')await R5.finishGoalRefresh?.(recalc);note('Metas consultadas desde V5 · revisión '+(goalsSeen53??'sin verificar')+'.');if(goalReceiptError54)note('Metas consultadas; recepción pendiente: '+goalReceiptError54,true);
  }catch(e){note('No se pudo actualizar metas V5: '+e.message,true);try{parent.MarcR6?.childNotice?.(window,'No se pudo actualizar metas V5: '+e.message,true)}catch{}}finally{checkingGoals54=false}
 }
 setInterval(()=>void refreshGoals54(),15000);window.addEventListener('online',()=>void refreshGoals54(true));document.addEventListener('visibilitychange',()=>{if(!document.hidden)void refreshGoals54(true)});window.addEventListener('focus',()=>void refreshGoals54(true));
}
