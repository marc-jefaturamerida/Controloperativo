// MARC V6: scheduled worker. Dedicated secret, never exposed to client.
import './motor.js';
const M=(globalThis as any).MarcMed;
const url=Deno.env.get('SUPABASE_URL')||'';
const service=Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')||'';
const secret=Deno.env.get('MARC_V6_CRON_SECRET')||'';
const rpc=async(action:string,payload:Record<string,unknown>={})=>{
 const res=await fetch(`${url}/rest/v1/rpc/marc_seg_v6_weekly_worker`,{method:'POST',headers:{apikey:service,Authorization:`Bearer ${service}`,'Content-Type':'application/json'},body:JSON.stringify({p_action:action,p_payload:payload})});
 if(!res.ok){const e=await res.json().catch(()=>({}));throw Error(String(e.message||`RPC ${res.status}`).slice(0,400))}return await res.json();
};
function same(a:string,b:string){const x=new TextEncoder().encode(a),y=new TextEncoder().encode(b);let n=x.length^y.length;for(let i=0;i<Math.max(x.length,y.length);i++)n|=(x[i]||0)^(y[i]||0);return n===0;}
Deno.serve(async(req:Request)=>{
 if(req.method!=='POST'||secret.length<32||!same(req.headers.get('x-marc-v6-secret')||'',secret))return new Response('No autorizado',{status:401});
 if(!url||!service||!M)return new Response('Configuración incompleta',{status:503});
 let done=0,failed=0;const start=Date.now();
 try{while(done+failed<8&&Date.now()-start<35000){const j=await rpc('claim');if(!j)break;const key={id:j.id,lease:j.lease};try{
 const data=await rpc('source',key);const from=j.week,to=M.day(from,6);const calc=M.calculate(data,{kind:'branch',id:j.branch},from,to,'supervisor');
 const rows=calc.pieces.flatMap((p:any)=>p.rows.map((r:any)=>M.normalize(r,p.v.config)));const valid=rows.filter((r:any)=>r.venta);const folios=new Map(data.folios.map((r:any)=>[r.id,r.folio]));
 const result={branch:j.branch,from,to,role:'supervisor',schemeVersions:calc.versions,segments:calc.pieces.map((p:any)=>({from:p.from,to:p.to,scheme:p.v.id,schemeName:p.v.name,goals:p.goals,metrics:p.result})),metrics:calc.total,warning:calc.total?null:'Cambio de esquema: consultar segmentos sin consolidar.',counts:{tramites:rows.length,ventas:valid.length,regulares:valid.filter((r:any)=>r.tipo==='Regular').length,garantizadas:valid.filter((r:any)=>r.tipo==='Garantizada').length,excluidas:rows.filter((r:any)=>r.potencial&&r.bloqueada).length},folios:rows.map((r:any)=>({folio:folios.get(r.id)||null,fecha:r.fecha,tipo:r.tipo,venta:r.venta,incidencia:r.bloqueada,cero:r.cero,dental:r.dental,app:r.app}))};
 await rpc('finish',{...key,snapshot:result});done++;
 }catch(e){failed++;try{await rpc('fail',{...key,error:e instanceof Error?e.message:'Error de generación'})}catch{/* lease expires; retry */}}}
 return Response.json({done,failed});}catch{return Response.json({error:'No fue posible procesar la cola'},{status:503});}
});
