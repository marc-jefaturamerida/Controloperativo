'''Prueba de integración Chromium con respuestas simuladas de Edge; no usa producción.
Ejecutar: python tools/test-reader-r13.py RUTA_A_RECURSOS_PRIVADOS/V3-r11/promotor
Requiere playwright y Chromium. No incluir los documentos en el repositorio público.'''
import asyncio, sys, json, re
from pathlib import Path
from playwright.async_api import async_playwright
root=Path(__file__).resolve().parent.parent
private=Path(sys.argv[1]); img=(private/'001.jpg').read_bytes(); m=json.loads((private/'manifest.json').read_text())
css='\n'.join(re.findall(r'<style>(.*?)</style>',(root/'index.html').read_text().split('</head>')[0],re.S))
fixture='''<!doctype html><html><head><meta name="viewport" content="width=device-width, initial-scale=1"><style>'''+css+'''</style></head><body><div id="opDialog" class="op-overlay" hidden><section class="op-modal"><div class="toolbar"><h2 id="opTitle"></h2><button id="opClose">Cerrar</button></div><div id="opBody"></div><p id="opNote"></p></section></div><script>
const $=x=>document.getElementById(x), el=(tag,text)=>{const e=document.createElement(tag);if(text!==undefined)e.textContent=text;return e;}, actionButton=(text,fn)=>{const b=el('button',text);b.className='btn';b.type='button';b.onclick=fn;return b;};
const saved=new Map();Object.defineProperty(window,'localStorage',{configurable:true,value:{getItem:k=>saved.get(k)??null,setItem:(k,v)=>saved.set(k,String(v))}});let profile={id:'test',rol:'promotor',sucursal_id:'demo',activo:true}, busy=false,offline7=false;const URL_SUPABASE='https://mock.test',KEY_SUPABASE='test';const db={auth:{getSession:async()=>({data:{session:{user:{id:'test'},access_token:'fake'}}})}};
function closeOp(){window.MarcManualesR12?.cleanup();$('opDialog').hidden=true;$('opBody').replaceChildren()};function openDialog(t){closeOp();$('opDialog').hidden=false;$('opTitle').textContent=t;return $('opBody')};function openHelp944(){const root=openDialog('Ayuda');root.append(el('p','Ayuda rápida'));window.MarcManualesR12.mount(root)};$('opClose').onclick=closeOp;
</script><script>'''+(root/'manuales-r13.js').read_text()+'''</script><script>openHelp944()</script></body></html>'''
async def run():
 async with async_playwright() as p:
  browser=await p.chromium.launch(executable_path='/usr/bin/chromium',headless=True,args=['--no-sandbox']);page=await browser.new_page(viewport={'width':390,'height':844},has_touch=True);errors=[];page.set_default_timeout(5000);page.on('pageerror',lambda e:errors.append(str(e)));calls=[];denied=False;inflight=0;peak=0
  async def route(r):
   nonlocal inflight,peak
   headers={'Access-Control-Allow-Origin':'*','Cache-Control':'no-store'}
   if r.request.method=='OPTIONS':return await r.fulfill(status=204,headers={**headers,'Access-Control-Allow-Methods':'POST, OPTIONS','Access-Control-Allow-Headers':'authorization, apikey, content-type'})
   b=r.request.post_data_json;calls.append(b);a=b['action']
   if denied:return await r.fulfill(status=403,headers=headers,json={'error':'Acceso denegado'})
   if a=='catalog':return await r.fulfill(headers=headers,json={'manuals':[{'role':'promotor','title':'Manual de promotores','count':18,'version':'V3-r11'}]})
   if a=='index':return await r.fulfill(headers=headers,json={'index':m['index'],'count':18,'links':[{'page':x['page'],'links':x['links']} for x in m['pages']]})
   if a=='search':return await r.fulfill(headers=headers,json={'results':[{'page':6,'label':'Registrar una venta'}]})
   if a=='page':
    inflight+=1;peak=max(peak,inflight)
    try:
     await asyncio.sleep(.18);await r.fulfill(headers=headers,content_type='image/jpeg',body=img)
    except Exception: pass
    finally:inflight-=1
  await page.route('https://mock.test/**',route);await page.set_content(fixture)
  async def start():
   await page.get_by_role('button',name='Consultar manuales').click();await page.get_by_role('button',name='Consultar manual',exact=True).click()
  async def rendered(n): await page.wait_for_function(f'document.querySelector(\'.manual-r13-sheet[data-page="{n}"] canvas\')?.width===1224')
  await start();await rendered(1);print('render 1',flush=True);await page.wait_for_timeout(800)
  assert await page.locator('#opDialog').evaluate('(e)=>e.classList.contains("manual-r13-full")');assert peak<=2,peak
  before=sum(b.get('page')==2 for b in calls);assert before==1
  await page.get_by_role('button',name='Siguiente ›').click();await rendered(2);print('render 2',flush=True);assert sum(b.get('page')==2 for b in calls)==before
  await page.get_by_role('button',name='‹ Anterior').click();await rendered(1);assert sum(b.get('page')==1 for b in calls)==1
  await page.get_by_role('button',name='Siguiente ›').click();await rendered(2);await page.get_by_role('button',name='Ir a página 6',exact=True).click();await rendered(6);print('render 6',flush=True)
  await page.get_by_role('combobox',name='Modo de lectura').select_option('continuous');await rendered(6);await page.wait_for_timeout(400);assert await page.locator('.manual-r13-sheet').count()==18
  assert await page.locator('canvas').evaluate_all('(es)=>es.filter(e=>e.width>0).length')<=5
  await page.locator('.manual-r13-viewport').evaluate('(e)=>{e.scrollTop=e.querySelector(\'[data-page="8"]\').offsetTop}');await rendered(8);print('render 8',flush=True);await page.wait_for_timeout(350);print(await page.locator('.manual-r13-viewport').evaluate("e=>({top:e.scrollTop,height:e.clientHeight,scrollHeight:e.scrollHeight,width:e.clientWidth,num:document.querySelector('input[type=number]').value,rects:[...e.children].slice(5,10).map(c=>[c.dataset.page,c.offsetTop,c.offsetHeight])})"));await page.wait_for_function("document.querySelector('input[type=number]').value==='8'")
  await page.get_by_role('searchbox').fill('venta');await page.get_by_role('button',name='Buscar',exact=True).click();await page.get_by_role('button',name='Pág. 6 · Registrar una venta').click();await rendered(6);print('render 6',flush=True)
  await page.get_by_role('button',name='+ Zoom').click();assert await page.locator('.manual-r13-sheet').first.evaluate('(e)=>e.style.width')=='125%'
  await page.get_by_role('button',name='Ajustar al ancho').click();await page.get_by_role('combobox',name='Modo de lectura').select_option('single');await rendered(6)
  await page.locator('.manual-r13-viewport').evaluate('''e=>{const t=(x,i)=>new Touch({clientX:x,clientY:200,identifier:i,target:e});e.dispatchEvent(new TouchEvent('touchstart',{touches:[t(100,1),t(200,2)],bubbles:true}));e.dispatchEvent(new TouchEvent('touchmove',{touches:[t(70,1),t(230,2)],bubbles:true,cancelable:true}));e.dispatchEvent(new TouchEvent('touchend',{touches:[],bubbles:true}));}''');assert await page.locator('.manual-r13-sheet').first.evaluate('(e)=>e.style.width')=='160%'
  await page.get_by_role('button',name='Ajustar al ancho').click();await page.get_by_role('button',name='Ver página completa').click();await page.get_by_role('button',name='Ajustar al ancho').click();print('render 6',flush=True)
  # Simular gesto lateral con eventos de toque.
  await page.locator('.manual-r13-viewport').evaluate('''e=>{let t={clientX:320,clientY:200};e.dispatchEvent(new TouchEvent('touchstart',{touches:[new Touch({...t,identifier:1,target:e})],bubbles:true}));e.dispatchEvent(new TouchEvent('touchend',{changedTouches:[new Touch({clientX:120,clientY:205,identifier:1,target:e})],bubbles:true}));}''');await rendered(7);print('render 7',flush=True)
  await page.get_by_role('button',name='Ocultar controles').click();assert not await page.get_by_role('searchbox').is_visible();await page.get_by_role('button',name='Mostrar controles').click();assert await page.get_by_role('searchbox').is_visible()
  await page.get_by_role('button',name='Salir de pantalla completa').click();assert not await page.locator('#opDialog').evaluate('(e)=>e.classList.contains("manual-r13-full")');await page.get_by_role('button',name='Pantalla completa',exact=True).click();assert await page.locator('#opDialog').evaluate('(e)=>e.classList.contains("manual-r13-full")')
  await page.get_by_role('button',name='‹ Manuales').click();await page.get_by_role('button',name='Consultar manual',exact=True).click();await rendered(7)
  assert await page.evaluate("localStorage.getItem('marc-manual-r13:V3-r11:test:promotor')")=='7'
  await page.set_viewport_size({'width':1366,'height':768});await page.get_by_role('button',name='Ver página completa').click();assert await page.locator('.manual-r13-viewport').evaluate('(e)=>e.clientHeight>300 && e.clientHeight<768');await page.set_viewport_size({'width':390,'height':844});await page.get_by_role('button',name='Ajustar al ancho').click();print('render 7',flush=True)
  # La vista se borra al ocultar y se reautoriza al regresar.
  await page.evaluate("Object.defineProperty(document,'hidden',{configurable:true,get:()=>true});document.dispatchEvent(new Event('visibilitychange'))");assert await page.locator('canvas').evaluate_all('(es)=>es.every(e=>e.width===0)')
  await page.evaluate("Object.defineProperty(document,'hidden',{configurable:true,get:()=>false});document.dispatchEvent(new Event('visibilitychange'))");await rendered(7);print('render 7',flush=True)
  denied=True;await page.get_by_role('button',name='Recargar página').click();await page.get_by_text('Tu sesión o tus permisos ya no autorizan esta consulta.').wait_for();assert await page.locator('canvas').count()==0;await page.get_by_role('button',name='Volver a Ayuda').click();assert await page.get_by_text('Ayuda rápida').is_visible();assert not errors,errors
  print('OK Chromium: precarga, sin nuevas descargas al navegar por páginas precargadas, límite 2, ambos modos, scroll, enlaces, búsqueda, zoom, gesto lateral, controles, pantalla completa, última página, ocultación y rechazo 403.');await browser.close()
asyncio.run(run())
