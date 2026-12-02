# MARC — Política de mantenimiento del repositorio

Aplicable a Controloperativo. La entrega de referencia contiene MARC V5.11 (temas globales), PWA V3-r42. Este mantenimiento no cambia la versión de la aplicación, los workers publicados ni Supabase. Retención: versión activa y las dos versiones publicadas inmediatamente anteriores por número disponible (no por fecha ni por números consecutivos). No se borran módulos piloto, SQL, documentación ni pruebas históricas. Se conserva todo el historial Git.

## Requisitos y condición de seguridad

- Git, Python 3.10 o posterior y Node.js 20 o posterior. En Windows usar PowerShell; `py -3` puede sustituirse por `python` si ese es el comando instalado.
- Verificar que el repositorio remoto sea el correcto y que coincida con el ZIP de referencia. Si la rama principal cambió, detenerse y revisar el nuevo plan: no forzar resultados antiguos.
- **Antes de retirar versiones**, comprobar con todos los usuarios/dispositivos activos que MARC se abre con Internet, está actualizado (r40/r41/r42 para esta primera limpieza, preferentemente r42), terminó las sincronizaciones y no tiene capturas pendientes. No borrar datos del sitio, cachés, almacenamiento local ni IndexedDB para forzar la actualización. No hay telemetría de versiones suficiente en este paquete para certificar esos dispositivos desde el script. Si no se puede confirmar un dispositivo, aplazar la limpieza.
- Trabajar en un clon limpio y una rama de revisión. No ejecutar desde un ZIP extraído sin Git. El respaldo contiene archivos eliminados, no datos de producción. Guardarlo fuera del repositorio y no publicarlo en GitHub.

## Primera limpieza (Windows)

1. Abrir PowerShell en una carpeta de trabajo donde todavía no exista el clon:

```powershell
git clone -c core.autocrlf=false https://github.com/marc-jefaturamerida/Controloperativo.git
cd Controloperativo
git switch -c mantenimiento/pwa-r42
```

2. Extraer el ZIP de implementación y copiar sus cuatro archivos a las rutas correspondientes en el clon (sustituir `tools/build-pwa.py`). No sustituir el resto de la aplicación. Revisar y registrar el mantenimiento localmente:

```powershell
git status --short
git add tools/build-pwa.py tools/prune-pwa.py tools/test-pwa-current.mjs MARC_MANTENIMIENTO_PWA.md
git commit -m "MARC: politica de retencion PWA y verificacion"
```

3. Simular. No modifica archivos. El plan JSON debe quedar fuera del clon y no existir de antemano:

```powershell
py -3 tools/prune-pwa.py plan --output ../MARC-plan-r42.json
node tools/test-pwa-current.mjs
```

Para el ZIP de referencia: r42, r41, r40 conservadas; 29 versiones retirables; 679 archivos de snapshot + 29 workers + 11 duplicados de recursos raíz = 719 candidatos, 37,668,359 bytes. Se mantienen también los cinco SQL duplicados exactos y las tres pruebas históricas que figuraban en una propuesta anterior. Si no coincide, revisar el plan completo y no aplicar por inercia. El plan identifica rutas, tamaños, SHA-256, archivos protegidos y menciones a versiones históricas/módulos.

4. Solo después de validar dispositivos, leer el plan, confirmar que no existen referencias activas bloqueantes y ejecutar:

```powershell
py -3 tools/prune-pwa.py apply --plan ../MARC-plan-r42.json --backup ../MARC-respaldo-r42.zip --confirm DISPOSITIVOS-SINCRONIZADOS
py -3 tools/prune-pwa.py verify
node tools/test-pwa-current.mjs
git diff --stat
git diff --name-status
```

`apply` exige rama distinta de main/master, clon sin cambios, plan coincidente, candidatos rastreados, respaldo fuera del clon y verificación de hashes. Bloquea discrepancias de inventario o integridad. Si falla durante el borrado, intenta restaurar lo ya eliminado desde el ZIP; ante una interrupción del equipo recuperar desde Git o respaldo. No hace commit, push, borrado remoto ni operaciones de base de datos. El token de confirmación es una declaración humana, no evidencia de sincronización. Si aparece BLOQUEADO, no desactivar las protecciones.

5. Revisar que `git diff --name-status` muestre únicamente las eliminaciones previstas. Registrar y subir **solo la rama de revisión**:

```powershell
git add -u
git diff --cached --stat
git commit -m "MARC: conservar tres versiones PWA publicadas"
git push -u origin mantenimiento/pwa-r42
```

Abrir un Pull Request hacia la rama que publica GitHub Pages (verificar la configuración; normalmente main). Revisar ambos commits y aprobar la fusión cuando se cumplan las condiciones. No usar force push, filter-repo, reset remoto ni reescribir historial. No subir el respaldo o el plan. No eliminar ramas ni tags históricos.

6. Después del despliegue, comprobar que `pwa-release.json` responde r42, que el worker y los recursos de r42, r41 y r40 cargan y que el sitio funciona en computadora, Android e iPhone. Abrir online, comprobar sesión y navegación de cada rol, modo offline, pendientes sincronizados, mediciones, talleres, avisos, notificaciones y temas. Comprobar que una ruta retirada responde como ausente (si GitHub Pages o CDN aún la conserva, repetir tras la propagación). No hacer operaciones comerciales de prueba en producción sin autorización. El paquete local no acredita despliegue ni pruebas con sesiones reales.

## Futuras versiones

- En rama de trabajo, modificar la aplicación y ejecutar `py -3 tools/build-pwa.py NUMERO_NUEVO` (por ejemplo 43 solo si la versión actual es 42). El generador mantiene la inmutabilidad de los workers/snapshots y ejecuta automáticamente una simulación de retención. No elimina archivos. Si la simulación bloquea, no publicar; resolver el conflicto en la rama de trabajo. El generador original escribe archivos antes de la verificación final: no es un proceso transaccional; descartar cambios de build si falla.
- Tras confirmar y publicar la nueva versión, verificar que todos los dispositivos activos han actualizado/sincronizado antes de retirar la cuarta versión. Puede existir temporalmente una cuarta versión durante una transición segura. Abrir una rama de mantenimiento desde la rama publicada y repetir los pasos 3–6 con nombres de plan/respaldo nuevos. Ejemplo al publicar r43: conservar r43/r42/r41 y retirar r40. La operación de limpieza nunca cambia `pwa-release.json` ni aumenta la versión.
- `verify` es el control final de retención: falla si hay candidatos pendientes, si los hashes/SRI no coinciden o si hay parejas incompletas. `node tools/test-pwa-current.mjs` realiza seis escenarios del worker con red/caché simuladas, sin conexión a Supabase. Las pruebas r8/r12/r13 antiguas se conservan como evidencia histórica; para ejecutarlas recuperar su revisión correspondiente desde Git.

## Recuperación

Antes de commit/push y únicamente en la rama de mantenimiento, si no hay otros cambios que se deseen conservar, `git restore --source=HEAD --staged --worktree -- .` restaura los archivos rastreados a HEAD. Si ya se fusionó el PR, crear un PR de reversión del commit de limpieza (o revertir el PR completo si también se necesita retirar las herramientas). Volver a desplegar; no restablecer ni sobrescribir la rama publicada de forma forzada. El ZIP verificado de archivos retirados es una copia adicional. Conservar los números de versión monotónicos: no volver a apuntar el manifiesto a una versión menor para recuperar la aplicación.

## Resultado de revisión de pilotos

- `mediciones-r6/`: integrado mediante `integracion-r6.js` (también presente en los snapshots conservados). No retirar.
- `mediciones-piloto/`: se detecta el nombre en `exportar.js` y `mediciones-r6/exportar.js` como prefijo de archivo de exportación (`MARC-mediciones-piloto-R3`), no como evidencia de navegación. Tiene archivos propios. No se verificaron accesos directos, marcadores ni clientes activos.
- `talleres-piloto/`: referencias históricas en documentación y pruebas de caché. Sin referencia literal de navegación activa detectada en el escaneo del paquete. No se verificaron usuarios, dispositivos, enlaces externos ni dependencias de producción.
- Ambos pilotos se conservan completos hasta revisar esas dependencias externas y autorizar explícitamente el retiro. Las copias raíz numeradas que no son idénticas se conservan; `index (3).html` apunta a un snapshot antiguo (r25) y deja de ser una entrada funcional tras la limpieza. No usarlo como acceso a MARC; sigue disponible en el historial para estudio. Las referencias de documentación histórica no son rutas operativas vigentes.

## Alcance de la comprobación

El análisis de referencias es estático y literal: no detecta necesariamente URLs construidas dinámicamente, enlaces externos, marcadores o clientes fuera de línea. El respaldo de Git permite recuperar archivos pero no garantiza recuperación inmediata de una PWA antigua cuya caché esté incompleta. El tamaño del árbol publicado disminuye; el historial y los objetos Git anteriores se conservan, por lo que el espacio total de almacenamiento del repositorio puede no disminuir. No se necesita SQL para este mantenimiento.
