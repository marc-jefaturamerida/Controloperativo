/* MARC v2.1.13 — publicación controlada R1. Operaciones autorizadas por RPC. */
(function () {
 'use strict';
 const states=new Map();
 const types={recordList:'registro',incList:'incidencia',stockList:'tarjeta',invList:'inventario',invRows:'fila',userList:'usuario',branchList:'sucursal',adminTrashusuario131:'usuario',adminTrashsucursal131:'sucursal',adminModulesList131:'equivalencia'};
 const adminOnly=new Set(['usuario','sucursal','equivalencia','alias','enlace','taller','pregunta']);
 const catalogTypes=new Set(['usuario','sucursal','aviso','taller','enlace','pregunta','equivalencia','alias','meta']);
 const keyOf=(x,type)=>String(type==='equivalencia'?(x.modulo??x.id??''):(x.id??x.modulo??''));
 function eligible(type,x,p){return !!p&&['administrador','supervisor'].includes(p.rol)&&(!adminOnly.has(type)||p.rol==='administrador')&&!(type==='usuario'&&x.rol==='administrador')&&!(type==='aviso'&&x.manage===false)&&keyOf(x,type)!=='';}
 function create(tag,text,cls){const e=document.createElement(tag);if(text!=null)e.textContent=text;if(cls)e.className=cls;return e;}
 function button(label,fn,cls='btn'){const b=create('button',label,cls);b.type='button';b.onclick=fn;return b;}
 function makeSelection(items,selected=new Set()){
  const allowed=new Set(items.map(x=>x.id));
  return {selected:new Set([...selected].filter(id=>allowed.has(id))),allowed};
 }
 function stateFor(key,items,owner,filter){const signature=JSON.stringify(items.map(x=>[x.id,x.revision,x.accion]).sort((a,b)=>a[0].localeCompare(b[0])));let s=states.get(key);if(!s||s.owner!==owner||s.filter!==filter||s.signature!==signature){s={owner,filter,signature,mode:false,...makeSelection(items)};states.set(key,s);}return s;}
 async function rpc(name,args,owner){await verifyAction();if(profile!==owner)throw Error('La sesión cambió.');const v=take(await db.rpc(name,args));if(profile!==owner)throw Error('La sesión cambió.');return v;}
 function validPreview(v,items){
  if(!v||typeof v.token!=='string'||!v.token||!Array.isArray(v.permitidos)||!Array.isArray(v.bloqueados)||!Array.isArray(v.dependencias))throw Error('Vista previa no válida. No se ejecutó ninguna eliminación.');
  const expected=new Set(items.map(x=>x.id));const seen=new Set();for(const x of [...v.permitidos,...v.bloqueados]){if(!x||typeof x.id!=='string'||!expected.has(x.id)||seen.has(x.id)||typeof x.etiqueta!=='string')throw Error('La vista previa no corresponde a la selección.');seen.add(x.id);}if(seen.size!==expected.size)throw Error('Vista previa incompleta.');
  for(const d of v.dependencias)if(!d||typeof d.tipo!=='string'||typeof d.etiqueta!=='string'||typeof d.accion!=='string')throw Error('Dependencias no reconocidas.');
  return v;
 }
 let pending=false, operationGeneration=0;
 // V5.10-RC3. Ruta asistida transaccional para usuarios y sucursales; demás tipos conservan sus RPC.
 // Un efecto sin identidad explícita nunca se convierte en una mutación.
 const supportedTypes=new Set([...Object.values(types),...catalogTypes]);
 function dependencyItem(dep,owner,roots,rootType){
  if(!dep||typeof dep.id!=='string'||!dep.id.trim()||!supportedTypes.has(dep.tipo))return null;
  if(!['administrador','supervisor'].includes(owner?.rol)||adminOnly.has(dep.tipo)&&owner.rol!=='administrador')return null;
  if(dep.tipo===rootType&&roots.some(x=>x.id===dep.id))return null;
  // No inferir identificadores, estados, roles ni revisiones de una etiqueta.
  return {id:dep.id,revision:dep.revision??dep.version??null,etiqueta:dep.etiqueta,accion:'papelera'};
 }
 const previewRPC=type=>catalogTypes.has(type)?'marc_catalogo_eliminacion_previa_510':'marc_eliminacion_previa_510';
 const applyRPC=type=>catalogTypes.has(type)?'marc_catalogo_eliminacion_aplicar_2113':'marc_eliminacion_aplicar_2113';
 async function getPreview(type,action,items,owner){return validPreview(await rpc(previewRPC(type),{p_tipo:type,p_accion:action,p_items:items.map(({id,revision})=>({id,revision}))},owner),items);}
 async function applyPreview(type,preview,motive,confirmation,owner,backup=null){
  const name=backup?(catalogTypes.has(type)?'marc_catalogo_eliminacion_aplicar_510':'marc_eliminacion_aplicar_510'):applyRPC(type);
  const args={p_token:preview.token,p_motivo:motive||null,p_confirmacion:confirmation};
  if(backup){args.p_window=backup.window;args.p_efectos=backup.effects;}
  const res=await rpc(name,args,owner);
  const expected=new Set(preview.permitidos.map(x=>x.id));
  if(res?.ok!==true||!Array.isArray(res.afectados)||res.afectados.length!==expected.size||new Set(res.afectados).size!==expected.size||res.afectados.some(id=>!expected.has(id)))throw Error('Resultado no confirmado. Consulta la bitácora antes de reintentar.');
  return res;
 }
 async function confirmDelete(type,items,refresh){
  if(pending||busy||offline7||!navigator.onLine||!profile||!items.length)return;
  if(!supportedTypes.has(type)||!['administrador','supervisor'].includes(profile.rol)||(adminOnly.has(type)&&profile.rol!=='administrador')){msg('appMsg','Acceso no autorizado.',true);return;}
  if(items.some(x=>!x.id)||new Set(items.map(x=>x.id)).size!==items.length){msg('appMsg','Selección inválida.',true);return;}
  if(items.length>2000){msg('appMsg','Selecciona como máximo 2000 elementos por operación.',true);return;}
  const owner=profile,actions=new Set(items.map(x=>x.accion));
  if(actions.size!==1){msg('appMsg','Selecciona únicamente elementos activos o únicamente elementos de Papelera.',true);return;}
  const action=items[0].accion;if(!['papelera','definitiva'].includes(action)){msg('appMsg','Acción inválida.',true);return;}
  pending=true;const generation=++operationGeneration;let d,sending=false,changed=false,uncertain=false;
  const current=()=>profile===owner&&generation===operationGeneration&&!!d?.isConnected;
  const available=()=>current()&&!sending&&!busy&&!offline7&&navigator.onLine&&!uncertain;
  function list(parent,heading,entries){if(!entries.length)return;parent.append(create('h3',heading));const ul=create('ul');for(const r of entries)ul.append(create('li',[r.tipo,r.etiqueta,r.accion,r.motivo].filter(Boolean).join(' · ')));parent.append(ul);}
  async function closeRefresh(){if(changed&&profile===owner){try{await refresh();}catch(e){msg('appMsg','Actualiza la lista: '+fail(e),true);}}}
  try{
   const initial=await getPreview(type,action,items,owner);
   if(profile!==owner||generation!==operationGeneration)return;
   d=create('dialog',null,'marc-del-dialog');document.body.append(d);
   d.addEventListener('close',()=>{d.remove();if(generation===operationGeneration)pending=false;void closeRefresh();},{once:true});
   d.addEventListener('cancel',e=>{if(sending)e.preventDefault();});
  async function assisted(rootPreview){
   if(!available()||owner.rol!=='administrador'||items.length!==1||action!=='papelera'||!['usuario','sucursal'].includes(type))return;
   sending=true;busy=true;d.replaceChildren(create('p','Consultando dependencias reales…'));
   let plan;
   try{plan=await rpc('marc_asistida_previa_510',{p_tipo:type,p_id:items[0].id,p_revision:items[0].revision??null},owner);
    if(!plan||plan.id!==items[0].id||plan.tipo!==type||typeof plan.token!=='string'||!Array.isArray(plan.dependencias)||!Array.isArray(plan.bloqueos)||plan.dependencias.length>500||new Set(plan.dependencias.map(x=>x.key)).size!==plan.dependencias.length)throw Error('Plan asistido no válido.');
    for(const x of plan.dependencias){if(!x||!['usuario','inventario','tarjeta'].includes(x.tipo)||typeof x.id!=='string'||x.key!==x.tipo+':'+x.id||typeof x.etiqueta!=='string'||!Array.isArray(x.acciones)||!x.acciones.length||x.acciones.some(a=>!['papelera','reasignar','transferir'].includes(a))||x.destinos!=null&&!Array.isArray(x.destinos))throw Error('Dependencia no reconocida.');}
   }catch(e){if(current())d.replaceChildren(create('h2','Eliminación asistida no disponible'),create('p',fail(e)),button('Volver',()=>{if(available())render(rootPreview);}),button('Cerrar',()=>{if(!sending)d.close();}));return;}
   finally{sending=false;busy=false;}
   if(!current())return;
   d.replaceChildren(create('h2','Resolver dependencias'),create('p',plan.etiqueta+' · '+plan.dependencias.length+' dependencias'),create('p',plan.conservados||'Se conserva el historial.','marc-dep-note'));
   list(d,'Bloqueos protegidos',plan.bloqueos.map(x=>({motivo:String(x)})));
   const form=create('form'),chosen=[],labels={papelera:'Enviar a Papelera',reasignar:'Reasignar a responsable',transferir:'Transferir a sucursal'};
   const groups=new Map();
   for(const dep of plan.dependencias){
    if(!groups.has(dep.tipo)){const g=create('details',null,'marc-dep-group');g.open=true;g.append(create('summary',dep.tipo));groups.set(dep.tipo,g);form.append(g);}
    const row=create('div',null,'marc-dep-row');row.append(create('strong',dep.etiqueta));if(dep.efecto)row.append(create('small',dep.efecto));if(dep.filas!=null)row.append(create('small',`${dep.filas} filas vinculadas quedarán conservadas con el inventario en Papelera.`));
    const sel=create('select');sel.setAttribute('aria-label','Acción para '+dep.etiqueta);const none=create('option','Selecciona acción');none.value='';sel.append(none);for(const a of dep.acciones){const opt=create('option',labels[a]);opt.value=a;sel.append(opt);}
    const dest=create('select');dest.setAttribute('aria-label','Destino para '+dep.etiqueta);const noDest=create('option','Selecciona destino');noDest.value='';dest.append(noDest);for(const z of dep.destinos||[]){const opt=create('option',z.nombre);opt.value=z.id;dest.append(opt);}dest.hidden=true;row.append(sel,dest);groups.get(dep.tipo).append(row);chosen.push({dep,sel,dest});
    sel.onchange=()=>{dest.hidden=!['reasignar','transferir'].includes(sel.value);dest.value='';update();};dest.onchange=()=>update();
   }
   const mass=button('Marcar envío a Papelera donde sea posible',()=>{for(const x of chosen)if(x.dep.acciones.includes('papelera')){x.sel.value='papelera';x.dest.hidden=true;x.dest.value='';}update();});form.append(mass);
   const motive=create('textarea');motive.maxLength=450;motive.placeholder='Motivo obligatorio';motive.setAttribute('aria-label','Motivo obligatorio');
   const sync=create('input');sync.type='checkbox';const syncLabel=create('label');syncLabel.append(sync,document.createTextNode(' Confirmo que las capturas de origen están sincronizadas y el destino fue revisado.'));
   const phrase=create('input');phrase.autocomplete='off';phrase.setAttribute('aria-label','Escribe ELIMINAR');
   const err=create('p');err.setAttribute('role','alert');const cancel=button('Volver',()=>{if(!sending)render(rootPreview);});const close=button('Cerrar',()=>{if(!sending)d.close();});const submit=button('Resolver y enviar a Papelera',()=>{},'btn marc-del-danger');submit.type='submit';
   form.append(motive,syncLabel,create('p','Escribe ELIMINAR. Todas las acciones y el elemento principal se ejecutan juntos; si una falla, se revierte la operación.'),phrase,err,cancel,close,submit);d.append(form);
   let used=false;const needsSync=()=>chosen.some(x=>['reasignar','transferir'].includes(x.sel.value));
   function update(){syncLabel.hidden=!needsSync();submit.disabled=used||sending||uncertain||plan.bloqueos.length>0||!chosen.length||chosen.some(x=>!x.dep.acciones.includes(x.sel.value)||!x.dest.hidden&&!x.dest.value)||needsSync()&&!sync.checked||!motive.value.trim()||phrase.value!=='ELIMINAR';cancel.disabled=close.disabled=sending;mass.disabled=sending;}
   motive.oninput=phrase.oninput=sync.onchange=update;update();
   form.onsubmit=async e=>{e.preventDefault();if(!available()||used||submit.disabled)return;used=true;sending=true;busy=true;update();try{
    const res=await rpc('marc_asistida_aplicar_510',{p_token:plan.token,p_acciones:chosen.map(x=>({key:x.dep.key,accion:x.sel.value,destino:x.dest.hidden?null:x.dest.value})),p_motivo:motive.value.trim(),p_confirmacion:phrase.value,p_sincronizacion_confirmada:sync.checked},owner);
    if(res?.ok!==true||res.id!==plan.id||res.dependencias!==chosen.length||res.accion!=='papelera')throw Error('Resultado no confirmado. Consulta la bitácora.');changed=true;if(current()){sending=false;busy=false;toast('Elemento principal y dependencias resueltos.');d.close();}
   }catch(e){uncertain=true;changed=true;if(current())err.textContent=fail(e)+' · Cierra y consulta la lista y la bitácora antes de reintentar.';}finally{sending=false;busy=false;if(current())update();}};
  }
   function render(preview){
    if(!current())return;d.replaceChildren();
    const title=create('h2',action==='definitiva'?'Eliminación definitiva':'Enviar a Papelera');d.append(title,create('p',`${items.length} seleccionados · ${preview.permitidos.length} permitidos · ${preview.bloqueados.length} bloqueados`));
    if(changed)d.append(create('p','Se enviaron dependencias a Papelera en operaciones independientes. No se eliminó automáticamente el elemento principal.','marc-dep-note'));
    list(d,'Se eliminarán',preview.permitidos);list(d,'Bloqueados',preview.bloqueados);
    if(action==='papelera'&&owner.rol==='administrador'&&items.length===1&&['usuario','sucursal'].includes(type)&&preview.bloqueados.length)d.append(button('Resolver dependencias en conjunto',()=>assisted(preview),'btn primary'));
    const hasDeps=preview.dependencias.length>0;
    const identityPurge=action==='definitiva'&&['usuario','sucursal'].includes(type);
    const needsBackup=action==='definitiva'&&hasDeps&&!identityPurge;
    if(identityPurge)d.append(create('p','La eliminación definitiva de identidades permanece protegida: el respaldo actual no incluye Auth ni el motor comercial V5.','marc-dep-note'));
    const effectChecks=[];
    const detail=create('section');
    if(hasDeps){
     d.append(create('h3',`Dependencias y efectos (${preview.dependencias.length})`));
     d.append(create('p',action==='definitiva'?'Revisa cada efecto. Las acciones de purga autorizadas por el servidor forman un conjunto indivisible; si no aceptas alguna, cancela. Se exige un respaldo protegido vigente.':'Consulta las dependencias identificadas por el servidor. Solo las que tienen identidad inequívoca pueden consultarse individualmente; no se ejecuta una cascada automática.','marc-dep-note'));
     const groups=new Map();for(const dep of preview.dependencias){if(!groups.has(dep.tipo))groups.set(dep.tipo,[]);groups.get(dep.tipo).push(dep);}
     for(const [kind,deps] of groups){const group=create('details',null,'marc-dep-group');group.open=true;group.append(create('summary',`${kind} (${deps.length})`));for(const dep of deps){const row=create('div',null,'marc-dep-row');row.append(create('strong',dep.etiqueta),create('p',[dep.accion,dep.motivo].filter(Boolean).join(' · ')));if(needsBackup){const check=create('input');check.type='checkbox';check.setAttribute('aria-label','Aceptar efecto '+dep.etiqueta);const lab=create('label');lab.append(check,document.createTextNode(' Acepto este efecto'));row.append(lab);effectChecks.push({dep,check});}const target=dependencyItem(dep,owner,items,type);if(action==='papelera'&&target){row.append(button('Consultar envío a Papelera',()=>inspect(dep.tipo,target,preview,[])));}else row.append(create('small',action==='definitiva'?'Efecto definido por el servidor; no es una eliminación individual adicional.':'Sin identidad o permiso verificable para actuar desde aquí.'));group.append(row);}d.append(group);}
     d.append(detail);
    }
    const form=create('form');const motive=create('textarea');motive.maxLength=2000;motive.placeholder='Motivo opcional';motive.setAttribute('aria-label','Motivo opcional');form.append(motive);
    const typed=items.length>1||hasDeps;const phrase=create('input');phrase.autocomplete='off';phrase.setAttribute('aria-label','Escribe ELIMINAR');if(typed)form.append(create('p','Escribe ELIMINAR para confirmar.'),phrase);
    const acknowledge=create('input');acknowledge.type='checkbox';if(hasDeps&&action==='papelera'&&!preview.bloqueados.length){const lab=create('label');lab.append(acknowledge,document.createTextNode(' He revisado todos los efectos informados por el servidor.'));form.append(lab);}
    const backupCode=create('input');backupCode.autocomplete='off';backupCode.setAttribute('aria-label','Código de respaldo protegido');const validCode=()=>/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(backupCode.value.trim());
    if(needsBackup){form.append(create('p','Genera y conserva un respaldo protegido desde Administración. Copia maintenance_window del manifest.json del ZIP generado. Si eres supervisor, solicita el código a un administrador; no necesitas recibir el archivo. Vigencia máxima: 10 minutos, sin cambios en los datos respaldados.'),backupCode);const all=button('Aceptar todos los efectos informados',()=>{for(const x of effectChecks)x.check.checked=true;update();});form.append(all);const lab=create('label');lab.append(acknowledge,document.createTextNode(' Confirmo que Administración conserva el ZIP de respaldo verificado.'));form.append(lab);}
    const error=create('p');error.setAttribute('role','alert');const controls=create('div',null,'toolbar');const cancel=button('Cerrar',()=>{if(!sending)d.close();});const apply=button(action==='definitiva'?'Eliminar definitivamente':'Enviar elemento principal a Papelera',()=>{},'btn marc-del-danger');apply.type='submit';
    const blockedByDeps=identityPurge||hasDeps&&preview.bloqueados.length>0||!!preview.proteccion;
    let used=false,inspecting=false;const update=()=>{apply.disabled=used||sending||inspecting||uncertain||blockedByDeps||!preview.permitidos.length||(typed&&phrase.value!=='ELIMINAR')||(hasDeps&&!acknowledge.checked)||(needsBackup&&(!validCode()||effectChecks.some(x=>!x.check.checked)));cancel.disabled=sending;};phrase.oninput=acknowledge.onchange=backupCode.oninput=update;for(const x of effectChecks)x.check.onchange=update;update();
    if(blockedByDeps)form.append(create('p',preview.proteccion||'El elemento principal no se puede eliminar mientras existan dependencias bloqueantes o protecciones de identidad.','marc-dep-note'));
    controls.append(cancel,apply);form.append(error,controls);d.append(form);
    async function inspect(depType,target,rootPreview,path){
     if(!available())return;inspecting=true;update();detail.replaceChildren(create('p','Consultando dependencia…'));sending=true;busy=true;update();
     try{
      const key=depType+':'+target.id;if(path.includes(key)||path.length>=20)throw Error('Dependencia circular o profundidad no verificable.');
      const pv=await getPreview(depType,'papelera',[target],owner);if(!current())return;
      detail.replaceChildren(create('h3','Revisión individual: '+target.etiqueta));list(detail,'Permitidos',pv.permitidos);list(detail,'Bloqueados',pv.bloqueados);list(detail,'Dependencias de este elemento',pv.dependencias);
      detail.append(create('p','Esta consulta no modifica datos. Solo se puede enviar a Papelera una dependencia sin efectos adicionales, con autorización independiente. No es una operación conjunta.','marc-dep-note'));
      const back=button('Volver al elemento principal',()=>{if(available())render(rootPreview);});detail.append(back);
      if(pv.dependencias.length){for(const dep of pv.dependencias){const next=dependencyItem(dep,owner,items,type);if(!next||path.includes(dep.tipo+':'+next.id)||key===dep.tipo+':'+next.id)continue;detail.append(button('Consultar: '+dep.etiqueta,()=>{inspecting=false;void inspect(dep.tipo,next,rootPreview,[...path,key]);}));}}
      if(pv.permitidos.length===1&&!pv.bloqueados.length&&!pv.dependencias.length){const input=create('input');input.autocomplete='off';input.setAttribute('aria-label','Escribe ELIMINAR DEPENDENCIA');const err=create('p');err.setAttribute('role','alert');const del=button('Enviar solo esta dependencia a Papelera',async()=>{
       if(!available()||del.disabled||input.value!=='ELIMINAR DEPENDENCIA')return;
       del.disabled=true;input.disabled=true;sending=true;busy=true;update();
       try{await applyPreview(depType,pv,null,null,owner);changed=true;if(!current())return;const fresh=await getPreview(type,action,items,owner);if(current()){busy=false;sending=false;render(fresh);}}
       catch(e){uncertain=true;changed=true;if(current()){err.textContent=fail(e)+' · Cierra y actualiza antes de continuar.';update();}}
       finally{busy=false;sending=false;if(current()){for(const b of d.querySelectorAll('button'))if(b.textContent==='Cerrar')b.disabled=false;}}
      },'btn marc-del-danger');del.disabled=true;input.oninput=()=>del.disabled=input.value!=='ELIMINAR DEPENDENCIA'||uncertain;detail.append(create('p','Escribe ELIMINAR DEPENDENCIA para confirmar esta acción separada.'),input,del,err);}
     }catch(e){if(current())detail.replaceChildren(create('p',fail(e)),button('Volver',()=>{if(available())render(rootPreview);}));}
     finally{sending=false;busy=false;if(current())update();}
    }
    form.onsubmit=async e=>{e.preventDefault();if(!available()||used||apply.disabled)return;used=true;sending=true;busy=true;update();try{const res=await applyPreview(type,preview,motive.value.trim(),typed?phrase.value:null,owner,needsBackup?{window:backupCode.value.trim().toLowerCase(),effects:preview.dependencias}:null);changed=true;if(current()){busy=false;sending=false;toast('Operación confirmada: '+res.afectados.length+' elementos.');d.close();}}catch(e){uncertain=true;changed=true;if(current())error.textContent=fail(e)+' · Consulta nuevamente la lista antes de reintentar.';}finally{busy=false;sending=false;if(current())update();}};
   }
   render(initial);d.showModal();
  }catch(e){if(d?.isConnected)d.remove();if(generation===operationGeneration)pending=false;if(profile===owner&&generation===operationGeneration)msg('appMsg','Eliminación no disponible: '+fail(e),true);}
 }
 function descriptor(type,data,label,forced){return {id:(forced==='definitiva'&&type==='equivalencia'?String(data.id??''):keyOf(data,type)),revision:catalogTypes.has(type)?(data.version??data.revision??data.actualizado_en??data.updated_at??data.creado_en??null):(data.version??data.actualizado_en??null),etiqueta:String(label||keyOf(data,type)),accion:forced||(data.eliminado_en||data.retirado_en||data.state==='papelera'||data.config?.deleted_at?'definitiva':'papelera')};}
 function mount({key,type,root,all,visible,nodes,filter='',refresh,forced,table=false,filteredAvailable=true,revisionOverride=false}){
  const p=profile;if(!p||offline7||!navigator.onLine||!root||!types[key]&&!type)return;
  type=type||types[key];if(nodes.length!==visible.length)return;const toItem=x=>{const item=descriptor(type,x.data,x.label??x.cells?.filter(Boolean).slice(0,3).join(' · '),forced);if(revisionOverride)item.revision=null;return item;};
  const items=all.filter(x=>eligible(type,x.data,p)).map(toItem),display=visible.map(x=>eligible(type,x.data,p)?toItem(x):null);if(!items.length)return;
  if(new Set(items.map(x=>x.id)).size!==items.length)return;
  const s=stateFor(key,items,p,filter);const bar=create('div',null,'toolbar marc-del-toolbar');const toggle=button('Seleccionar',()=>{s.mode=!s.mode;if(!s.mode)s.selected.clear();draw();});const count=create('span');count.setAttribute('aria-live','polite');const page=button('Seleccionar página',()=>{for(const x of display)if(x)s.selected.add(x.id);draw();});const allButton=button('Seleccionar filtrados',()=>{s.selected=new Set(items.map(x=>x.id));draw();});const clear=button('Limpiar',()=>{s.selected.clear();draw();});const apply=button('Eliminar seleccionados',()=>confirmDelete(type,items.filter(x=>s.selected.has(x.id)),refresh),'btn marc-del-danger');bar.append(toggle,count,page,allButton,clear,apply);
  root.prepend(bar);const selectors=[];let head=null;if(table){head=root.querySelector('thead tr');if(head)head.append(create('th','Selección','marc-del-cell'));}
  nodes.forEach((node,i)=>{const item=display[i];const area=create(table?'td':'div',null,'marc-del-cell');if(table)area.dataset.label144='Selección';if(item){const ck=create('input');ck.type='checkbox';ck.onclick=e=>e.stopPropagation();ck.setAttribute('aria-label','Seleccionar '+item.etiqueta);ck.onchange=()=>{ck.checked?s.selected.add(item.id):s.selected.delete(item.id);draw();};const individual=button('🗑',()=>confirmDelete(type,[item],refresh),'btn marc-del-danger');individual.addEventListener('click',e=>e.stopPropagation());individual.setAttribute('aria-label','Eliminar '+item.etiqueta);individual.title=(item.accion==='definitiva'?'Eliminar definitivamente: ':'Enviar a Papelera: ')+item.etiqueta;area.append(ck,individual);selectors.push({ck,item});}node.append(area);});
  function draw(){toggle.textContent=s.mode?'Cancelar selección':'Seleccionar';toggle.setAttribute('aria-pressed',String(s.mode));count.textContent=`${s.selected.size} de ${items.length} seleccionados`;for(const e of [count,page,allButton,clear,apply])e.hidden=!s.mode;allButton.hidden=!s.mode||!filteredAvailable;apply.disabled=!s.selected.size;clear.disabled=!s.selected.size;for(const {ck,item} of selectors){ck.hidden=!s.mode;ck.checked=s.selected.has(item.id);}}
  draw();
 }
 function mountTable(id,all,visible){const root=$(id);if(!root||!types[id])return;const owner=profile,view=active;mount({key:id,root,all,visible,nodes:[...root.querySelectorAll('tbody tr')],filter:pageKey944(id),table:true,forced:id.startsWith('adminTrash')?'definitiva':undefined,refresh:async()=>{if(profile!==owner)return;closeRow945();closeOp(true);await go(view);if(id.startsWith('adminTrash'))adminPaper131();else if(id==='adminModulesList131')adminModules131();}});}
 function mountPhysical(all,visible){const root=$('invRows'),owner=profile,id=invSelected?.id;if(!root||!id)return;mount({key:'invRows',root,all:all.map(data=>({data,label:data.codigo_barras})),visible:visible.map(data=>({data,label:data.codigo_barras})),nodes:[...root.children].slice(0,visible.length),filter:JSON.stringify([id,$('invSearch').value,$('invSheet').value,$('invFilter').value]),refresh:async()=>{if(profile!==owner)return;await go('physical');if(profile===owner&&invList.some(x=>x.id===id))await selectInv4(id);}});}
 async function openTrash(){
  if(busy||offline7||!navigator.onLine||!manager())return;
  const owner=profile;if(!owner)return;const root=openDialog('Papelera operativa');
  root.append(button('Papelera de catálogos',()=>openCatalog('aviso',true)),create('p','Los folios y las tarjetas consumidas se liberan únicamente al eliminar definitivamente la venta. El servidor verifica dependencias y permisos.'));
  const section=create('div');root.append(section);
  try{
   await verifyAction();const rows=await leerPapelera('marc_papelera_operativa_2113',{},'tipo');
   if(profile!==owner||!section.isConnected)return;
   if(!rows.length)section.append(create('p','Sin elementos retirados.'));
   for(const type of ['registro','incidencia','tarjeta','inventario','fila']){
    const data=rows.filter(r=>r.tipo===type);if(!data.length)continue;
    const panel=create('section');section.append(create('h3',type),panel);
    const nodes=data.map(r=>{const line=create('div',r.etiqueta+' · '+new Date(r.fecha).toLocaleString('es-MX'),'toolbar');panel.append(line);return line;});
    const all=data.map(r=>({data:r,label:r.etiqueta}));
    mount({key:'trash2113-'+type,type,root:panel,all,visible:all,nodes,forced:'definitiva',filter:'papelera',refresh:async()=>{if(profile===owner){await go(active);if(profile===owner)await openTrash();}}});
   }
  }catch(e){if(section.isConnected)section.textContent=fail(e);}
 }
 const catalogNames={usuario:'Usuarios',sucursal:'Sucursales',aviso:'Avisos y comunicados',taller:'Talleres',enlace:'Enlaces rápidos',pregunta:'Banco de preguntas',equivalencia:'Equivalencias de módulos',alias:'Equivalencias de importación',meta:'Metas registradas'};
 async function openCatalog(initial='aviso',trash=false){
  if(busy||offline7||!navigator.onLine||!manager())return;
  const owner=profile;if(!owner)return;const root=openDialog('Gestión de eliminaciones · catálogos');const controls=create('div',null,'toolbar'),type=create('select'),state=create('select'),search=create('input');search.type='search';search.placeholder='Buscar registro';search.setAttribute('aria-label','Buscar registro');type.setAttribute('aria-label','Sección');state.setAttribute('aria-label','Estado');
  for(const [k,label] of Object.entries(catalogNames)){if(owner.rol!=='administrador'&&!['aviso','meta'].includes(k))continue;const o=create('option',label);o.value=k;type.append(o);}type.value=initial;if(!type.value)type.selectedIndex=0;
  for(const [k,label] of [['activos','Registros del catálogo'],['papelera','Papelera']]){const o=create('option',label);o.value=k;state.append(o);}state.value=trash?'papelera':'activos';
  const list=create('div'),status=create('p'),pager=create('div',null,'toolbar');root.append(create('p','Se excluyen estadísticas y bitácoras. Las dependencias y permisos se validan antes de aplicar cualquier eliminación.'),controls,status,list,pager);controls.append(type,state,search);let rows=[],seq=0,page=0,loading=false;
  async function load(){const n=++seq,requestedType=type.value,requestedState=state.value;loading=true;rows=[];list.replaceChildren();pager.replaceChildren();status.textContent='Consultando…';try{await verifyAction();const result=await leerPapelera('marc_catalogo_eliminacion_listar_2113',{p_tipo:requestedType,p_papelera:requestedState==='papelera'},'id');if(profile!==owner||n!==seq||!list.isConnected||type.value!==requestedType||state.value!==requestedState)return;rows=result;page=0;loading=false;status.textContent='';draw();}catch(e){if(profile===owner&&n===seq&&list.isConnected){loading=false;status.textContent=fail(e);}}}
  function draw(){if(loading)return;list.replaceChildren();pager.replaceChildren();const q=search.value.trim().toLocaleLowerCase('es-MX');const filtered=rows.filter(r=>String(r.etiqueta??'').toLocaleLowerCase('es-MX').includes(q));const max=Math.max(0,Math.ceil(filtered.length/50)-1);page=Math.min(max,Math.max(0,page));const visible=filtered.slice(page*50,page*50+50);if(!visible.length){list.append(create('p','Sin registros con estos filtros.'));return;}const nodes=visible.map(r=>{const node=create('div',null,'toolbar');node.append(create('span',r.etiqueta??r.id));list.append(node);return node;});const wrap=data=>({data,label:data.etiqueta});mount({key:'catalog2113-'+type.value,type:type.value,root:list,all:filtered.map(wrap),visible:visible.map(wrap),nodes,filter:JSON.stringify([type.value,state.value,q]),forced:state.value==='papelera'?'definitiva':'papelera',refresh:load});const prev=button('Anterior',()=>{page--;draw();}),next=button('Siguiente',()=>{page++;draw();});prev.disabled=page===0;next.disabled=page>=max;pager.append(create('span',`${filtered.length} resultados · Página ${page+1} de ${max+1}`),prev,next);}
  type.onchange=state.onchange=()=>{search.value='';load();};search.oninput=()=>{page=0;draw();};await load();
 }
 function openFiltered({key,type,rows,refresh,filter='',revisionOverride=false,labelOf=x=>x.etiqueta??x.folio??x.codigo_completo??x.nombre_archivo??x.id}){
  if(busy||offline7||!navigator.onLine||!manager())return;
  if(rows.length>2000){msg('appMsg','Reduce los filtros a un máximo de 2000 registros por operación.',true);return;}
  const owner=profile,root=openDialog('Eliminar resultados filtrados');
  root.append(create('p',`${rows.length} resultados obtenidos con los filtros actuales. Selecciona activos o elementos de Papelera por separado.`));
  const state=create('select');state.setAttribute('aria-label','Estado de eliminación');
  for(const [v,t] of [['papelera','Activos · enviar a Papelera'],['definitiva','Papelera · eliminar definitivamente']]){const o=create('option',t);o.value=v;state.append(o);}
  const list=create('div'),pager=create('div',null,'toolbar');root.append(state,list,pager);let page=0;
  const wrapped=rows.map(data=>({data,label:labelOf(data)}));
  const groups={papelera:wrapped.filter(x=>descriptor(type,x.data).accion==='papelera'),definitiva:wrapped.filter(x=>descriptor(type,x.data).accion==='definitiva')};if(!groups.papelera.length&&groups.definitiva.length)state.value='definitiva';
  function draw(){if(profile!==owner||!list.isConnected)return;list.replaceChildren();pager.replaceChildren();const group=groups[state.value];const pages=Math.max(1,Math.ceil(group.length/50));page=Math.min(Math.max(page,0),pages-1);const visible=group.slice(page*50,page*50+50);if(!visible.length){list.append(create('p','Sin elementos en este estado.'));return;}const nodes=visible.map(x=>{const row=create('div',null,'toolbar');row.append(create('span',x.label));list.append(row);return row;});mount({key:'filtered-'+key,type,root:list,all:group,visible,nodes,filter:filter+'|'+state.value,forced:state.value,revisionOverride,refresh:async()=>{closeOp(true);await refresh();}});const prev=button('Anterior',()=>{page--;draw();}),next=button('Siguiente',()=>{page++;draw();});prev.disabled=page===0;next.disabled=page>=pages-1;pager.append(create('span',`${group.length} resultados · Página ${page+1} de ${pages}`),prev,next);}
  state.onchange=()=>{page=0;draw();};draw();
 }
 async function batch(type,rows,action,refresh){return confirmDelete(type,rows.map(x=>descriptor(type,x,x.etiqueta??x.nombre??x.texto??x.config?.title??x.config?.name??x.question?.text,action)),refresh);}
 async function single(type,data,label,refresh=null,forced){const owner=profile,view=active;return confirmDelete(type,[descriptor(type,data,label,forced)],refresh|| (async()=>{if(profile===owner){closeRow945();closeOp(true);await go(view);}}));}
 window.MarcEliminacion2113={single,batch,openCatalog,mountTable,mountPhysical,mount,confirmDelete,openTrash,openFiltered,reset:()=>{operationGeneration++;states.clear();document.querySelectorAll('.marc-del-dialog').forEach(d=>{try{d.close()}catch{}d.remove();});pending=false;}};
})();
