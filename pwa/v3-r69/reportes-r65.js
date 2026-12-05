/* MARC r65 — Reportes operativos sobre metas efectivas R6. Sin escrituras. */
(function(root){'use strict';
const M=typeof module==='object'&&module.exports?require('./coord-motor35.js'):root.MarcMed;
const numeric=v=>typeof v==='number'&&Number.isFinite(v);
const sumKnown=xs=>xs.length&&xs.every(numeric)?xs.reduce((a,b)=>a+b,0):null;
const fmt=v=>numeric(v)?v.toLocaleString('es-MX',{maximumFractionDigits:2}):'Sin meta';
const pct=v=>numeric(v)?fmt(v)+'%':'No disponible';
const ratio=(a,b)=>numeric(a)&&numeric(b)&&b>0?a/b*100:null;
const roles={global:'administrador',branch:'supervisor',person:'promotor'};
const same=(r,s)=>s.kind==='global'||s.kind==='branch'&&r.sucursal_id===s.id||s.kind==='person'&&r.promotor_id===s.id;
const weekOf=M.monday;
function roleFor(d,s){return s.kind==='person'&&d.people.find(p=>p.id===s.id)?.own?'supervisor':roles[s.kind];}
function prepare(d,referenceWeek,events,rosters){if(!d?.profile||!['administrador','supervisor','promotor'].includes(d.profile.rol)||!['rows','people','branches','goals','schemes'].every(k=>Array.isArray(d[k])))throw Error('Respuesta incompleta de objetivos R6.');return {...d,rows:d.rows.filter(r=>!r.eliminado_en),schemes:d.schemes.filter(s=>s.state==='published'),referenceWeek,events:Array.isArray(events)?events:[],eventsUnavailable65:!Array.isArray(events),rosters:Array.isArray(rosters)?rosters:[]};}
async function read(call,from,to,owner,referenceWeek){
 if(!owner?.id||!['administrador','supervisor','promotor'].includes(owner.rol))throw Error('Perfil no autorizado.');
 if(!/^\d{4}-\d{2}-\d{2}$/.test(from)||!/^\d{4}-\d{2}-\d{2}$/.test(to)||from>to)throw Error('Periodo inválido.');
 const start=M.monday(from),end=M.day(M.monday(to),6);let snapshot=null;
 // Intervalos completos de semanas. Evita límites de 366 días del RPC y conserva evidencia de pertenencia.
 for(let a=start;a<=end;){const b=M.day(a,349)<end?M.day(a,349):end;const x=await call('marc_med_r6_read',{p_from:a,p_to:b});if(x?.profile?.id!==owner.id||x.profile.rol!==owner.rol||!['rows','people','branches','goals','schemes'].every(k=>Array.isArray(x[k])))throw Error('Consulta R6 no autorizada o incompleta.');if(!snapshot)snapshot={...x,rows:[...x.rows],goals:[...x.goals]};else{snapshot.rows.push(...x.rows);snapshot.goals.push(...x.goals);}if(snapshot.rows.length>50000)throw Error('La consulta supera 50 000 registros. Reduce el periodo.');a=M.day(b,1);}
 if(new Set(snapshot.rows.map(r=>r.id)).size!==snapshot.rows.length)throw Error('Consulta R6 duplicada. Actualiza los reportes.');
 const optional=async(name)=>{try{return await call(name,{p_action:'state',p_payload:{}})}catch{return null}};
 const [r4,r5]=await Promise.all([optional('marc_med_r6_r4'),optional('marc_med_r6_r5')]);
 return prepare(snapshot,referenceWeek,r4?.events,r5?.rosters);
}
function weeklyGoal(data,scope,w){const g=M.goalFor(data,scope,w);if(!data.eventsUnavailable65||scope.kind==='person')return g; // Si falla el historial, un ajuste explícito sigue siendo válido.
 const explicit=data.goals.find(x=>x.kind===scope.kind&&x.entity===scope.id&&x.week===w);return Object.fromEntries(['ventas','registros'].map(k=>[k,explicit?.[k]??null]));}
function visible(config,role,screen='control'){return config.visibility?.[role]?.[screen]||[];}
function intersect(pieces,role,screen){const valid=pieces.filter(p=>p.v);return valid.length?visible(valid[0].v.config,role,screen).filter(k=>valid.every(p=>visible(p.v.config,role,screen).includes(k))):[];}
function summarize(data,scope,from,to,{role=roleFor(data,scope),screen='control',visibilityRole=role,select=null,omitGoals=false,omitRotation=false}={}){
 const parts=[],schemes=[...data.schemes].sort((a,b)=>b.effective.localeCompare(a.effective));for(let a=from;a<=to;){const b=M.day(M.monday(a),6)<to?M.day(M.monday(a),6):to;const week=M.monday(a),last=M.day(week,6);const snapshot={...data,rows:data.rows.filter(r=>r.fecha>=week&&r.fecha<=last)};const full=omitGoals?{ventas:null,registros:null}:weeklyGoal(snapshot,scope,week);
 // Do not fail the entire historical comparison when an old date has no published scheme.
 let start=a;while(start<=b){const v=schemes.find(s=>s.effective<=start)||null;let end=start;while(end<b&&(schemes.find(s=>s.effective<=M.day(end,1))?.id??null)===(v?.id??null))end=M.day(end,1);
 if(!v){const rows=snapshot.rows.filter(r=>r.fecha>=start&&r.fecha<=end&&same(r,scope)&&(!select||select(r)));parts.push({v:null,w:week,from:start,to:end,rows,goals:start===week&&end===last?full:{ventas:null,registros:null},full,result:null,rot:null,scope});}
 else{const calc=M.calculate(snapshot,scope,start,end,role);for(const p of calc.pieces){const c=p.v.config,f=c.proration==='calendar'?M.days(p.from,p.to).length/7:M.days(p.from,p.to).filter(d=>c.workdays.includes(new Date(d+'T12:00:00Z').getUTCDay())).length/c.workdays.length;const goals=Object.fromEntries(['ventas','registros'].map(k=>[k,full[k]==null?null:full[k]*f]));const rows=select?p.rows.filter(select):p.rows;const rot=omitRotation?null:M.rotation(data,scope,p.from,p.to);parts.push({...p,rows,goals,full,result:M.evaluate(rows,c,role,goals,1,rot),rot,scope});}}start=M.day(end,1);}a=M.day(b,1);}
 const rot=omitRotation?null:M.rotation(data,scope,from,to);return aggregate(parts,role,screen,rot,null,visibilityRole);
}
function aggregate(parts,role,screen='control',rot=null,override=null,visibilityRole=role){
 const rows=parts.flatMap(p=>p.rows.map(r=>p.v?M.normalize(r,p.v.config):{...r,venta:null,potencial:null})),sales=rows.filter(r=>r.venta),versions=[...new Set(parts.map(p=>p.v?.id??null))],unknown=rows.some(r=>r.venta===null);const goals=override||Object.fromEntries(['ventas','registros'].map(k=>[k,sumKnown(parts.map(p=>p.goals[k]))]));
 const total=versions.length===1&&versions[0]!==null?M.evaluate(parts.flatMap(p=>p.rows),parts[0].v.config,role,goals,1,rot):null;
 const quantities={registros:rows.length,ventas:unknown?null:sales.length};const counts={tr:rows.length,sales:quantities.ventas,regular:unknown?null:sales.filter(r=>r.tipo==='Regular').length,guaranteed:unknown?null:sales.filter(r=>r.tipo==='Garantizada').length,dental:unknown?null:sales.filter(r=>r.dental).length,cero:unknown?null:sales.filter(r=>r.cero).length,app:unknown?null:sales.filter(r=>r.app).length,dynamic:unknown?null:sales.filter(r=>r.dinamica).length,excluded:unknown?null:rows.filter(r=>r.potencial&&r.bloqueada).length};
 const fulls=new Map();for(const p of parts){const k=[p.scope.kind,p.scope.id,p.w].join('|');if(!fulls.has(k))fulls.set(k,p.full);}
 const full=Object.fromEntries(['ventas','registros'].map(k=>[k,sumKnown([...fulls.values()].map(p=>p[k]))]));return {parts,role,visible:intersect(parts,visibilityRole,screen),rows,sales,versions,total,goals,full,quantities,counts};
}
function metricLines(s){const lines=[];for(const id of s.visible){if(['registros','ventas','regular','garantizada'].includes(id))continue;const m=s.total?.[id];const fallback=s.parts.find(p=>p.result?.[id])?.result?.[id];if(!m){lines.push(`${fallback?.name||id}: No disponible (sin esquema único)`);continue;}
 const value=pct(m.actual),fraction=m.d!=null?` (${fmt(m.n)}/${fmt(m.d)})`:'',target=m.target==null?'':` · objetivo ${pct(m.target)}`,reach=m.commercial==null?'':` · alcance ${pct(m.commercial)}`;lines.push(`${m.name}: ${value}${fraction}${target}${reach}`);}
 return lines;
}
function quantity(label,n,target){return `${label}: ${numeric(n)?fmt(n):'No disponible'} de ${fmt(target)} (alcance: ${pct(ratio(n,target))})`;}
// r66: formato breve histórico del portapapeles; conserva las mediciones R6.
function accumulated(c,d,w,human){
 const number=v=>numeric(v)?fmt(v):'—';
 const percent=v=>numeric(v)?v.toLocaleString('es-MX',{maximumFractionDigits:1})+'%':'—';
 const roundedRatio=(n,den)=>numeric(n)&&numeric(den)?(den>0?Math.round(n/den*100)+'%':n===0?'0%':'—'):'—';
 const required=m=>numeric(m?.d)&&numeric(m?.target)?Math.ceil(m.d*m.target/100):null;
 const block=(label,s,weekly)=>{
  const a=s.counts, m=s.total, dental=m?.dental, cero=m?.cero;
  const lines=[label,'',`*Fecha*: ${human(c.today)}`,`*Ventas*: ${number(a.sales)}${weekly?' de '+number(s.full.ventas):''}`,`*Calidad*: ${percent(m?.quality?.actual)}`,''];
  const add=(id,name,value,den=null,rate=null)=>{if(!s.visible.includes(id))return;lines.push(`${name}: ${number(value)}${weekly&&id!=='dinamica'?' de '+number(den)+' ('+rate+')':''}`);};
  add('regular','Regulares',a.regular,a.sales,roundedRatio(a.regular,a.sales));
  add('garantizada','Garantizadas',a.guaranteed,a.sales,roundedRatio(a.guaranteed,a.sales));
  const dentalN=dental?.n??a.dental,ceroN=cero?.n??a.cero, dentalGoal=required(dental),ceroGoal=required(cero);
  add('dental','Plan dental',dentalN,dentalGoal,roundedRatio(dentalN,dentalGoal));
  add('cero','Plan cero',ceroN,ceroGoal,roundedRatio(ceroN,cero?.d));
  add('dinamica','Dinámica',a.dynamic);
  return lines.join('\n');
 };
 return [`MÓDULO: *${c.b.nombre.toUpperCase()}*`,'',block('ACUMULADO DEL DÍA',d,false),'',block(`ACUMULADO DE LA SEMANA · ${human(c.start)} al ${human(c.end)}`,w,true)].join('\n');
}
// Jefatura conserva el universo exacto del RPC filtrado (incluye atribución histórica).
// Las filas de producción se cruzan por ID con R6; nunca se mezclan metas antiguas.
function jefSnapshot(report,raw,details,from,to){
 const byId=new Map(raw.rows.map(r=>[r.id,r])),selected=[];
 if(details.length!==Number(report.total)||new Set(details.map(r=>r.id)).size!==details.length)throw Error('El conjunto filtrado cambió. Actualiza Jefatura.');
 for(const x of details){const r=byId.get(x.id);if(!r||r.fecha!==x.fecha||r.sucursal_id!==x.sucursal_id||r.promotor_id!==x.promotor_id)throw Error('El registro cambió entre las consultas. Actualiza Jefatura.');selected.push({...r,supervisor_id:x.supervisor_id||null});}
 const configs=raw.schemes.slice().sort((a,b)=>b.effective.localeCompare(a.effective));
 const checked=new Map();const rows=selected.map(r=>{const v=configs.find(s=>s.effective<=r.fecha);if(!v)return {...r,venta:null,potencial:null,r65first:null};if(!checked.has(v.id))checked.set(v.id,M.validate(v.config));const c=checked.get(v.id),norm=M.normalize(r,c);const first=c.metrics.find(m=>m.id==='primera');const test=m=>m&&(!m.conditions.length||m.conditions[m.match==='any'?'some':'every'](z=>norm[z.field]===z.value));return {...norm,r65first:norm.venta&&!!test(first)};});
 function counts(rs){const sales=rs.filter(r=>r.venta),unknown=rs.some(r=>r.venta===null),n=x=>unknown?null:x;return {tr:rs.length,sales:n(sales.length),regular:n(sales.filter(r=>r.tipo==='Regular').length),guaranteed:n(sales.filter(r=>r.tipo==='Garantizada').length),dental:n(sales.filter(r=>r.dental).length),zero:n(sales.filter(r=>r.cero).length),first:n(sales.filter(r=>r.r65first).length),app:n(sales.filter(r=>r.app).length),dynamic:n(sales.filter(r=>r.dinamica).length),excluded:n(rs.filter(r=>r.potencial&&r.bloqueada).length)};}
 const byGroup=new Map(),byDay=new Map(),bySup=new Map();const add=(map,k,r)=>{if(!map.has(k))map.set(k,[]);map.get(k).push(r)};
 for(const r of rows){add(byGroup,[r.sucursal_id,r.promotor_id,M.monday(r.fecha)].join('|'),r);add(byDay,r.fecha,r);add(bySup,[r.sucursal_id,r.supervisor_id||'__unknown'].join('|'),r);}
 const groups=(report.groups||[]).map(g=>({...g,...counts(byGroup.get([g.sucursal_id,g.promotor_id,g.week].join('|'))||[])}));
 if(groups.reduce((n,g)=>n+g.tr,0)!==rows.length)throw Error('Los grupos de Jefatura no coinciden con los registros filtrados. Actualiza.');
 const days=(report.days||[]).map(g=>({...g,...counts(byDay.get(g.fecha)||[])}));
 const sup=[...bySup.values()].map(rs=>({sucursal_id:rs[0].sucursal_id,supervisor:rs[0].supervisor_id||'__unknown',...counts(rs)}));
 return {...report,groups,days,supervisors:sup,r65:raw,r65Ids:rows.map(r=>r.id),r65From:from,r65To:to};
}
function jefGroups(data,f,individual=false){
 const d=data.r65;if(!d)throw Error('Consulta los objetivos R6 antes de generar Jefatura.');
 const people=individual||!!f.people?.length,blocked=!!f.supervisors?.length,validBranch=b=>!f.branches?.length||f.branches.includes(b),validPerson=p=>!f.people?.length||f.people.includes(p),ids=new Set(data.r65Ids),dir=new Map(d.people.map(p=>[p.id,p]));
 const allowedPerson=p=>validPerson(p.id)&&(!f.activity||(f.activity==='true')===!!p.activo)&&(f.historical||p.activo);
 const entries=new Map();const add=(b,p,w)=>{if(!validBranch(b)||p&&!validPerson(p))return;const k=[b,p||'',w].join('|');if(!entries.has(k))entries.set(k,{branch:b,person:p||'',week:w,legacy:[]});return entries.get(k);};
 for(const r of data.groups){const g=add(r.sucursal_id,people?r.promotor_id:'',r.week);if(g)g.legacy.push(r);}
 // Crear filas con meta pero sin producción. Los filtros de supervisor no se inventan atribuciones.
 for(let w=M.monday(data.r65From);w<=data.r65To;w=M.day(w,7)){
  const end=M.day(w,6),local={...d,rows:d.rows.filter(r=>r.fecha>=w&&r.fecha<=end)},mem=M.membership(local,w);
  if(blocked)continue;
  if(people){for(const m of mem){const p=dir.get(m.id);if(!p||!allowedPerson(p))continue;for(const b of m.branches)if(validBranch(b))add(b,m.id,w);}}
  else for(const b of d.branches){if(validBranch(b.id)&&(b.activa&&w===d.referenceWeek||d.goals.some(g=>g.week===w&&g.branch===b.id)||mem.some(m=>m.branches.includes(b.id))))add(b.id,'',w);}
 }
 const out=[];for(const g of entries.values()){
  const end=M.day(g.week,6),a=data.r65From>g.week?data.r65From:g.week,b=data.r65To<end?data.r65To:end;if(a>b)continue;
  const scope=g.person?{kind:'person',id:g.person}:{kind:'branch',id:g.branch};const role=roleFor(d,scope),local={...d,rows:d.rows.filter(r=>r.fecha>=g.week&&r.fecha<=end)};
  const memb=g.person?M.membership(local,g.week).find(x=>x.id===g.person):null;
  const omit=blocked||!!g.person&&(dir.get(g.person)?.own||!memb||memb.branches.length!==1||memb.branches[0]!==g.branch);
  const select=r=>ids.has(r.id)&&r.sucursal_id===g.branch;const calc=summarize(local,scope,a,b,{role,screen:'jefatura',select,omitGoals:omit,omitRotation:!!g.person||blocked});
  const elapsedEnd=b<data.r65Today?b:data.r65Today,elapsed=elapsedEnd<a?0:M.days(a,elapsedEnd).filter(day=>{const p=calc.parts.find(x=>day>=x.from&&day<=x.to);return p?.v&&(p.v.config.proration==='calendar'||p.v.config.workdays.includes(new Date(day+'T12:00:00Z').getUTCDay()));}).length;
  const days=calc.parts.reduce((n,p)=>n+M.days(p.from,p.to).filter(day=>p.v&&(p.v.config.proration==='calendar'||p.v.config.workdays.includes(new Date(day+'T12:00:00Z').getUTCDay()))).length,0);
  const pace=elapsedEnd<a?(calc.goals.ventas==null?null:0):summarize(local,scope,a,elapsedEnd,{role,screen:'jefatura',select,omitGoals:omit,omitRotation:true}).goals.ventas;
  const x=calc.counts,m=calc.total,target={dental:m?.dental?.target??null,cero:m?.cero?.target??null,first:m?.primera?.target??null,app:m?.app?.target??null,quality:m?.quality?.target??null,global:m?.global?.target??null};
  out.push({...g,parts:g.legacy,tr:x.tr,sales:x.sales,regular:x.regular,guaranteed:x.guaranteed,dental:m?.dental?.n??null,zero:m?.cero?.n??null,first:m?.primera?.n??null,app:m?.app?.n??null,dynamic:m?.dinamica?.n??null,excluded:x.excluded,incident:g.legacy.reduce((n,r)=>n+Number(r.incident||0),0),expedientes:g.legacy.reduce((n,r)=>n+Number(r.expedientes||0),0),goal:calc.full.ventas,partial:calc.goals.ventas,pace,days,elapsed,fullDays:calc.parts[0]?.v?.config.proration==='calendar'?7:calc.parts[0]?.v?.config.workdays.length,target,projection:elapsed>0&&numeric(x.sales)?x.sales/elapsed*days:null,r65Parts:calc.parts,r65Role:role});
 }
 // Si es la operación completa, la meta global manual prevalece sobre sumas de módulos.
 const allBranches=d.branches.filter(x=>f.historical||x.activa).every(x=>validBranch(x.id));const omittedBranch=d.rows.some(r=>r.fecha>=data.r65From&&r.fecha<=data.r65To&&!validBranch(r.sucursal_id));
 if(!people&&!blocked&&allBranches&&!omittedBranch){const scope={kind:'global',id:'*'},a=data.r65From,b=data.r65To;const all=summarize(d,scope,a,b,{screen:'jefatura',select:r=>ids.has(r.id)});const e=b<data.r65Today?b:data.r65Today;const pace=e<a?(all.goals.ventas==null?null:0):summarize(d,scope,a,e,{screen:'jefatura',select:r=>ids.has(r.id),omitRotation:true}).goals.ventas;out.r65Global={all,pace};}
 return out;
}
function jefConsolidate(groups){
 const global=groups.r65Global,parts=groups.flatMap(g=>g.r65Parts||[]),branches=new Set(groups.map(g=>g.branch)),persons=new Set(groups.map(g=>g.person));const role=global?'administrador':persons.size===1&&!persons.has('')?(groups[0]?.r65Role||'promotor'):branches.size===1&&persons.has('')?'supervisor':'administrador';
 const rota=branches.size===1&&persons.has('')&&parts.length&&parts.every(p=>p.rot!=null)?{staff:parts.reduce((n,p)=>n+p.rot.staff,0),leavers:parts.reduce((n,p)=>n+p.rot.leavers,0)}:null;const agg=global?.all||aggregate(parts,role,'jefatura',rota,null,'administrador');const x=agg.counts,m=agg.total,meta=agg.goals.ventas,full=agg.full.ventas,pace=global?global.pace:sumKnown(groups.map(g=>g.pace));
 const coverage=groups.length?groups.filter(g=>g.partial!=null).length/groups.length*100:null;return {tr:x.tr,sales:x.sales,regular:x.regular,guaranteed:x.guaranteed,dental:m?.dental?.n??null,zero:m?.cero?.n??null,first:m?.primera?.n??null,app:m?.app?.n??null,dynamic:m?.dinamica?.n??null,excluded:x.excluded,incident:groups.reduce((n,g)=>n+g.incident,0),expedientes:groups.reduce((n,g)=>n+g.expedientes,0),meta,full,pace,coveredSales:x.sales,coverage,fulfill:ratio(x.sales,meta),q:m?.quality?.actual??null,global:m?.global?.actual??null,projection:sumKnown(groups.map(g=>g.projection)),r65Visible:agg.visible,r65Metrics:m};
}
const api={read,prepare,summarize,aggregate,weeklyGoal,roleFor,visible,fmt,pct,ratio,quantity,accumulated,metricLines,sumKnown,numeric,same,jefSnapshot,jefGroups,jefConsolidate};if(typeof module==='object'&&module.exports)module.exports=api;else root.MarcReportes65=api;
})(typeof globalThis!=='undefined'?globalThis:this);
