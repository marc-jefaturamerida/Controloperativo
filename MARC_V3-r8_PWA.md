# MARC V3-r8 — Actualización segura de PWA

## Alcance

Se parte de V3-r7 (Controloperativo-main (16).zip). No hay migración SQL, modificación de funciones Supabase ni cambios de reglas de ventas, inventarios, usuarios, autenticación o almacenamiento de capturas. La PWA conserva su alcance, ruta inicial e identidad del manifest.

## Despliegue

1. Conservar el respaldo operativo y el ZIP de V3-r7 como medida preventiva. No borrar cachés ni datos de sitios en los dispositivos.
2. Descomprimir el paquete y copiar el **contenido** de `Controloperativo-main/` a la raíz del repositorio GitHub Pages existente; reemplazar archivos con el mismo nombre. Conservar las carpetas y sus rutas.
3. Publicar todos los archivos en una sola revisión del repositorio. En particular, incluir `index.html`, `sw.js`, `sw-v3-r8.js`, `pwa-release.json`, `pwa-update-v3-r8.js` y la carpeta `pwa/v3-r8/` completa. No publicar únicamente el HTML ni omitir la carpeta del snapshot.
4. Esperar a que GitHub Pages confirme el despliegue de esa revisión. Abrir la PWA con conexión. Si una instalación antigua permanece abierta, terminar las operaciones, cerrar las ventanas de MARC y volver a abrir. No desinstalar.
5. Comprobar V3-r8 en el pie de página. Si se está preparando la PWA, conservar la conexión hasta que termine. A partir de V3-r8 el gestor consulta `pwa-release.json` al abrir, al recuperar la conexión, al volver a primer plano y cada cinco minutos mientras esté abierto.

No ejecutar ningún SQL para este cambio. No restablecer la base de datos. No borrar IndexedDB, almacenamiento local, permisos push ni el almacenamiento de la versión piloto.

## Diseño

- `sw.js`: puente de migración para la instalación anterior, que usaba el worker estable. Una vez descargado y verificado el paquete, puede tomar el control sin forzar la recarga de una página antigua. Una página V3-r7 ya abierta no incorpora el gestor nuevo hasta que vuelva a abrirse.
- `sw-v3-r8.js`: worker de la versión; el cliente registra la ruta específica anunciada por `pwa-release.json`. Las versiones futuras deben tener su propio archivo de worker y snapshot, nunca sobrescribir los publicados.
- `pwa/v3-r8/`: snapshot de 20 archivos locales. El worker obtiene todos los archivos, comprueba las huellas SHA-256 y solo entonces escribe el paquete de caché de la versión. Si un archivo falta, está alterado o no se puede descargar, la instalación se rechaza. El HTML servido por un worker activo proviene exclusivamente del snapshot de esa versión; una respuesta de red antigua no sustituye al HTML activo. Si el navegador elimina archivos de caché, se intenta recuperarlos únicamente desde el snapshot verificado.
- Los scripts locales usan URLs por versión y Subresource Integrity. El SDK Supabase externo conserva la URL fijada a 2.49.4 y se verifica que la descarga sea exitosa, no opaca, no vacía y de tipo JavaScript. No se obtuvo una huella independiente de ese SDK en este entorno; no se debe interpretar la verificación de los archivos locales como una comprobación criptográfica del CDN.
- El gestor registra la última versión confirmada por un worker activo y rechaza anuncios inferiores. La recarga se realiza solo en primer plano y con conexión, fuera de una captura, diálogo, autenticación, sincronización, solicitud mutante o editor protegido. En Administración con una sección abierta, Talleres y Calculadora espera a salir de la sección. En caso de varias ventanas, cada una espera su momento seguro para recargar. Las cachés V3 antiguas se retiran cuando todas las ventanas de la aplicación declaran la versión activa; no se borran cachés ajenas, de consentimiento push ni del piloto.
- Se conserva el sistema de captura offline y las reglas de autorización existentes. El gestor no elimina ni migra IndexedDB, `co-supabase-auth-v1` ni `co-offline-active-v8`. La persistencia y sincronización real de cada rol se deben comprobar en dispositivos de prueba.
- El aviso temporal se muestra al confirmar una actualización detectada. Una instalación nueva no necesita mostrar aviso de actualización.
- El worker no intercepta APIs, autenticación, storage de Supabase, POST ni rutas de la versión piloto. Los manejadores push existentes se mantienen.

## Pruebas realizadas en el entorno de desarrollo

`node tools/test-pwa.mjs` (Node 20 o posterior) ejecuta pruebas deterministas con APIs de worker, Cache Storage, gestor de cliente y red simuladas, sin conexión a Supabase.

- Rechazo de paquete corrupto antes de reemplazar la versión anterior.
- Instalación completa y puente V3-r7; caché antigua preservada mientras hay clientes anteriores.
- Navegación offline desde el paquete íntegro y exclusión de peticiones de API/POST.
- Navegación online sin sustituir HTML activo por respuestas de red.
- Limpieza diferida de caché V3, conservando consentimiento push y piloto.
- Recuperación de caché a partir del snapshot verificado.
- Bloqueo de activación/recarga por captura, formulario, sincronización y diálogo.
- Activación y recarga cuando el cliente está libre; rechazo de un anuncio de versión inferior.
- Sintaxis JavaScript y huellas SHA-256 locales verificadas.

La ejecución de Chromium contra el servidor local no pudo realizarse porque la política del navegador bloqueó la navegación (`ERR_BLOCKED_BY_ADMINISTRATOR`). Las pruebas anteriores son simulaciones, no pruebas de navegador real. No se verificó GitHub Pages, CDN, Supabase, iPhone ni Android en vivo.

## Validación posterior al despliegue

Usar preferentemente una cuenta y datos de prueba. No borrar datos del sitio para simular un fallo de conexión.

- [ ] V3-r7 instalada previamente: abrir con internet, terminar operación, cerrar y reabrir; comprobar V3-r8.
- [ ] V3-r8: cerrar/reabrir tres veces con conexión y después con red lenta e internet desactivado; comprobar que no reaparece V3-r7.
- [ ] Promotor, supervisor y administrador: verificar que la sesión y permisos operativos funcionan.
- [ ] Con sesión offline válida, realizar una captura de prueba sin red, cerrar y reabrir, verificar que sigue pendiente y sincronizar al volver a conectarse. Comprobar que aparece una sola vez.
- [ ] Comprobar stock, incidencias, Jefatura y notificaciones push previamente autorizadas.
- [ ] En una futura actualización de prueba V3-r9, dejar abierto un formulario de captura y verificar que no se recarga hasta terminar; repetir con una sincronización, evaluación y dos ventanas de MARC.
- [ ] Simular un archivo faltante en un entorno de prueba (no en producción); comprobar que la versión activa sigue operativa. Publicar el paquete correcto y verificar el nuevo intento.
- [ ] Repetir en Windows (Chrome/Edge), Android y iPhone (Safari/PWA instalada).

## Procedimiento para futuras versiones

Las actualizaciones posteriores requieren generar un paquete completo. Editar los archivos fuente en la raíz del proyecto, no los snapshots publicados. Incrementar el número de revisión (por ejemplo, 9 para V3-r9) y ejecutar:

```sh
python tools/build-pwa.py 9
node tools/test-pwa.mjs
```

La prueba incluida está anclada a V3-r8 y debe mantenerse o ampliarse para comprobar la nueva versión. El generador actualiza el HTML visible, los hashes SRI, el snapshot, el worker de la revisión, el puente y el descriptor. Conservar los snapshots y workers anteriores publicados para recuperación y clientes antiguos. La reversión deliberada se publica como una revisión numéricamente superior con el código corregido (por ejemplo V3-r10), no anunciando una revisión inferior. No modificar una revisión inmutable publicada. Si se cambia el SDK externo, actualizar su URL de forma coordinada en el HTML y la plantilla del worker, y validar el cambio.

## Límites

El navegador controla la frecuencia y la ejecución de service workers; una app cerrada o suspendida no puede prometer comprobar cada cinco minutos. La comprobación se reanuda al abrir o volver a primer plano. Si el sistema borra datos del sitio, el service worker o la caché completa, se necesita conexión para preparar la aplicación de nuevo. La protección contra retrocesos aplica después de que el nuevo worker quede instalado y activo, no puede corregir retroactivamente el comportamiento de una página V3-r7 ya cargada ni impedir que el navegador o el usuario borren el almacenamiento del sitio.
