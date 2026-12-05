/* MARC V4.1 — Fechas civiles ISO, sin desplazamientos UTC por zona horaria. */
'use strict';
(function(root){
 const add=(d,n)=>{const t=new Date(d+'T12:00:00Z');t.setUTCDate(t.getUTCDate()+n);return t.toISOString().slice(0,10)};
 const monday=d=>add(d,-(new Date(d+'T12:00:00Z').getUTCDay()+6)%7);
 const days=(a,b)=>Math.round((Date.parse(b)-Date.parse(a))/86400000)+1;
 const valid=d=>typeof d==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(d)&&Number.isFinite(Date.parse(d))&&new Date(d+'T12:00:00Z').toISOString().slice(0,10)===d;
 const pair=(a,b)=>valid(a)&&valid(b)&&a<=b?[a,b]:null;
 const monthShift=(d,n)=>{const y=+d.slice(0,4),m=+d.slice(5,7)-1,t=new Date(Date.UTC(y,m+n,1)),last=new Date(Date.UTC(t.getUTCFullYear(),t.getUTCMonth()+1,0)).getUTCDate();t.setUTCDate(Math.min(+d.slice(8,10),last));return t.toISOString().slice(0,10)};
 const periods=[['today','Hoy'],['yesterday','Ayer'],['week','Semana actual'],['lastweek','Semana vencida'],['closedweek','Semana a día vencido'],['selectedweek','Seleccionar semana'],['month','Mes actual'],['lastmonth','Mes vencido'],['last7','Últimos 7 días vencidos'],['last30','Últimos 30 días vencidos'],['custom','Rango personalizado'],['all','Histórico completo']];
 const comparisons=[['none','Sin comparación'],['equiv','Periodo anterior equivalente'],['week','Mismos días de la semana anterior'],['selectedweek','Semana seleccionada'],['month','Mismo periodo del mes anterior'],['year','Mismo periodo del año anterior'],['custom','Rango personalizado']];
 function range(p,now,from,to,min='0001-01-01'){const m=monday(now),y=add(now,-1),first=now.slice(0,7)+'-01';switch(p){case'today':return[now,now];case'yesterday':return[y,y];case'week':return[m,add(m,6)];case'lastweek':return[add(m,-7),add(m,-1)];case'closedweek':return y<m?[add(m,-7),y]:[m,y];case'selectedweek':return valid(from)?[monday(from),add(monday(from),6)]:null;case'month':return[first,add(monthShift(first,1),-1)];case'lastmonth':return[monthShift(first,-1),add(first,-1)];case'last7':return[add(now,-7),y];case'last30':return[add(now,-30),y];case'year':return[now.slice(0,4)+'-01-01',now.slice(0,4)+'-12-31'];case'all':return[min,now];case'custom':return pair(from,to);default:return null;}}
 function previous(p,r,now,from,to){if(!r||p==='none')return null;const[a,b]=r;const end=a<=now&&b>now?now:b;const span=days(a,end);switch(p){case'equiv':return[add(a,-span),add(a,-1)];case'week':return[add(a,-7),add(end,-7)];case'month':return[monthShift(a,-1),monthShift(end,-1)];case'year':return[monthShift(a,-12),monthShift(end,-12)];case'selectedweek':return range(p,now,from);case'custom':return pair(from,to);default:return null;}}
 const contains=(r,d)=>!!r&&d>=r[0]&&d<=r[1];
 const label=r=>r?r[0]+' — '+r[1]:'Periodo inválido';
 const delta=(a,b,rate=false)=>a==null||b==null?['—','—']:[a-b,rate?(a-b).toFixed(1)+' pp':b===0?'—':((a-b)/b*100).toFixed(1)+'%'];
 function metrics(rows){const sale=rows.filter(r=>r.es_venta&&r.incidencia_bloquea_2121!==true),regular=sale.filter(r=>r.tipo==='Regular');return {tr:rows.length,sales:sale.length,regular:regular.length,guaranteed:sale.filter(r=>r.tipo==='Garantizada').length,dental:sale.filter(r=>r.plan_dental).length,zero:regular.filter(r=>r.plan_cero).length,first:sale.filter(r=>r.plan_dental||r.plan_cero).length,app:sale.filter(r=>r.activacion_app).length,dynamic:sale.filter(r=>r.dinamica).length,incident:rows.filter(r=>r.incidencia).length,conversion:rows.length?100*sale.length/rows.length:null};}
 const defs=[['tr','Trámites'],['sales','Ventas'],['regular','Regulares'],['guaranteed','Garantizadas'],['conversion','Conversión',true],['dental','Plan Dental'],['zero','Plan Cero'],['first','Primera Compra'],['app','APP'],['dynamic','Dinámicas'],['incident','Incidencias']];
 const fmt=v=>v==null?'—':typeof v==='number'?v.toLocaleString('es-MX',{maximumFractionDigits:1}):String(v);
 function rows(a,b,ds=defs){return ds.map(([k,l,rate])=>{const av=a[k],bv=b[k],[d,v]=delta(av,bv,rate);return[l,fmt(av)+(rate&&av!=null?'%':''),fmt(bv)+(rate&&bv!=null?'%':''),fmt(d),v]})}
 root.MarcPeriodos41={add,monday,days,valid,pair,range,previous,contains,label,delta,periods,comparisons,metrics,defs,rows,fmt};
})(typeof window==='undefined'?globalThis:window);
