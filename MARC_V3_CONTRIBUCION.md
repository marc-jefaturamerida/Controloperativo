# MARC V3 — Detalle de contribución por indicador (caché v3-r3)

Base: `MARC_V3_Repositorio_Reporte_Hoy.zip`. Mantiene el nombre público V3, el indicador de avisos, conexión en el pie y Reporte hoy por nivel. No requiere ejecutar nuevas migraciones ni cambiar Edge Functions, políticas RLS o tablas.

## Instalación

1. Respalda los archivos publicados de V3. El paquete incremental está pensado para la versión anterior con Reporte hoy por nivel.
2. Publica juntos, en la raíz del repositorio principal, `index.html`, `jefatura-21.js`, `contribucion-v3.js` (nuevo) y `sw.js`. No sobrescribas `talleres-piloto/`. Si no aplicaste las actualizaciones anteriores, usa el repositorio completo o compara primero los archivos.
3. Espera la publicación habitual de GitHub Pages y vuelve a abrir/recarga la PWA para activar la caché v3-r3. No borres almacenamiento local ni los datos del sitio; podría haber capturas pendientes.
4. Valida con las tres cuentas antes de distribuir la versión final. Para revertir, republica juntos los cuatro archivos de la versión anterior (el script nuevo puede quedar sin referencias); conserva el almacenamiento local.

## Alcance y reglas

- Nueve tarjetas interactivas en Control de registros y sus nueve equivalentes en las vistas comerciales de Jefatura. No modifica los cálculos originales de las tarjetas.
- Control de registros reutiliza el conjunto exacto de filas, ventas y métricas que generó las tarjetas. Respeta periodo y módulo; los filtros de texto, clasificación y papelera de la tabla inferior no se aplican a las tarjetas, como en la versión anterior. Se excluyen eliminados. El periodo usa la fecha operativa de cada módulo.
- Promotor: únicamente su contribución y registros autorizados. Supervisor: ámbito de su módulo. Administrador: ámbito seleccionado. El detalle exige conexión y revalidación de sesión; no incorpora capturas pendientes de sincronizar.
- Vistas alternativas de promotores (incluye las identidades operativas de captura propia de supervisores, claramente señaladas), supervisores y módulos. No se suman las vistas entre sí. En supervisores, propios y equipo son partes de un único total, con sus bases cuando corresponda.
- Personal activo con cero y personal inactivo con actividad de la consulta. Para ceros se usan catálogos y adscripciones actuales dentro del ámbito; no se inventa una adscripción histórica. Si un supervisor no puede vincularse al módulo seleccionado con el catálogo o los datos disponibles, no se le agrega artificialmente como cero.
- En Control de registros, equipo por supervisor activo único del módulo actual; si la adscripción no es inequívoca, el grupo es «Sin atribución acreditada». La captura propia se identifica con `promotores.supervisor_operativo_id`. No equivale a una acreditación histórica. Jefatura usa la atribución expuesta por su RPC existente (`supervisor_id`), con contraste contra acumulados de supervisor cuando la métrica está disponible. No se reasigna un registro histórico al líder actual en Jefatura.
- Búsqueda por nombre, orden descendente/ascendente/alfabético, paginación de 50 grupos y 50 registros, detalle individual con fecha, folio (incluye temporal), módulo, responsable, clasificación, condición de venta, bloqueo por incidencia y pertenencia al numerador/base. Al seleccionar una tasa se ven sus registros de base incluso si no aportan al numerador.
- Conversión: ventas / trámites. Jefatura: Dental / ventas, Cero / regulares, APP / ventas, manteniendo las bases mostradas por el tablero; Control de registros usa las cantidades y configuración existentes. La participación es cantidad individual / cantidad global; la tasa no es un promedio de tasas individuales. Si no hay base, se muestra Sin datos (en el total de Conversión de Control de registros se conserva 0%).
- Copiar el listado buscado/ordenado, incluido el detalle individual abierto si corresponde. Exportar Excel `.xlsx` con hojas Consulta, Contribución y Registros, correspondientes a la vista seleccionada y búsqueda. Jefatura conserva el mecanismo de registro de exportaciones existente. El Excel no incluye comentarios ni números de tarjeta completos. Los valores numéricos de cantidad/base se exportan como números; porcentajes como texto legible.

## Rendimiento y seguridad

Control de registros no vuelve a descargar los registros para el detalle. Consulta el catálogo autorizado de perfiles únicamente para líderes al abrir el detalle y lo reutiliza hasta 60 s por render. Jefatura reutiliza resumen y catálogo, consulta el explorador paginado solo al abrir una tarjeta, con límite preexistente de 25 000 registros y caché en memoria de hasta 60 s por render del tablero. Se comprueba coincidencia de numerador/base globales y por colaborador+módulo contra el resumen; también supervisores si existen acumulados de esa métrica. Se rechazan filas eliminadas, duplicadas, sin ID o sin campo de atribución. Si los datos cambian o la fórmula real no coincide, se bloquea el detalle y se solicita actualizar; no se publica una distribución aproximada. No se cambia la fórmula del servidor. No hay caché persistente de datos nuevos. Al cerrar sesión, salir del módulo o desconectarse se retira el diálogo y se descartan respuestas obsoletas.

La consulta de detalle reutiliza `marc_jefatura_registros_21` con los filtros aplicados intactos. La definición SQL de esa función no está en el ZIP: las condiciones por fila para las métricas de Jefatura se contrastaron con el código del cliente y se verifican contra los acumulados al ejecutar. Si hay diferencia, será necesario diagnosticar el contrato real. No se verificó el RLS efectivo de producción, la latencia real, la forma exacta de la respuesta de la RPC ni el registro de exportación en la base real. No hay garantía de fotografía transaccional si los datos cambian entre páginas conservando los mismos acumulados.

## Pruebas locales

`pruebas-v3/validar_contribucion_v3.py` utiliza Chromium, el HTML/CSS real, la generación de las nueve tarjetas de Control de registros, el generador XLSX existente y respuestas simuladas. Prueba las nueve métricas de Jefatura en el diálogo con datos ficticios; verifica la conexión de los callbacks de Jefatura mediante inspección estática, no realiza una sesión completa de Jefatura con un servidor real. Comprueba roles, ceros e inactivos, equipo y propios, tasas, incidencias, búsqueda, detalle, copia simulada, generación/estructura ZIP del XLSX, móvil, cierre de sesión/offline y discrepancias. Se repitió `validar_reporte_por_nivel.cjs` actualizando su aserción de caché a v3-r3. Comprobar sintaxis de scripts y contenido ZIP. No se hizo una prueba de portapapeles del sistema ni de apertura en Microsoft Excel; validar en el dispositivo final.

## Validación de aceptación en producción

- Tocar las nueve tarjetas de Registros y las nueve equivalentes de Jefatura. Comparar totales, numeradores, denominadores y filas con los registros del mismo ámbito.
- Probar periodos Hoy/Semana/Total y filtros de Jefatura (incluidos avanzados, personas, supervisores, módulos, historial); comprobar que el detalle corresponde a la selección aplicada, no al borrador.
- Verificar las vistas por promotor, supervisor y módulo; propios + equipo = total de supervisor; sin doble conteo dentro de cada vista. Probar una sucursal sin actividad, un colaborador activo en cero, un inactivo con actividad y un cambio de adscripción histórica.
- Probar incidencia activa (trámite sí; venta y adicionales aceptados no) y clasificación regular/garantizada, incluyendo sucursal con indicadores_solo_ventas=false.
- Validar supervisor sin acceso a datos ajenos a su módulo y promotor sin datos de terceros. Revocación, cierre de sesión y desconexión retiran datos.
- Buscar, ordenar, abrir registros, copiar y pegar el texto, descargar y abrir Excel. Verificar el registro de exportación de Jefatura. Probar móvil y PC.
- Probar actualización PWA, capturas offline y sincronización, campana de avisos, pie V3 y Reporte hoy por nivel. No borrar almacenamiento local.

Si Jefatura informa que no coincide el detalle tras actualizar, comparte el indicador, filtros, mensaje exacto y el resultado de esta consulta exclusivamente de lectura en SQL Editor (no contiene datos de registros):

```sql
SELECT p.oid::regprocedure::text AS firma,
       pg_get_functiondef(p.oid) AS definicion
FROM pg_proc p
JOIN pg_namespace n ON n.oid=p.pronamespace
WHERE n.nspname='public' AND p.proname='marc_jefatura_registros_21';
```
