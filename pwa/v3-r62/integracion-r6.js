/* MARC R6: integrated presentation; RC1 database gates remain unchanged. */
'use strict';
window.MarcR6=(()=>{
 const map={home:'control',goals:'objetivos',jefatura21:'jefatura',calc:'remuneraciones',manage:'admin'};
 const labels={home:'Control',goals:'Objetivos',jefatura21:'Jefatura',calc:'Calculadoras',manage:'Administración'};
 const legacyLabels={home:'Registros y captura',goals:'Objetivos anteriores',jefatura21:'Jefatura anterior',calc:'Calculadoras anteriores',manage:'Gestión operativa'};
 const allow=new Set(['marc_obj_rc1','marc_med_r6_read','marc_med_r6_legacy_goals','marc_med_r6_goal_sync','marc_med_r6_goal_receipt','marc_med_r6_goal_status','marc_med_r6_goal','marc_med_r6_resolve','marc_med_r6_scheme','marc_med_r6_r4','marc_med_r6_r5','marc_r6_control','marc_jefatura_registros_21']);
 let compact33=false,coord34=false;let panel=null,frame=null,view=null,serial=0,owner=null,shown=false,mode='unknown',ready=false,dest=null,timeout=null,mounting=false,checking=false,modeOwner=null,lastParentUse=0;
 const online=()=>!!profile&&!!currentSession&&!offline7&&navigator.onLine;
 const make=(tag,text)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;return n};
 const adminKey='medicionesV5';
 const valid=()=>online()&&owner===profile&&active===view&&panel?.isConnected&&(view!=='manage'||(adminSection144===adminKey&&!dest?.hidden));
 const trusted=source=>valid()&&!!frame&&source===frame.contentWindow;
 const legacy=()=>{dest?.classList.remove('marc-r6-suppressed');document.getElementById('home')?.classList.remove('marc-v51-current-goals');};
 function disposeFrame(){clearTimeout(timeout);timeout=null;frame?.remove();frame=null;ready=false;legacy()}
 function reset(){serial++;mounting=false;const warning=document.getElementById('compactWarning33');if(warning)warning.hidden=true;compact33=false;coord34=false;disposeFrame();panel?.remove();panel=null;view=owner=dest=null;shown=false;mode='unknown';if(!online()||modeOwner!==profile){modeOwner=null;const b=document.getElementById('marcMotor54');if(b){b.hidden=true;b.textContent=''}}}
 function badge(value,message=''){const h=document.getElementById('home');if(h)h.dataset.motor33=value;if(coordHome34()&&value!=='parallel')coordCommercial34({message:value==='legacy'?'Motor anterior activo. Consulta Jefatura o activa V5 desde Administración.':'No se pudo verificar el motor comercial.'});if(profile?.rol==='supervisor'&&active==='home'&&compactHome33()){if(value==='legacy')compactLegacyGoal33();else if(value==='unknown')weeklyCompact33(null,'No se pudo verificar el motor de objetivos.');}const b=document.getElementById('marcMotor54');if(!b)return;if(!profile){b.hidden=true;return}b.hidden=false;b.dataset.mode=value;b.textContent=message||(value==='parallel'?'Motor V5 activo':value==='legacy'?'Motor anterior activo':'Motor sin verificar');b.title=value==='parallel'?'Las vistas integradas consultan las metas V5.':value==='legacy'?'Los indicadores operativos consultan las metas anteriores. Administración debe activar V5.':'No se ha confirmado el estado del motor.';}
 function rememberMode(value){modeOwner=profile;badge(value)}
 function integrated(id){return !!map[id]&&!(id==='home'&&profile?.rol==='administrador'&&$('home').classList.contains('coord-records34'))&&(id!=='manage'||profile?.rol==='administrador'&&adminSection144===adminKey)}
 function safeParent(){return online()&&!document.hidden&&!busy&&!syncing7&&!liveLoads6&&!liveRunning6&&$('opDialog').hidden&&!document.querySelector('dialog[open]')&&!draft&&!liveDirty6.has(active)&&!document.activeElement?.matches('input,textarea,select,[contenteditable=true]')&&Date.now()-lastParentUse>1500&&!window.MarcR6?.isEditing?.()}
 function clearOldIndicators(){if(!panel)return;legacy();if(compact33)return;if(shown&&(mode==='parallel'||ready)){if(view==='home')dest?.classList.add('marc-v51-current-goals');else if(view!=='manage')dest?.classList.add('marc-r6-suppressed')}}

 async function rpc(source,name,args){
  if(!trusted(source)||!allow.has(name)||name==='marc_jefatura_registros_21'&&profile.rol!=='administrador')return {error:{message:'Acceso R6 no autorizado o sesión finalizada'}};
  const token=serial,person=owner;try{const result=await db.rpc(name,args);if(token!==serial||person!==profile||!trusted(source))return {error:{message:'La sesión o pantalla cambió'}};return result}catch(e){return {error:{message:e.message||String(e)}}}
 }
 function sync(){if(!panel||compact33)return;const sw=panel.querySelector('[data-r6-switch]');if(sw){sw.hidden=view==='home'&&mode==='parallel';sw.textContent=shown?'Consultar '+legacyLabels[view]+' (referencia)':labels[view]+' · V5.4';sw.setAttribute('aria-pressed',String(!shown))}panel.querySelector('[data-r6-state]').textContent=mode==='parallel'?(shown?'Motor configurable · Consulta en paralelo':'Motor V5 activo · Mostrando referencia anterior'):'Vista administrativa · Motor anterior activo';clearOldIndicators()}
 function note(t){if(panel){const n=panel.querySelector('[data-r6-message]');n.textContent=t;n.classList.remove('error')}}
 function launch(){if(!valid())return;disposeFrame();shown=true;if(compact33&&!coord34)weeklyCompact33();frame=make('iframe');frame.title='MARC · '+labels[view];frame.referrerPolicy='no-referrer';frame.className='marc-r6-frame';frame.setAttribute('scrolling','no');frame.src=new URL('mediciones-r6/index.html?layout=unified&rev=61&page='+encodeURIComponent(map[view])+(coord34?'&coord=1':compact33?'&compact=1':''),location.href).href;panel.append(frame);note('Consultando el motor configurable…');sync();timeout=setTimeout(()=>{if(!ready&&valid()){note('No se pudo cargar R6. Puedes continuar con el motor anterior o reintentar.');if(coord34)coordCommercial34({message:'No se pudo consultar el motor V5. Pulsa Actualizar.'});else if(compact33)weeklyCompact33(null,'No se pudo consultar la meta V5. Abre Objetivos para reintentar.');clearOldIndicators()}},25000)}
 function canLeave(){if(compact33)return true;try{if(frame?.contentWindow?.MARC_R6_DIRTY?.())return confirm('Hay cambios sin guardar en R6. ¿Salir de esta vista?')}catch{}return true}
 function toggle(){if(!valid()||!canLeave())return;if(shown){shown=false;disposeFrame();note('Referencia del motor anterior. No utiliza los objetivos V5.');sync();dest?.scrollIntoView({block:'start'});}else {launch()}}
 function childReady(source){if(!trusted(source))return;ready=true;clearTimeout(timeout);note('');sync();if(view==='jefatura21'&&frame?.contentWindow?.coordAuditPending34){frame.contentWindow.coordAuditPending34=false;setTimeout(()=>{if(trusted(source))frame.contentDocument?.getElementById('coordAudit34')?.scrollIntoView({block:'start'});},200);}}
 function childError(source,message){if(!trusted(source))return;ready=false;if(coord34)coordCommercial34({message:'Consulta V5 no disponible: '+String(message||'error')});else if(compact33)weeklyCompact33(null,'No se pudo consultar la meta V5. Abre Objetivos para reintentar.');clearOldIndicators();childNotice(source,'R6: '+String(message||'No se pudo consultar.')+' · Pulsa Reintentar consulta.',true);}
 function coordDetail(source){if(!trusted(source)||view!=='jefatura21'||profile.rol!=='administrador'||coordDetailTarget34?.owner!==profile)return null;const {metric,branch}=coordDetailTarget34;coordDetailTarget34=null;return {metric,branch};}
 function coordScope(source){return trusted(source)&&coord34&&mode==='parallel'&&coordHome34();}
 function coordResult(source,payload){if(coordScope(source))coordCommercial34(payload);}
 function compactScope(source){return trusted(source)&&compact33?{role:profile.rol,branch:profile.sucursal_id}:null;}
 function compactGoal(source,payload){if(!trusted(source)||!compact33||mode!=='parallel')return;const warn=document.getElementById('compactWarning33');warn.hidden=!payload?.warning;warn.textContent=payload?.warning||'';if(profile.rol==='supervisor')weeklyCompact33(payload?.value||null,payload?.message||'Sin meta semanal disponible. Consulta Objetivos.');}
 function canAutoRefresh(source){return trusted(source)&&safeParent();}
 function childNotice(source,message,error=false){if(!trusted(source))return;if(coord34&&error)coordCommercial34({message:'No se pudo actualizar el motor V5. Pulsa Actualizar.'});else if(compact33&&error)weeklyCompact33(null,'No se pudo actualizar la meta V5. Consulta Objetivos.');note(String(message||''));panel.querySelector('[data-r6-message]')?.classList.toggle('error',!!error)}
 function resize(source,height){if(!compact33&&trusted(source)&&Number.isFinite(height)&&height>=0){const next=Math.max(280,Math.ceil(height)+12)+'px';if(frame.style.height!==next)frame.style.height=next;}}
 async function mount(id,known=null){
  if(!map[id]||!online()||id==='home'&&profile?.rol==='administrador'&&$('home').classList.contains('coord-records34')||id==='manage'&&(profile.rol!=='administrador'||adminSection144!==adminKey)){reset();return}
  const desiredCoord=id==='home'&&coordHome34(),desiredCompact=id==='home'&&(compactHome33()||desiredCoord);if(view===id&&owner===profile&&compact33===desiredCompact&&coord34===desiredCoord&&(panel?.isConnected||mounting))return;
  reset();compact33=desiredCompact;coord34=desiredCoord;view=id;owner=profile;mounting=true;if(compact33&&!coord34){document.getElementById('compactWarning33').hidden=true;weeklyCompact33();}const t=serial;
  try{const result=known?{data:known}:await db.rpc('marc_r6_control',{p_action:'status',p_payload:{}});if(t!==serial||!online()||owner!==profile||active!==id||id==='manage'&&adminSection144!==adminKey)return;if(result.error)throw Error(result.error.message);const s=result.data;if(!['legacy','parallel'].includes(s?.mode))throw Error('Modo inválido');rememberMode(s.mode);mode=s.mode;if(s.mode!=='parallel'&&(profile.rol!=='administrador'||coord34))return;
   dest=document.getElementById(id==='manage'?'adminPanel144_'+adminKey:id);if(!dest||dest.hidden&&id==='manage')return;panel=make('section');panel.className='marc-r6-panel';panel.dataset.marcR6='1';panel.dataset.r6View=id;
   if(compact33){panel.dataset.compact33='1';panel.hidden=true;const status=make('p');status.dataset.r6Message='';panel.append(status);dest.append(panel);launch();return;}
   const head=make('div');head.className='marc-r6-heading';const block=make('div');const crumb=make('div','CONTROL OPERATIVO / '+labels[id].toUpperCase());crumb.className='marc-r6-kicker';const title=make('h1',labels[id]);const state=make('p');state.dataset.r6State='';block.append(crumb,title,state);
   const b=make('button',legacyLabels[id]);b.type='button';b.className='btn';b.dataset.r6Switch='';b.onclick=toggle;const buttons=make('div');buttons.className='marc-r6-actions';if(id!=='manage')buttons.append(b);const retry=make('button','Reintentar consulta');retry.type='button';retry.className='btn';retry.onclick=()=>{if(canLeave()){launch()}};buttons.append(retry);
   if(id==='goals'&&profile.rol!=='administrador'){const analysis=make('button','Análisis de registros');analysis.type='button';analysis.className='btn';analysis.onclick=()=>go('home',true);buttons.append(analysis)}
   if(id==='home'){const records=make('button','Ir a registros');records.type='button';records.className='btn primary';records.onclick=()=>dest?.scrollIntoView({block:'start'});buttons.append(records)}
   head.append(block,buttons);if(id==='manage')head.classList.add('marc-v5-admin-head');const status=make('p');status.className='marc-r6-message';status.dataset.r6Message='';status.setAttribute('role','status');status.setAttribute('aria-live','polite');panel.append(head,status);if(id==='manage')dest.append(panel);else dest.before(panel);launch();
  }catch(e){console.warn('Estado R6 no disponible',e.message);if(t===serial){badge('unknown');reset()}}finally{if(t===serial)mounting=false}
 }
 async function observeMode(force=false){
  if(checking||mounting||!online()||!force&&!safeParent())return null;
  checking=true;const person=profile,id=active,t=serial;
  try{const q=await db.rpc('marc_r6_control',{p_action:'status',p_payload:{}});if(person!==profile||id!==active||t!==serial||!online())return null;if(q.error)throw Error(q.error.message);const s=q.data;if(!['legacy','parallel'].includes(s?.mode))throw Error('Estado del motor no válido');rememberMode(s.mode);
   if(!integrated(id))return s;
   if(panel?.isConnected&&owner===person&&view===id){if(mode!==s.mode){mode=s.mode;if(s.mode==='legacy'&&(profile.rol!=='administrador'||coord34)){reset();rememberMode('legacy');return s}if(s.mode==='parallel'&&!shown){launch()}sync()}return s}
   if(s.mode==='parallel'||person.rol==='administrador'){if(force||safeParent())await mount(id,s)}return s;
  }catch(e){if(person===profile&&id===active&&t===serial){badge('unknown','Motor sin verificar');if(panel)note('No se pudo verificar el estado del motor: '+e.message);}return null}finally{checking=false}
 }
 async function changed(){return observeMode(true)}
 const tick=()=>void observeMode();for(const ev of ['pointerdown','keydown','input','change'])document.addEventListener(ev,()=>lastParentUse=Date.now(),true);
 window.addEventListener('offline',()=>{reset();badge('unknown','Sin conexión · Motor sin verificar')});window.addEventListener('online',tick);window.addEventListener('focus',tick);document.addEventListener('visibilitychange',()=>{if(!document.hidden)tick()});setInterval(tick,15000);

 return {mount,reset,rpc,changed,childReady,childError,childNotice,resize,compactScope,compactGoal,coordScope,coordResult,coordDetail,canLeave,canAutoRefresh,isEditing:()=>{try{return !!frame?.contentWindow?.MARC_R6_DIRTY?.()}catch{return false}}};
})();

window.MarcR6Nav={organize(nav){const order=[['Análisis',['home','goals','jefatura21','calc']],['Operación',['seguimientoV6','incidents','stock','reportToday217','sync111','reports213']],['Gestión',['talleres140','manage']]];const buttons=Array.from(nav.querySelectorAll(':scope > button'));for(const [name,ids] of order){const group=ids.map(id=>buttons.find(b=>b.dataset.page943===id||b.id===id)).filter(Boolean);if(!group.length)continue;const label=document.createElement('div');label.className='marc-r6-navlabel';label.textContent=name;label.setAttribute('aria-hidden','true');nav.append(label,...group)}}};
