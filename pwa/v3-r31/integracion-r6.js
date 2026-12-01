/* MARC R6: integrated presentation; RC1 database gates remain unchanged. */
'use strict';
window.MarcR6=(()=>{
 const map={home:'control',goals:'objetivos',jefatura21:'jefatura',calc:'remuneraciones',manage:'admin'};
 const labels={home:'Control',goals:'Objetivos',jefatura21:'Jefatura',calc:'Calculadoras',manage:'Administración'};
 const legacyLabels={home:'Registros y captura',goals:'Objetivos anteriores',jefatura21:'Jefatura anterior',calc:'Calculadoras anteriores',manage:'Gestión operativa'};
 const allow=new Set(['marc_med_r6_read','marc_med_r6_legacy_goals','marc_med_r6_goal_sync','marc_med_r6_goal','marc_med_r6_resolve','marc_med_r6_scheme','marc_med_r6_r4','marc_med_r6_r5','marc_r6_control','marc_jefatura_registros_21']);
 let panel=null,frame=null,view=null,serial=0,owner=null,shown=false,mode='legacy',ready=false,dest=null,timeout=null;
 const online=()=>!!profile&&!!currentSession&&!offline7&&navigator.onLine;
 const make=(tag,text)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;return n};
 const adminKey='medicionesV5';
 const valid=()=>online()&&owner===profile&&active===view&&panel?.isConnected&&(view!=='manage'||(adminSection144===adminKey&&!dest?.hidden));
 const trusted=source=>valid()&&!!frame&&source===frame.contentWindow;
 const legacy=()=>{dest?.classList.remove('marc-r6-suppressed');document.getElementById('home')?.classList.remove('marc-v51-current-goals');};
 function disposeFrame(){clearTimeout(timeout);timeout=null;frame?.remove();frame=null;ready=false;legacy()}
 function reset(){serial++;disposeFrame();panel?.remove();panel=null;view=owner=dest=null;shown=false;mode='legacy'}
 async function rpc(source,name,args){
  if(!trusted(source)||!allow.has(name)||name==='marc_jefatura_registros_21'&&profile.rol!=='administrador')return {error:{message:'Acceso R6 no autorizado o sesión finalizada'}};
  const token=serial,person=owner;try{const result=await db.rpc(name,args);if(token!==serial||person!==profile||!trusted(source))return {error:{message:'La sesión o pantalla cambió'}};return result}catch(e){return {error:{message:e.message||String(e)}}}
 }
 function sync(){if(!panel)return;const sw=panel.querySelector('[data-r6-switch]');if(sw)sw.textContent=shown?legacyLabels[view]:labels[view]+' · V5.3';panel.querySelector('[data-r6-state]').textContent=mode==='parallel'?'Motor configurable · Consulta en paralelo':'Vista administrativa · Motor anterior activo';sw?.setAttribute('aria-pressed',String(!shown));if(shown&&ready&&view!=='home'&&view!=='manage')dest?.classList.add('marc-r6-suppressed');else {legacy();if(shown&&ready&&view==='home')dest?.classList.add('marc-v51-current-goals')}}
 function note(t){if(panel)panel.querySelector('[data-r6-message]').textContent=t}
 function launch(){if(!valid())return;disposeFrame();shown=true;frame=make('iframe');frame.title='MARC · '+labels[view];frame.referrerPolicy='no-referrer';frame.className='marc-r6-frame';frame.setAttribute('scrolling','no');frame.src=new URL('mediciones-r6/index.html?layout=unified&rev=31&page='+encodeURIComponent(map[view]),location.href).href;panel.append(frame);note('Consultando el motor configurable…');sync();timeout=setTimeout(()=>{if(!ready&&valid()){note('No se pudo cargar R6. Puedes continuar con el motor anterior o reintentar.');legacy()}},25000)}
 function canLeave(){try{if(frame?.contentWindow?.MARC_R6_DIRTY?.())return confirm('Hay cambios sin guardar en R6. ¿Salir de esta vista?')}catch{}return true}
 function toggle(){if(!valid()||!canLeave())return;if(shown){shown=false;disposeFrame();note('Motor anterior disponible. Los datos de R6 se conservan.');sync();dest?.scrollIntoView({block:'start'});}else launch()}
 function childReady(source){if(!trusted(source))return;ready=true;clearTimeout(timeout);note('');sync()}
 function childError(source,message){if(!trusted(source))return;ready=false;legacy();note('R6: '+String(message||'No se pudo consultar.'));}
 function canAutoRefresh(source){return trusted(source)&&!document.hidden&&!busy&&!syncing7&&!liveLoads6&&!liveRunning6&&$('opDialog').hidden&&!document.querySelector('dialog[open]')&&!draft&&!liveDirty6.has(active);}
 function resize(source,height){if(trusted(source)&&Number.isFinite(height)&&height>=0){const next=Math.max(280,Math.ceil(height)+12)+'px';if(frame.style.height!==next)frame.style.height=next;}}
 async function mount(id){
  if(!map[id]||!online()||id==='manage'&&(profile.rol!=='administrador'||adminSection144!==adminKey)){reset();return}
  if(view===id&&owner===profile&&panel?.isConnected)return;
  reset();view=id;owner=profile;const t=serial;
  try{const result=await db.rpc('marc_r6_control',{p_action:'status',p_payload:{}});if(t!==serial||!online()||owner!==profile||active!==id||id==='manage'&&adminSection144!==adminKey)return;if(result.error)return;const s=result.data;if(s?.mode!=='parallel'&&profile.rol!=='administrador')return;
   mode=s.mode;dest=document.getElementById(id==='manage'?'adminPanel144_'+adminKey:id);if(!dest||dest.hidden&&id==='manage')return;panel=make('section');panel.className='marc-r6-panel';panel.dataset.marcR6='1';panel.dataset.r6View=id;
   const head=make('div');head.className='marc-r6-heading';const block=make('div');const crumb=make('div','CONTROL OPERATIVO / '+labels[id].toUpperCase());crumb.className='marc-r6-kicker';const title=make('h1',labels[id]);const state=make('p');state.dataset.r6State='';block.append(crumb,title,state);
   const b=make('button',legacyLabels[id]);b.type='button';b.className='btn';b.dataset.r6Switch='';b.onclick=toggle;const buttons=make('div');buttons.className='marc-r6-actions';if(id!=='manage')buttons.append(b);
   if(id==='home'){const records=make('button','Ir a registros');records.type='button';records.className='btn primary';records.onclick=()=>dest?.scrollIntoView({block:'start'});buttons.append(records)}
   head.append(block,buttons);if(id==='manage')head.classList.add('marc-v5-admin-head');const status=make('p');status.className='marc-r6-message';status.dataset.r6Message='';status.setAttribute('role','status');panel.append(head,status);if(id==='manage')dest.append(panel);else dest.before(panel);launch();
  }catch(e){console.warn('R6 no disponible; continúa motor anterior',e.message);reset()}
 }
 async function changed(){const token=serial;if(!valid())return;try{const r=await db.rpc('marc_r6_control',{p_action:'status',p_payload:{}});if(token!==serial||!valid())return;if(r.error)throw Error(r.error.message);mode=r.data.mode;if(mode!=='parallel'&&profile.rol!=='administrador'){reset();return}sync()}catch(e){legacy();note('No se pudo verificar el estado de R6; el motor anterior permanece disponible.')}}
 window.addEventListener('offline',reset);
 return {mount,reset,rpc,changed,childReady,childError,resize,canLeave,canAutoRefresh,isEditing:()=>{try{return !!frame?.contentWindow?.MARC_R6_DIRTY?.()}catch{return false}}};
})();

window.MarcR6Nav={organize(nav){const order=[['Análisis',['home','goals','jefatura21','calc']],['Operación',['incidents','stock','reportToday217','sync111','reports213']],['Gestión',['talleres140','manage']]];const buttons=Array.from(nav.querySelectorAll(':scope > button'));for(const [name,ids] of order){const group=ids.map(id=>buttons.find(b=>b.dataset.page943===id||b.id===id)).filter(Boolean);if(!group.length)continue;const label=document.createElement('div');label.className='marc-r6-navlabel';label.textContent=name;label.setAttribute('aria-hidden','true');nav.append(label,...group)}}};
