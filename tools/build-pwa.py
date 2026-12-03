#!/usr/bin/env python3
"""Genera las huellas del paquete. Ejecutar desde cualquier directorio. No modifica Supabase."""
import argparse, base64, hashlib, json, re, subprocess, sys
from pathlib import Path
root=Path(__file__).resolve().parent.parent
parser=argparse.ArgumentParser();parser.add_argument('release',type=int);args=parser.parse_args();n=args.release
if n<8: parser.error("La versión debe ser >=8")
current=root/'pwa-release.json'
if current.exists() and n<=json.loads(current.read_text(encoding="utf-8"))['sequence']: parser.error("Usar una versión mayor que la publicada")
if (root/'pwa'/f'v3-r{n}').exists() or (root/f'sw-v3-r{n}.js').exists(): parser.error("La versión ya existe; no modificar snapshots inmutables")
p=root/'index.html';html=p.read_text(encoding="utf-8");html=re.sub(r'(<meta name="marc-release" content=")\d+("\s*>)',rf'\g<1>{n}\2',html)
html=re.sub(r'Control operativo · (?:V3-r\d+|V5\.11\.1 · Centro de mando|MARC V6 · r\d+)',f'Control operativo · MARC V6 · r{n}' if n>=44 else f'Control operativo · V3-r{n}',html)
files={'index.html','manifest.webmanifest','icon-192.png','icon-512.png','logo-marc.png'}
def script(m):
 name=m.group(1).split('?')[0];files.add(name);digest=base64.b64encode(hashlib.sha256((root/name).read_bytes()).digest()).decode();return f'<script src="pwa/v3-r{n}/{name}" integrity="sha256-{digest}">'
html=re.sub(r'<script src="(?:pwa/v3-r\d+/)?([^"/]+\.js(?:\?[^\"]*)?)"(?: integrity="[^"]*")?>',script,html)
for name in ['manifest.webmanifest','icon-192.png','icon-512.png','logo-marc.png']:
 html=re.sub(r'((?:src|href)=[\'"])'+re.escape(name)+r'(?:\?v=3-r\d+)?([\'"])',rf'\g<1>{name}?v=3-r{n}\2',html)
p.write_text(html,encoding="utf-8")
snapshot=root/'pwa'/f'v3-r{n}';snapshot.mkdir(parents=True,exist_ok=True)
for name in files:
 target=snapshot/name; data=(root/name).read_bytes()
 if target.exists() and target.read_bytes()!=data:raise SystemExit(f'Archivo inmutable modificado: {target}; incrementar versión.')
 target.write_bytes(data)
digests={name:hashlib.sha256((root/name).read_bytes()).hexdigest() for name in sorted(files)}
template=(root/'tools/sw-template.js.txt').read_text(encoding="utf-8")
for name,bridge in [(f'sw-v3-r{n}.js',False),('sw.js',True)]:
 content=template.replace('__RELEASE__',str(n)).replace('__BRIDGE__',str(bridge).lower()).replace('__FILES__',json.dumps(digests,indent=1))
 target=root/name
 # Nunca cambiar un worker inmutable publicado. Para un nuevo build, incrementar versión.
 if target.exists() and not bridge and target.read_text(encoding="utf-8")!=content:raise SystemExit(f'{name} ya existe con otro contenido; usar una versión nueva (o retirar el archivo si aún no se publicó).')
 target.write_text(content,encoding="utf-8")
(root/'pwa-release.json').write_text(json.dumps({'sequence':n,'version':f'V3-r{n}','worker':f'sw-v3-r{n}.js'},indent=2)+'\n',encoding="utf-8")
print(f'V3-r{n}: {len(files)} archivos locales verificados')

# Política de retención: simular siempre, nunca borrar automáticamente.
subprocess.run([sys.executable,str(root/"tools/prune-pwa.py"),"plan"],check=True)
