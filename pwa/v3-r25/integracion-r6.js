/* MARC R6-RC1: integration into existing screens, no token or credential copied. */
'use strict';
window.MarcR6=(()=>{
 const map={home:'control',goals:'objetivos',jefatura21:'jefatura',calc:'remuneraciones',manage:'admin'};
 const allow=new Set(['marc_med_r6_read','marc_med_r6_goal','marc_med_r6_resolve','marc_med_r6_scheme','marc_med_r6_r4','marc_med_r6_r5','marc_r6_control','marc_jefatura_registros_21']);
 let panel=null,frame=null,view=null,serial=0,owner=null,shown=false;
 const online=()=>!!profile&&!!currentSession&&!offline7&&navigator.onLine;
 const make=(tag,text)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;return n};
 function reset(){serial++;frame?.remove();panel?.remove();frame=panel=null;view=owner=null;shown=false}
 async function rpc(source,name,args){
  if(!online()||owner!==profile||!frame||source!==frame.contentWindow||!allow.has(name)||name==='marc_jefatura_registros_21'&&profile.rol!=='administrador')return {error:{message:'Acceso R6 no autorizado o sesión finalizada'}};
  const token=serial,person=owner;try{const result=await db.rpc(name,args);if(token!==serial||person!==profile||source!==frame?.contentWindow)return {error:{message:'La sesión o pantalla cambió'}};return result}catch(e){return {error:{message:e.message||String(e)}}}
 }
 function toggle(){if(!panel||!online()||profile!==owner)return;shown=!shown;if(shown){frame=make('iframe');frame.title='MARC R6 · '+map[view];frame.referrerPolicy='no-referrer';frame.style.cssText='display:block;width:100%;height:min(78vh,1000px);min-height:420px;border:1px solid #cbd7e4;border-radius:12px;background:white;margin-top:10px';frame.src=new URL('mediciones-r6/index.html?page='+encodeURIComponent(map[view]),location.href).href;panel.append(frame)}else{frame?.remove();frame=null;}panel.querySelector('button').textContent=shown?'Cerrar vista R6':'Abrir vista R6';}
 async function mount(id){
  if(!map[id]||!online()||id==='manage'&&profile.rol!=='administrador'){reset();return}
  if(view===id&&owner===profile&&panel?.isConnected)return;
  reset();view=id;owner=profile;const t=serial;try{const result=await db.rpc('marc_r6_control',{p_action:'status',p_payload:{}});if(t!==serial||!online()||owner!==profile||active!==id)return;if(result.error)return;const s=result.data;if(s?.mode!=='parallel'&&profile.rol!=='administrador')return;
   const dest=document.getElementById(id);if(!dest)return;panel=make('section');panel.className='edit-card section';panel.dataset.marcR6='1';panel.style.marginBottom='12px';const head=make('div');head.className='toolbar';const title=make('strong','MARC R6-RC1 · '+(s.mode==='parallel'?'Consulta paralela':'Vista previa administrativa'));const b=make('button','Abrir vista R6');b.type='button';b.className='btn primary';b.onclick=toggle;head.append(title,b);panel.append(head,make('p','Los módulos anteriores siguen disponibles debajo. R6 no realiza liquidaciones productivas en RC1.'));dest.prepend(panel);
  }catch(e){console.warn('R6 no disponible; continúa motor anterior',e.message)}
 }
 function changed(){// status may change; retain current view for the administrator until navigation.
  if(panel){const title=panel.querySelector('strong');if(title)title.textContent='MARC R6-RC1 · Estado actualizado (reabre módulo para consultar)';}
 }
 window.addEventListener('offline',reset);
 return {mount,reset,rpc,changed};
})();
