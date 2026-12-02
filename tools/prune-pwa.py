#!/usr/bin/env python3
"""MARC: retención de 3 snapshots publicados. Solo archivos locales; no toca datos ni Git remoto."""
import argparse, base64, hashlib, json, re, subprocess, sys, zipfile
from pathlib import Path
from urllib.parse import quote
ROOT = Path(__file__).resolve().parent.parent
KEEP = 3

def require(ok, msg):
    if not ok: raise ValueError(msg)

def sha(p): return hashlib.sha256(p.read_bytes()).hexdigest()
def rel(p): return p.relative_to(ROOT).as_posix()
def safe_file(p):
    require(p.is_file() and not p.is_symlink() and p.resolve().is_relative_to(ROOT), f'Archivo no seguro o ausente: {p}')
    require(not any(a.is_symlink() for a in p.parents if a != ROOT and a.is_relative_to(ROOT)), f'Ruta simbólica: {p}')
    return p

def read_worker(p, n, bridge):
    t = safe_file(p).read_text(encoding='utf-8')
    require(re.search(r'const RELEASE\s*=\s*'+str(n)+r'\s*,\s*BRIDGE\s*=\s*'+str(bridge).lower()+r'\s*;', t), f'Identidad incorrecta: {p.name}')
    m = re.search(r'const FILES\s*=\s*(\{.*?\});', t, re.S)
    require(m, f'Sin inventario: {p.name}')
    d = json.loads(m[1]); require(isinstance(d,dict) and {'index.html','manifest.webmanifest','icon-192.png','icon-512.png','logo-marc.png'} <= d.keys(), f'Inventario incompleto: {p.name}')
    for k,v in d.items(): require(re.fullmatch(r'[A-Za-z0-9_.-]+',k) and k not in ('.','..') and re.fullmatch(r'[a-f0-9]{64}',v), f'Entrada inválida: {k}')
    return d

def inspect():
    release = json.loads(safe_file(ROOT/'pwa-release.json').read_text()); n=release['sequence']
    require(type(n)==int and n>=8 and release['version']==f'V3-r{n}' and release['worker']==f'sw-v3-r{n}.js','Manifiesto incoherente')
    pwa=ROOT/'pwa'; require(pwa.is_dir() and not pwa.is_symlink(),'Carpeta PWA inválida')
    dirs={}; workers={}
    for p in pwa.iterdir():
        m=re.fullmatch(r'v3-r([1-9]\d*)',p.name)
        if m:
            require(p.is_dir() and not p.is_symlink(),f'Snapshot inválido: {p}')
            dirs[int(m[1])]=p
    for p in ROOT.glob('sw-v3-r*.js'):
        m=re.fullmatch(r'sw-v3-r([1-9]\d*)\.js',p.name)
        if m: workers[int(m[1])]=safe_file(p)
    require(set(dirs)==set(workers),'Hay snapshots o workers sin pareja; revisar manualmente')
    require(n in dirs and max(dirs)==n,'La versión publicada no es la más reciente; no eliminar nada')
    kept=sorted(dirs,reverse=True)[:KEEP]; retired=sorted(set(dirs)-set(kept))
    candidates={}; protected={}
    for r in kept:
        d=read_worker(workers[r],r,False)
        require(set(x.name for x in dirs[r].iterdir())==set(d),f'Snapshot r{r} contiene archivos fuera de inventario')
        protected[rel(workers[r])]=sha(workers[r])
        for name,digest in d.items():
            f=safe_file(dirs[r]/name); require(sha(f)==digest,f'Hash incorrecto: {rel(f)}'); protected[rel(f)]=digest
            if r==n:
                f=safe_file(ROOT/name); require(sha(f)==digest,f'Raíz no coincide con r{n}: {name}'); protected[name]=digest
        html=(dirs[r]/'index.html').read_text(encoding='utf-8')
        require(re.search(r'<meta name="marc-release" content="'+str(r)+r'"\s*>',html),f'Meta de release incorrecta: r{r}')
        scripts=re.findall(r'<script src="pwa/v3-r(\d+)/([^"/]+)" integrity="sha256-([^"\s]+)"',html)
        require(scripts and len(scripts)==len(re.findall(r'<script src="pwa/',html)),f'Scripts sin SRI: r{r}')
        for v,k,h in scripts: require(int(v)==r and k in d and base64.b64encode(bytes.fromhex(d[k])).decode()==h,f'SRI incorrecta: r{r}/{k}')
    require(read_worker(ROOT/'sw.js',n,True)==read_worker(workers[n],n,False),'Worker puente no coincide con versión activa')
    protected['sw.js']=sha(ROOT/'sw.js'); protected['pwa-release.json']=sha(ROOT/'pwa-release.json')
    def add(p,reason):
        p=safe_file(p); candidates[rel(p)]={'path':rel(p),'bytes':p.stat().st_size,'sha256':sha(p),'reason':reason}
    for r in retired:
        d=read_worker(workers[r],r,False)
        require(set(x.name for x in dirs[r].iterdir())==set(d),f'Snapshot histórico r{r} contiene archivos fuera del inventario')
        for f in dirs[r].iterdir():
            require(f.is_file() and not f.is_symlink() and f.suffix.lower() not in {'.sql','.md','.txt','.pdf','.docx'},f'Contenido inesperado: {f}')
            require(sha(f)==d[f.name],f'Hash histórico incorrecto: {rel(f)}'); add(f,f'Snapshot histórico r{r}')
        add(workers[r],f'Worker histórico r{r}')
    # Solo duplicados raíz no documentales ni SQL. No recorrer módulos ni supabase.
    for p in ROOT.iterdir():
        m=re.fullmatch(r'(.+) \(\d+\)(\.(?:html|js|css|png|webmanifest|ts))',p.name,re.I)
        if not m or not p.is_file(): continue
        canonical=ROOT/(m[1]+m[2]);
        if canonical.is_file() and not p.is_symlink() and not canonical.is_symlink() and sha(p)==sha(canonical):
            add(p,f'Duplicado exacto de {canonical.name}'); protected[rel(canonical)]=sha(canonical)
    # Escaneo conservador de referencias literales en código activo y módulos conservados.
    sources=[]; historical=[]; pilots=[]
    for p in ROOT.rglob('*'):
        if not p.is_file() or '.git' in p.relative_to(ROOT).parts or rel(p) in candidates: continue
        if p.suffix.lower() not in {'.html','.js','.css','.ts','.json','.webmanifest','.mjs','.md','.txt','.sql','.py'}: continue
        parts=p.relative_to(ROOT).parts
        is_history=parts[0]=='tools' or p.suffix.lower() in {'.md','.txt','.sql'} or (len(parts)==1 and re.search(r' \(\d+\)\.',p.name))
        if p.name=='prune-pwa.py': continue
        t=p.read_text(encoding='utf-8',errors='replace')
        if len(parts)==1 and p.name=='sw.js' or re.fullmatch(r'sw-v3-r\d+\.js',p.name): continue
        for v in retired:
            if re.search(r'(?<![\w-])(?:pwa/v3-r'+str(v)+r'(?!\d)|sw-v3-r'+str(v)+r'\.js)',t):
                (historical if is_history else sources).append(f'{rel(p)} -> r{v}')
        for c in candidates.values():
            if '/' in c['path'] or c['reason'].startswith('Worker'): continue
            name=c['path'];
            if name in t or quote(name) in t: (historical if is_history else sources).append(f'{rel(p)} -> {name}')
        if parts[0] not in ('mediciones-piloto','talleres-piloto') and not is_history:
            for name in ('mediciones-piloto','talleres-piloto','mediciones-r6'):
                if name.lower() in t.lower(): pilots.append(f'{rel(p)} -> {name}')
    require(not sources,'Referencias activas a candidatos:\n'+'\n'.join(sorted(set(sources))))
    return {'policy':1,'release':n,'retain':kept,'retire':retired,'files':sorted(candidates.values(),key=lambda x:x['path']),'protected':dict(sorted(protected.items())),'historical_references':sorted(set(historical)),'pilot_mentions':sorted(set(pilots))}

def git(*args): return subprocess.check_output(['git','-C',str(ROOT),*args],text=True).strip()
def outside(p):
    p=Path(p).expanduser().resolve(); require(not p.is_relative_to(ROOT),'Guardar plan y respaldo fuera del repositorio'); return p

def main():
    parser=argparse.ArgumentParser(description=__doc__); sub=parser.add_subparsers(dest='cmd',required=True)
    sub.add_parser('verify'); plan=sub.add_parser('plan'); plan.add_argument('--output'); apply=sub.add_parser('apply'); apply.add_argument('--plan',required=True); apply.add_argument('--backup',required=True); apply.add_argument('--confirm',required=True)
    a=parser.parse_args(); result=inspect(); files=result['files']; print(f"Activa r{result['release']}; conservar {result['retain']}; retirar {result['retire']}; {len(files)} archivos; {sum(x['bytes'] for x in files):,} bytes")
    if a.cmd=='verify':
        require(not files,'Existen candidatos pendientes. Generar plan y confirmar antes de aplicar.'); print('OK: integridad y retención verificadas'); return
    if a.cmd=='plan':
        if a.output:
            dest=outside(a.output); require(not dest.exists(),'El plan ya existe; usar otro nombre'); dest.write_text(json.dumps(result,indent=2,ensure_ascii=False)+'\n',encoding='utf-8'); print('Plan:',dest)
        print('Simulación: no se modificaron archivos. Referencias históricas:',len(result['historical_references'])); return
    require(a.confirm=='DISPOSITIVOS-SINCRONIZADOS', 'Confirmación operativa requerida')
    require(Path(git('rev-parse','--show-toplevel')).resolve()==ROOT,'Usar un clon Git del repositorio')
    require(not git('status','--porcelain','--untracked-files=all'),'El clon tiene cambios; confirmar primero los archivos de mantenimiento')
    branch=git('branch','--show-current'); require(branch and branch not in ('main','master'),'Aplicar en una rama de revisión, nunca main/master')
    require(json.loads(outside(a.plan).read_text(encoding='utf-8'))==result,'Plan desactualizado; volver a simular')
    if not files: print('Sin cambios'); return
    tracked=set(subprocess.check_output(['git','-C',str(ROOT),'ls-files','-z']).decode().split('\0'))
    require(all(f['path'] in tracked for f in files),'Hay candidatos no rastreados por Git')
    backup=outside(a.backup); require(not backup.exists(),'El respaldo ya existe; usar otro nombre')
    with zipfile.ZipFile(backup,'x',compression=zipfile.ZIP_DEFLATED) as z:
        for f in files: z.write(ROOT/f['path'],f['path'])
        z.writestr('MARC_PRUNE_PLAN.json',json.dumps(result,indent=2,ensure_ascii=False))
    with zipfile.ZipFile(backup) as z:
        require(z.testzip() is None,'Respaldo ZIP corrupto')
        for f in files: require(hashlib.sha256(z.read(f['path'])).hexdigest()==f['sha256'],'Respaldo no coincide')
    require(inspect()==result,'Archivos cambiaron durante el respaldo; no eliminar')
    removed=[]
    try:
        for f in files:
            p=safe_file(ROOT/f['path']); require(sha(p)==f['sha256'],'Archivo cambió durante la limpieza'); p.unlink(); removed.append(f['path'])
        for r in result['retire']: (ROOT/'pwa'/f'v3-r{r}').rmdir()
        after=inspect(); require(not after['files'] and after['protected']==result['protected'],'Verificación posterior fallida')
    except Exception:
        with zipfile.ZipFile(backup) as z:
            for name in removed:
                p=ROOT/name; p.parent.mkdir(parents=True,exist_ok=True); p.write_bytes(z.read(name))
        raise
    print('OK: respaldo verificado, eliminaciones locales verificadas. Revisar git diff; no se realizó commit ni push.')
if __name__=='__main__':
    try: main()
    except (ValueError,OSError,KeyError,subprocess.CalledProcessError) as e: sys.exit(f'BLOQUEADO: {e}')
