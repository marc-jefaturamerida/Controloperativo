/* MARC V3-r14: interfaz candidata, requiere RPC y migración verificados. */
(()=>{'use strict';
const state=r=>({pendiente:'Pendiente de validar',validada:'Validada',no_aplica:'No aplica'}[r.validacion_estado_r14]||'No disponible');
const managers=()=>!!profile&&manager()&&!offline7&&navigator.onLine;
const admin=()=>managers()&&profile.rol==='administrador';
const live=(owner,root)=>profile===owner&&root.isConnected&&!$('opDialog').hidden;
async function rpc(op,payload={}){const owner=profile;await verifyAction();const answer=take(await db.rpc('marc_validaciones_r14',{p_op:op,p_payload:payload}));if(owner!==profile)throw Error('La sesión cambió');return answer;}
function note(root,t){const p=el('p',t);p.className='notice';root.append(p);return p;}
function context(root,r){detailFields945(root,[['Folio',r.folio||r.folio_temporal],['Promotor',person(r.promotor_id)],['Sucursal',branchName(r.sucursal_id)]]);}
function paint(tr,r){if(r.incidencias_activas_2121>0||marcBlocked2121(r))tr.dataset.inc2121='active';else if(r.validacion_estado_r14==='pendiente'){delete tr.dataset.inc2121;tr.dataset.validacionR14='pendiente';}}
function detail(root,bar,r){root.append(el('p','Validación: '+state(r)));if(r.validacion_estado_r14==='validada')root.append(el('p','Validada por '+(r.validacion_autor_r14||'—')+' · '+dateDetail945(r.validacion_fecha_r14)));if(!r.eliminado_en&&managers()&&r.validacion_estado_r14==='pendiente')bar.append(actionButton('Validar venta',()=>validate(r)));if(!r.eliminado_en&&profile?.rol==='promotor'&&r.solicitud_pendiente_r14&&!offline7&&navigator.onLine)bar.append(actionButton('Decidir solicitud de actualización',()=>decision(r)));}
async function validate(r){if(!managers()||busy)return;const owner=profile,root=openDialog('Validar venta');context(root,r);const loading=note(root,'Consultando requisitos…');try{const data=await rpc('preparar',{registro_id:r.id});if(!live(owner,root)||!loading.isConnected)return;loading.remove();if(!Array.isArray(data.requisitos)||!data.requisitos.length){note(root,'No hay requisitos activos. El administrador debe configurar el catálogo antes de validar.');return;}const form=el('form');root.append(form);const boxes=[];for(const req of data.requisitos){const l=el('label'),c=el('input');c.type='checkbox';l.className='validation-r14-check';const text=el('span');text.append(el('strong',req.titulo),el('p',req.detalle));l.append(c,text);form.append(l);boxes.push({c,id:req.id});}const b=el('button','Confirmar validación');b.type='submit';b.className='btn primary';b.disabled=true;form.append(b);form.onchange=()=>{b.disabled=!boxes.every(x=>x.c.checked);};form.onsubmit=async e=>{e.preventDefault();if(busy||!managers()||!live(owner,root)||!boxes.every(x=>x.c.checked))return;busy=true;form.inert=true;try{await rpc('validar',{registro_id:r.id,version:data.version,catalogo_version:data.catalogo_version,requisitos:boxes.map(x=>x.id)});if(owner!==profile)return;closeOp(true);busy=false;await go('home');if(owner===profile)msg('appMsg','Venta validada correctamente.');}catch(err){if(live(owner,root))setNote(fail(err),true);}finally{busy=false;form.inert=false;}};}catch(e){if(loading.isConnected)loading.textContent=fail(e);}}
async function decision(r,report=''){if(profile?.rol!=='promotor'||offline7||!navigator.onLine||busy)return;const owner=profile,root=openDialog('Solicitud de actualización');context(root,r);root.append(el('h3','¿Deseas solicitar la actualización del registro?'));note(root,'Si respondes Sí se generará o actualizará una incidencia informativa y se notificará al supervisor y administrador. Los cambios ya están guardados.');const bar=el('div');bar.className='toolbar';root.append(bar);async function respond(yes){if(busy||!live(owner,root))return;busy=true;bar.inert=true;try{const a=await rpc('decidir_actualizacion',{registro_id:r.id,version:r.version,solicitar:yes});if(!live(owner,root))return;closeOp(true);busy=false;await go('home');if(owner!==profile)return;if(yes){const changes=a?.cambios||r.solicitud_cambios_r14||{};const names=UPDATE_FIELDS.filter(([k])=>Object.hasOwn(changes,k)).map(([,label])=>label);const t=report||(reportFor(a?.registro||r)+'\n\nPor favor solicitó cambio en: '+(names.join(', ')||'datos del registro')+'.');if(t){const copied=await copyText(t);if(owner!==profile)return;showUpdateReport(t,copied);if(copied)toast('Solicitud de actualización copiada al portapapeles');}msg('appMsg','Solicitud registrada; notificación en cola.');}else msg('appMsg','Registro guardado sin nueva solicitud de actualización.');}catch(e){if(live(owner,root))setNote(fail(e),true);}finally{busy=false;bar.inert=false;}}bar.append(actionButton('No, finalizar',()=>respond(false)),actionButton('Sí, solicitar',()=>respond(true)));bar.lastChild.className='btn primary';}
function catalogNode(tag,cls,text){const n=el(tag,text);if(cls)n.className=cls;return n;}
function catalogButton(text,fn,cls=''){const b=actionButton(text,fn);if(cls)b.classList.add(cls);return b;}
async function catalog(view={filter:'active',query:''}){
 if(!admin())return;
 const owner=profile,root=$('adminPanel144_validacionesR14');
 const head=catalogNode('div','v15-head'),heading=catalogNode('div','v15-heading');
 heading.append(catalogNode('span','v15-kicker','ADMINISTRACIÓN / VALIDACIONES'),catalogNode('h2','','Catálogo de validaciones'),catalogNode('p','v15-sub','Define los requisitos que deben comprobarse antes de validar una venta.'));
 const add=catalogButton('+ Añadir validación',()=>edit(null,view),'primary');add.disabled=true;
 head.append(heading,add);root.replaceChildren(head);
 const loading=catalogNode('p','v15-message','Consultando catálogo…');loading.setAttribute('role','status');root.append(loading);
 const current=()=>owner===profile&&active==='manage'&&adminSection144==='validacionesR14'&&head.isConnected;
 try{
  const data=await rpc('admin_catalogo');if(!current())return;if(!Array.isArray(data))throw Error('Respuesta de catálogo no válida');
  loading.remove();add.disabled=false;
  const summary=catalogNode('div','v15-summary'),tools=catalogNode('div','v15-tools'),tabs=catalogNode('div','v15-tabs'),search=catalogNode('input','v15-search');
  search.type='search';search.placeholder='Buscar por título o detalle';search.setAttribute('aria-label','Buscar requisitos');search.value=view.query||'';
  const activeCount=data.filter(r=>r.activa).length,counts={active:activeCount,removed:data.length-activeCount,all:data.length};
  const buttons={};for(const [key,label] of [['active','Activas'],['removed','Retiradas'],['all','Todas']]){
   const b=catalogButton(label+' · '+counts[key],()=>{view.filter=key;draw();});buttons[key]=b;tabs.append(b);
  }
  for(const [label,num] of [['Requisitos activos',activeCount],['Retirados',counts.removed],['Total del catálogo',data.length]]){const item=catalogNode('div','v15-stat');item.append(catalogNode('strong','',String(num)),catalogNode('span','',label));summary.append(item);}
  tools.append(tabs,search);const status=catalogNode('p','v15-result');status.setAttribute('role','status');const list=catalogNode('div','v15-list');
  root.append(summary,tools,status,list,catalogNode('p','v15-foot','Todos los requisitos activos son obligatorios. Retirar un requisito conserva su historial; no modifica las validaciones ya realizadas.'));
  const norm=v=>String(v??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLocaleLowerCase('es-MX');
  function draw(){
   if(!current())return;for(const [key,b] of Object.entries(buttons))b.setAttribute('aria-pressed',String(view.filter===key));
   const q=norm(view.query).trim();const rows=data.filter(r=>(view.filter==='all'||(view.filter==='active'?r.activa:!r.activa))&&(!q||norm(r.titulo+' '+r.detalle).includes(q)));
   status.textContent=rows.length+' de '+counts[view.filter]+' requisitos';list.replaceChildren();
   if(!rows.length){const empty=catalogNode('div','v15-empty');empty.append(catalogNode('strong','',q?'Sin coincidencias':view.filter==='removed'?'No hay requisitos retirados':'No hay requisitos en esta vista'),catalogNode('p','',q?'Prueba con otra búsqueda.':view.filter==='removed'?'Los requisitos eliminados aparecerán aquí.':'Añade un requisito para configurar la validación de ventas.'));if(q)empty.append(catalogButton('Limpiar búsqueda',()=>{view.query='';search.value='';draw();search.focus();}));else if(view.filter!=='removed')empty.append(catalogButton('Añadir validación',()=>edit(null,view),'primary'));list.append(empty);return;}
   const labels=catalogNode('div','v15-columns');for(const label of ['Requisito de validación','Estado','Acciones'])labels.append(catalogNode('span','',label));labels.setAttribute('aria-hidden','true');list.append(labels);
   for(const r of rows){const row=catalogNode('article','v15-row'),main=catalogNode('div','v15-main'),text=catalogNode('div','v15-text'),icon=catalogNode('span','v15-icon',r.activa?'✓':'—');icon.setAttribute('aria-hidden','true');
    text.append(catalogNode('h3','',r.titulo),catalogNode('p','',r.detalle));main.append(icon,text);
    const state=catalogNode('span','v15-state',r.activa?'Activa':'Retirada');state.dataset.active=String(r.activa);
    const actions=catalogNode('div','v15-actions');if(r.activa){const change=catalogButton('Modificar',()=>edit(r,view));change.setAttribute('aria-label','Modificar '+r.titulo);const remove=catalogButton('Eliminar',()=>retire(r),'v15-danger');remove.setAttribute('aria-label','Eliminar '+r.titulo);actions.append(change,remove);}else actions.append(catalogNode('span','v15-muted','Solo consulta'));
    row.append(main,state,actions);list.append(row);
   }
  }
  search.addEventListener('input',()=>{view.query=search.value;draw();});draw();
  async function retire(r){if(!admin()||busy||!current()||!confirm('¿Retirar «'+r.titulo+'» del catálogo activo? Su historial se conservará.'))return;busy=true;root.inert=true;let error='';try{await rpc('eliminar_requisito',{id:r.id,version:r.version});}catch(e){error=fail(e);}finally{busy=false;root.inert=false;}if(current()){if(error)msg('appMsg',error,true);await catalog(view);}}
 }catch(e){if(current()){loading.textContent=fail(e);loading.append(document.createTextNode(' '),catalogButton('Reintentar',()=>catalog(view)));}}
}
function edit(r=null,view={filter:'active',query:''}){
 if(!admin()||busy)return;const owner=profile,root=openDialog(r?'Modificar validación':'Añadir validación'),form=catalogNode('form','v15-form');root.append(form);
 form.append(catalogNode('p','v15-form-intro',r?'Modifica el requisito para futuras validaciones. Las evidencias anteriores se conservan.':'Cada requisito activo aparecerá como una casilla obligatoria al validar una venta.'));
 const title=makeField(form,'Título del requisito','vR14Title','text',r?.titulo||''),desc=makeField(form,'Detalle de la validación','vR14Desc','textarea',r?.detalle||'');title.required=desc.required=true;title.maxLength=160;desc.maxLength=4000;title.placeholder='Ej. Comprobar identificación';desc.placeholder='Describe exactamente qué debe comprobar el responsable.';desc.rows=5;
 const preview=catalogNode('div','v15-preview'),pt=catalogNode('strong','','Título del requisito'),pd=catalogNode('p','','Detalle de la validación'),previewText=catalogNode('div','');previewText.append(pt,pd);preview.append(catalogNode('span','v15-preview-check','□'),previewText);
 const counter=catalogNode('p','v15-counter');form.append(counter,catalogNode('h3','v15-preview-label','Vista previa de la casilla'),preview);
 const bar=catalogNode('div','v15-form-actions'),cancel=catalogButton('Cancelar',()=>closeOp()),b=catalogNode('button','btn primary',r?'Guardar cambios':'Añadir requisito');b.type='submit';bar.append(cancel,b);form.append(bar);
 function update(){pt.textContent=title.value.trim()||'Título del requisito';pd.textContent=desc.value.trim()||'Detalle de la validación';counter.textContent=title.value.length+'/160 título · '+desc.value.length+'/4000 detalle';b.disabled=!title.value.trim()||!desc.value.trim();}form.addEventListener('input',update);update();
 form.onsubmit=async e=>{e.preventDefault();if(busy||!admin()||!live(owner,root)||!title.value.trim()||!desc.value.trim())return;busy=true;form.inert=true;try{await rpc('guardar_requisito',{id:r?.id||null,version:r?.version||null,titulo:title.value.trim(),detalle:desc.value.trim()});if(owner!==profile)return;closeOp(true);busy=false;await catalog(r?view:{filter:'active',query:''});}catch(e){if(live(owner,root))setNote(fail(e),true);}finally{busy=false;form.inert=false;}};
}
window.MarcValidacionesR14=Object.freeze({state,paint,detail,decision,catalog});
})();
