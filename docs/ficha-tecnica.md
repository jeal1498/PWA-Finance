# Finanzas · Ficha técnica

PWA de uso personal para llevar pagos con abonos.

> Datos sacados del código. Lo que solo viene de un documento (`CLAUDE.md`, `README.md`) se marca con *(solo doc)*.

## Qué hace
- Registra **pagos con abonos**; el ahorro es una categoría más.
- Muestra lo que vence en un calendario de temperatura y calcula el **apartado diario y semanal** para llegar a tiempo.
- Reparte lo que hay que apartar por día (pestaña General) y analiza el mes (pestaña Análisis).
- Comparte las finanzas entre dos personas, con responsable y «¿Quién aporta?» por abono.

## Plataforma y versión
- **Versión: v339** (`APP_VERSION` en `app.js` y `CACHE = 'finanzas-v339'` en `sw.js`).
- Web app instalable: `manifest.webmanifest` (modo `standalone`, vertical, idioma `es`, tema `#0C0C10`).
- Funciona sin conexión: service worker con red primero, caché de respaldo y 18 archivos precargados.
- Publicación en GitHub Pages desde `main` *(solo doc: no hay configuración de despliegue en el código)*.
- Tamaño: unas 3,900 líneas de JavaScript (`app.js` tiene 2,865).

## Stack
- **HTML + CSS + JavaScript** con módulos ES. Sin build, sin `package.json` y sin librerías.
- **Local:** IndexedDB `secondbrain` (versión 7; la app usa `movimientos`, `metas` y `settings`) y `localStorage` (15 claves `finanzas_*`).
- **Nube:** Supabase (Auth con Google y REST/RPC) llamado con `fetch`, sin SDK.
- **Fuentes locales:** Bricolage, DM Sans y JetBrains Mono (`fonts/*.woff2`).
- **Imágenes y PDF:** SVG con `foreignObject` → canvas → PNG/JPEG; el PDF se escribe a mano.

## Cómo funciona
1. **Entras con Google** (`auth.js`, flujo implícito por redirección); sin internet abre con la sesión guardada.
2. **Anotas pagos y abonos** con el botón «+» (línea rápida o formulario); se guardan en IndexedDB.
3. **La app calcula** Total, Pagado, Pendiente y Atrasados, el apartado Diario y Semanal, y el calendario.
4. **Sincroniza** (`sync.js`): trae la copia de la nube, la combina por registro (gana el `updatedAt` más reciente) y envía el resultado.

## Funciones
- Pestañas: **General**, **Análisis**, **+** y **Ajustes**.
- Pagos que se repiten: semanal, quincenal, mensual, bimestral y anual.
- Abonos con fecha, responsable y «¿Quién aporta?».
- Importar y exportar en JSON y CSV.
- Imagen y PDF del mes, y fondo de pantalla 9:16; se comparten con Web Share o se descargan.
- Cuenta compartida: invitar, aceptar, dejar de compartir y cambiar nombre.
- Tema oscuro y claro automático, o por horario.
- Sincronización automática: al abrir, al volver a la app, al recuperar internet y cada 2 minutos.

## Permisos y datos que maneja
- **Sin permisos del navegador:** no usa ubicación, cámara, notificaciones ni portapapeles.
- **Usa:** IndexedDB, `localStorage`, Service Worker, `BroadcastChannel` (avisa a otras pestañas) y Web Share de archivos.
- **Datos:** pagos (fecha, categoría, concepto, importe, abonos, responsable, repetición), correo y nombre de la cuenta de Google, y el alias.
- **Tablas en Supabase** (vistas en el código): `copias`, `miembros` e `invitaciones`, más las funciones RPC `asegurar_hogar` y las de invitación.

## Privacidad
- El único servidor externo en el código es Supabase (`cnesinlvrvsmeflaqjkr.supabase.co`). No hay analítica ni rastreadores.
- Los datos viven en el teléfono; solo viajan a la nube con sesión iniciada.
- La clave `sb_publishable_…` va en `auth.js` a propósito (es pública).
- Al entrar otra cuenta en el mismo teléfono, se vacían los datos locales de la anterior.
- Cada hogar ve solo lo suyo *(solo doc: la regla de acceso está en la base, no en el código)*.
- El repo es público *(solo doc)*: no lleva pagos ni datos personales.

## Notas sobre los documentos
- `README.md` sigue hablando de respaldo en Google Drive y `apps-script/`; el código ya usa Supabase.
- `js/backup.js` (respaldo a Google Sheets) está en la lista de archivos del service worker, pero ningún módulo lo importa.

---
**Basada en la versión v339 · 10-dic-2026**
