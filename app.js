import * as db from './js/db.js';
import * as sync from './sync.js';
import { migrateFinance } from './js/migrar-finanzas.js';
import { parseImport, exportJSON, exportCSV, templateCSV } from './datos.js';
import * as comp from './compartir.js';
import * as pv from './provision.js';
import { haySesion, usuario, procesarRetorno, iniciarGoogle, renovar, cerrarSesion } from './auth.js';

/* =========================================================
   Utilidades
   ========================================================= */
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const sum = (arr, k) => arr.reduce((t, m) => t + (m[k] || 0), 0);

const MS_DAY = 86400000;
const hoyLocal = () => { const d = new Date(); d.setHours(0, 0, 0, 0); return d; };
let HOY = hoyLocal();
/* «Hoy» se recalcula en cada pantalla, al volver a la app y a medianoche (si no, un día abierto la app queda con las fechas corridas). */
function refrescarHoy() {
  const h = hoyLocal();
  if (toISO(h) === toISO(HOY)) return false;
  const eraActual = isCurrentMonth();
  HOY = h;
  if (eraActual) state.month = { year: h.getFullYear(), month: h.getMonth() };
  return true;
}
const parseDate = s => new Date(s + 'T00:00:00');
const daysFromToday = d => Math.round((d - HOY) / MS_DAY);
const toISO = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

const MESES = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];
const MESES_CORTO = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
const DIAS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];

const fmtMoney = n => {
  const v = Number(n) || 0;
  return '$' + v.toLocaleString('es-MX', { minimumFractionDigits: 0, maximumFractionDigits: 0 });
};
const fmtDate = s => { const d = parseDate(s); return `${d.getDate()} ${MESES_CORTO[d.getMonth()]}`; };
const fmtDateFull = s => { const d = parseDate(s); return `${d.getDate()} ${MESES_CORTO[d.getMonth()]} ${d.getFullYear()}`; };
const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;

const svg = (d, cls = 'ic') => `<svg class="${cls}" viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`;
const ICON = {
  chev: svg('<path d="m6 9 6 6 6-6"/>'),
  check: svg('<path d="m5 12.5 4.5 4.5L19 7"/>')
};

/* =========================================================
   Categorías (el texto guardado es "emoji Nombre", igual que antes)
   ========================================================= */
const CATS = [
  { id: 'Educación',  emoji: '🎓', icon: '<path d="M2 9l10-5 10 5-10 5z"/><path d="M6 11.5V16c0 1.5 2.7 3 6 3s6-1.5 6-3v-4.5"/>' },
  { id: 'Familia',    emoji: '👨‍👩‍👧‍👦', icon: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75"/>' },
  { id: 'Finanzas',   emoji: '🏛️', icon: '<path d="M3 22h18M6 18v-7M10 18v-7M14 18v-7M18 18v-7M12 2l8 5H4z"/>' },
  { id: 'Personal',   emoji: '👤', icon: '<circle cx="12" cy="8" r="4"/><path d="M4 21v-1a6 6 0 0 1 6-6h4a6 6 0 0 1 6 6v1"/>' },
  { id: 'Salud',      emoji: '🩺', icon: '<path d="M20.8 5.6a5 5 0 0 0-7.1 0L12 7.3l-1.7-1.7a5 5 0 0 0-7.1 7.1L12 21.5l8.8-8.8a5 5 0 0 0 0-7.1z"/>' },
  { id: 'Servicios',  emoji: '💡', icon: '<path d="M13 2 4 14h7l-1 8 9-12h-7z"/>' },
  { id: 'Transporte', emoji: '🚗', icon: '<path d="M19 17h2c.6 0 1-.4 1-1v-3c0-.9-.7-1.7-1.5-1.9C18.7 10.6 16 10 16 10s-1.3-1.4-2.2-2.3c-.5-.4-1.1-.7-1.8-.7H5c-.6 0-1.1.4-1.4.9l-1.4 2.9A3.7 3.7 0 0 0 2 12v4c0 .6.4 1 1 1h2"/><circle cx="7" cy="17" r="2"/><path d="M9 17h6"/><circle cx="17" cy="17" r="2"/>' },
  { id: 'Vivienda',   emoji: '🏠', icon: '<path d="M3 11l9-8 9 8"/><path d="M5 10v10h14V10"/><path d="M10 20v-6h4v6"/>' }
];
/* Categorías viejas (personales) → generales. Lo ya guardado se ve con la nueva sin reescribir nada; al editar y guardar se guarda la nueva. */
const CAT_VIEJAS = { 'Vehículo': 'Transporte', 'Yo': 'Personal', 'Karen': 'Personal', 'Julieta': 'Familia' };
const TAG_ICON = '<path d="M20.6 13.4l-7.2 7.2a2 2 0 0 1-2.8 0L3 13V3h10l7.6 7.6a2 2 0 0 1 0 2.8z"/><path d="M7.5 7.5h.01"/>';
/* El texto guardado sigue siendo "emoji Nombre"; en pantalla se dibuja el icono SVG. */
const catIcon = c => c.mono ? `<span class="mono" aria-hidden="true">${c.mono}</span>` : svg(c.icon || TAG_ICON);
const catString = c => `${c.emoji} ${c.id}`;
const catLabelOf = str => { const s = String(str); const i = s.indexOf(' '); const l = i >= 0 ? s.slice(i + 1) : s; return CAT_VIEJAS[l] || l; };
/* Conceptos con el mismo nombre se relacionan (sin importar mayúsculas, acentos ni espacios dobles). */
const llave = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
/* Clave de relación: mismo nombre Y misma categoría (un «Gym» de Personal y uno de Familia no se mezclan). */
const llaveC = x => llave(x.conc) + '|' + llave(catLabelOf(x.cat));
const catOf = str => CATS.find(c => c.id === catLabelOf(str)) || { id: catLabelOf(str), emoji: '•' };

/* =========================================================
   Persistencia: IndexedDB de SecondBrain (store "movimientos"; "metas" es el viejo de planes, solo se vacía).
   Lo que solo es de esta pantalla (tema, agrupación) queda en localStorage.
   ========================================================= */
/* Versión visible al final de cada pantalla: súbela junto con CACHE en sw.js. */
const APP_VERSION = 'v340';
const KEYS = { theme: 'finanzas_theme', group: 'finanzas_grouping', hint: 'finanzas_hint_swipe', view: 'finanzas_vista', cat: 'finanzas_ultima_cat' };
const lsGet = k => { try { return localStorage.getItem(k); } catch (e) { return null; } };
const lsSet = (k, v) => { try { localStorage.setItem(k, v); return true; } catch (e) { return false; } };

const byFecha = (a, b) => String(a.fecha).localeCompare(String(b.fecha));
let movimientos = [], metas = [], dbOk = true;
try { await migrateFinance(); } catch (e) { console.error('Migración de finanzas', e); }
try {
  movimientos = (await db.all('movimientos')).sort(byFecha);
  metas = (await db.all('metas')).sort(byFecha);
} catch (e) { dbOk = false; }

/* Pagos que se repiten: cada serie crea sola la copia pendiente de cada mes, hasta el mes siguiente
   o hasta su fecha de fin (`fin`). */
function generarRepetidos(hasta) {
  generarSeries(movimientos, 'movimientos', hasta);
}

/* Frecuencias: por días (semanal, quincenal) o por meses (mensual, bimestral, anual). `repite: true` + `freq` (sin `freq` = mensual). */
const FREQS = {
  semanal:   { label: 'Semanal',   dias: 7 },
  quincenal: { label: 'Quincenal', dias: 15 },
  mensual:   { label: 'Mensual',   meses: 1 },
  bimestral: { label: 'Bimestral', meses: 2 },
  anual:     { label: 'Anual',     meses: 12 }
};
const freqOf = m => FREQS[m.freq] ? m.freq : 'mensual';
const REP_PATH = '<path d="M17 2l4 4-4 4"/><path d="M3 11V9a3 3 0 0 1 3-3h15"/><path d="M7 22l-4-4 4-4"/><path d="M21 13v2a3 3 0 0 1-3 3H3"/>';
const repIcon = m => m.repite && m.serie ? `<svg class="rep-ic" viewBox="0 0 24 24" role="img" aria-label="Se repite: ${FREQS[freqOf(m)].label.toLowerCase()}"><title>Se repite: ${FREQS[freqOf(m)].label.toLowerCase()}</title>${REP_PATH}</svg>` : '';

/* `soloSerie`: al guardar un pago que se repite, rellena también los meses que falten entre el primero y `hasta`
   (p. ej. una copia que se eliminó mientras ya existían meses posteriores). `hasta` = mes (año*12+mes) hasta el que se crean copias. */
let seriesWrite = Promise.resolve();

function generarSeries(lista, store, hasta, soloSerie) {
  const series = new Map();
  lista.forEach(m => { if (m.serie) (series.get(m.serie) || series.set(m.serie, []).get(m.serie)).push(m); });
  const nuevos = [];
  const limite = toISO(new Date(Math.floor(hasta / 12), hasta % 12 + 1, 0));
  /* No se crean copias de más de 3 meses atrás (una fecha vieja no llena la lista de vencidos). */
  const limitePasado = toISO(new Date(HOY.getFullYear(), HOY.getMonth(), HOY.getDate() - 92));
  const crear = (serie, ult, f, id) => {
    const now = Date.now();
    nuevos.push({ id, fecha: f, cat: ult.cat, conc: ult.conc, imp: ult.imp, abo: 0, pagos: [], serie, repite: true, ...(ult.freq ? { freq: ult.freq } : {}), ...(ult.resp ? { resp: ult.resp } : {}), ...(ult.fin ? { fin: ult.fin } : {}), createdAt: now, updatedAt: now });
  };
  series.forEach((items, serie) => {
    if (soloSerie && serie !== soloSerie) return;
    items.sort(byFecha);
    const ult = items[items.length - 1];
    if (!ult.repite) return;
    const fr = FREQS[freqOf(ult)];
    const omit = new Set(items.flatMap(m => m.omitidos || []));
    if (fr.dias) {
      /* Por días: cada N días desde el último pago (al guardar, desde el primero para rellenar huecos). */
      let d = parseDate((soloSerie ? items[0] : ult).fecha);
      for (let k = 0; k < 400; k++) {
        d = new Date(d.getFullYear(), d.getMonth(), d.getDate() + fr.dias);
        const f = toISO(d);
        if (f > limite || (ult.fin && f > ult.fin)) break;
        if (f < limitePasado || omit.has(f) || items.some(m => m.fecha === f)) continue;
        crear(serie, ult, f, `${serie}-${f.replace(/-/g, '')}`);
      }
      return;
    }
    /* Por meses: el mismo día del primero, cada N meses. */
    const base = parseDate(items[0].fecha), dia = base.getDate(), ocupado = new Set(items.map(m => m.fecha.slice(0, 7)));
    const ultIdx = parseDate(ult.fecha).getFullYear() * 12 + parseDate(ult.fecha).getMonth();
    for (let k = 1; k < 600; k++) {
      const idx = base.getFullYear() * 12 + base.getMonth() + k * fr.meses;
      if (idx > hasta) break;
      if (!soloSerie && idx <= ultIdx) continue;
      const y = Math.floor(idx / 12), mo = idx % 12;
      const f = toISO(new Date(y, mo, Math.min(dia, new Date(y, mo + 1, 0).getDate())));
      if (ult.fin && f > ult.fin) break;
      if (f < limitePasado || omit.has(f)) continue;
      const id = `${serie}-${y}${String(mo + 1).padStart(2, '0')}`;
      if (items.some(m => m.id === id) || (soloSerie && ocupado.has(f.slice(0, 7)))) continue;
      crear(serie, ult, f, id);
    }
  });
  if (!nuevos.length) return;
  lista.push(...nuevos);
  lista.sort(byFecha);
  /* Serializa las escrituras y permite que recargarDatos espere a que terminen. */
  seriesWrite = seriesWrite
    .then(() => dbBatch({ [store]: { put: nuevos } }))
    .then(autoSync)
    .catch(e => console.error('Pagos repetidos', e));
}

/* Guarda un registro (o lo borra). Con sesión iniciada se envía sola unos segundos después. */
let autoTimer;
function autoSync() {
  if (!sync.connection()) return;
  clearTimeout(autoTimer);
  autoTimer = setTimeout(async () => {
    try { await sincronizar(); }
    catch (e) { sync.setCfg({ error: e.message || 'No se pudo sincronizar' }); }
  }, 4000);
}
/* Sincronización automática (con sesión iniciada): al abrir y al volver a la app, cada 2 minutos con la app a la vista,
   y al cerrar una hoja. No corre con una hoja abierta ni sin internet; el envío tras cada cambio es autoSync(). */
let ultimoAuto = 0;
async function autoSincronizar() {
  if (!sync.connection() || !dbOk) return;
  if (document.hidden || !sheet.el.hidden || sincronizando || navigator.onLine === false) return;
  if (Date.now() - ultimoAuto < 15000) return;
  ultimoAuto = Date.now();
  try { await sincronizar(); }
  catch (e) { if (navigator.onLine !== false) { sync.setCfg({ error: e.message || 'No se pudo sincronizar' }); } }
}
/* Varias pestañas: cada cambio avisa a las demás para que vuelvan a leer la base (si no, la que quedó vieja pisaría los abonos). */
const canal = typeof BroadcastChannel === 'function' ? new BroadcastChannel('finanzas-datos') : null;
const avisar = () => { try { canal && canal.postMessage(1); } catch (e) { /* sin canal */ } };
let recargaPendiente = false;
async function recargarDatos() {
  if (!sheet.el.hidden) { recargaPendiente = true; return; }
  try {
    /* No releer IndexedDB mientras las copias recurrentes recién generadas siguen guardándose.
       Evita que una recarga pendiente reemplace la lista en memoria con datos anteriores. */
    await seriesWrite;
    const [mov, met] = await Promise.all([db.all('movimientos'), db.all('metas')]);
    movimientos = mov.sort(byFecha); metas = met.sort(byFecha);
    await absorberPlanes();
    recargaPendiente = false;
    render();
  } catch (e) { /* se queda con lo que hay */ }
}
if (canal) canal.onmessage = () => recargarDatos();
const dbBatch = async ops => { await db.batch(ops); avisar(); };

/* Los planes (store `metas`) se unificaron con los pagos: cada plan pasa a `movimientos` con el mismo id y se anota como borrado en `metas`
   para que la hoja no lo devuelva. Si ya existe un pago con ese id, manda el pago. Se repite en cada carga, por si un teléfono viejo manda planes. */
async function absorberPlanes() {
  if (!metas.length || !dbOk) return;
  try {
    const ids = new Set(movimientos.map(x => x.id)), now = Date.now(), b = sync.borrados();
    const put = metas.filter(m => !ids.has(m.id)).map(m => ({ ...m, updatedAt: now }));
    metas.forEach(m => { b['metas:' + m.id] = now; });
    await db.batch({ movimientos: { put }, metas: { clear: true } });
    sync.guardarBorrados(b);
    movimientos = (await db.all('movimientos')).sort(byFecha); metas = [];
    avisar();
  } catch (e) { /* se reintenta en la próxima carga */ }
}

async function persist(item) {
  try {
    item.updatedAt = Date.now();
    if (!item.createdAt) item.createdAt = item.updatedAt;
    await db.put('movimientos', item);
    sync.quitarBorrado([`movimientos:${item.id}`]);
    avisar();
    autoSync();
    return true;
  } catch (e) { return false; }
}
async function unpersist(id) {
  try {
    await db.remove('movimientos', id);
    sync.marcarBorrado(`movimientos:${id}`);
    avisar();
    autoSync();
    return true;
  } catch (e) { return false; }
}

/* Historial de abonos: cada movimiento guarda pagos [{fecha, monto}]; abo es la suma. */
const r2 = n => Math.round(n * 100) / 100;
/* Sin centavos: todo monto que se escribe se redondea hacia arriba al peso. */
const peso = n => Math.ceil(r2(n));
/* Las personas salen de la cuenta compartida (miembros en Supabase): la primera en unirse es `e`, la segunda `k` (así se guardan en
   los datos: pagos[].quien y resp). El nombre es el «alias» que cada quien se pone en Ajustes; sin alias, el primer nombre de su cuenta
   de Google. Se guardan en este teléfono para que funcione sin internet. */
const PERSONAS = {}, PERSONAS_EMAIL = {};
const KEY_PERSONAS = 'finanzas_personas2';
function aplicarPersonas(por) {
  Object.keys(PERSONAS).forEach(k => { delete PERSONAS[k]; delete PERSONAS_EMAIL[k]; });
  ['e', 'k'].forEach(k => { if (por[k] && por[k].nombre) { PERSONAS[k] = por[k].nombre; PERSONAS_EMAIL[k] = por[k].email || ''; } });
}
try { aplicarPersonas(JSON.parse(lsGet(KEY_PERSONAS) || '{}')); } catch (e) { /* sin guardado */ }
/* Recibe los miembros de la nube; si cambiaron nombres o personas, los guarda y vuelve a dibujar. */
function aplicarMiembros(miembros) {
  const por = {};
  miembros.forEach(m => { if (m.slot === 'e' || m.slot === 'k') por[m.slot] = { nombre: String(m.alias || String(m.nombre || '').trim().split(/\s+/)[0] || String(m.email || '').split('@')[0]).trim(), email: String(m.email || '').toLowerCase() }; });
  const antes = lsGet(KEY_PERSONAS) || '{}', ahora = JSON.stringify(por);
  if (antes === ahora) return;
  lsSet(KEY_PERSONAS, ahora); aplicarPersonas(por);
  if (sheet.el.hidden) render();
}
async function refrescarPersonas() {
  if (!haySesion() || navigator.onLine === false) return;
  try { aplicarMiembros(await comp.miembros()); } catch (e) { /* se reintenta más tarde */ }
}
/* Con una sola persona en la cuenta no hace falta mostrar quién es el responsable: se oculta la columna y el selector (el dato se sigue guardando). */
const dosPersonas = () => Object.keys(PERSONAS).length >= 2;
const quienDef = () => { const q = lsGet('finanzas_quien'); return PERSONAS[q] ? q : Object.keys(PERSONAS)[0] || 'e'; };
/* Quién soy: la persona cuyo correo es el de mi cuenta; si aún no se conoce, el último elegido en este teléfono. */
function miPersona() {
  const u = usuario(), yo = u ? u.email.toLowerCase() : '';
  return Object.keys(PERSONAS).find(k => PERSONAS_EMAIL[k] === yo) || quienDef();
}
const avatar = q => PERSONAS[q] ? `<span class="av av-${q}" aria-hidden="true">${PERSONAS[q][0]}</span>` : '';
function quienHTML(sel) {
  return `<div class="quien-f"><span class="quien-l" id="quien-l">¿Quién aporta?</span><div class="mode quien" role="group" aria-labelledby="quien-l">${Object.entries(PERSONAS).map(([k, n]) => `<button type="button" data-action="quien" data-q="${k}" aria-pressed="${k === sel}">${avatar(k)}${n}</button>`).join('')}</div></div>`;
}
/* Responsable del pago: por defecto, quien lo crea; se puede cambiar o quitar al tocar de nuevo. */
function respHTML(sel) {
  if (!dosPersonas()) return '';
  return `<div class="quien-f"><span class="quien-l" id="resp-l">Responsable</span><div class="mode quien" id="f-resp" role="group" aria-labelledby="resp-l">${Object.entries(PERSONAS).map(([k, n]) => `<button type="button" data-action="resp" data-q="${k}" aria-pressed="${k === sel}">${avatar(k)}${n}</button>`).join('')}</div></div>`;
}
const respSel = () => {
  if ($('#f-resp')) { const b = $('#f-resp [aria-pressed=true]'); return b ? b.dataset.q : ''; }
  if (!Object.keys(PERSONAS).length) return '';
  const previo = sheet.ctx && sheet.ctx.id ? movimientos.find(m => m.id === sheet.ctx.id) : null;
  return (previo && previo.resp) || miPersona();
};
const quienSel = () => { const b = $('.quien [aria-pressed=true]'); return b ? b.dataset.q : quienDef(); };
/* Barra de lo abonado por persona (solo si algún abono dice quién lo puso). */
function aportesBar(por, total) {
  return `<div class="ap-bar">${Object.keys(PERSONAS).map(k => `<i class="ap-${k}" style="width:${total ? (por[k] / total * 100).toFixed(1) : 0}%"></i>`).join('')}</div>`;
}
function porPersona(pagos) {
  const por = Object.fromEntries(Object.keys(PERSONAS).map(k => [k, 0]));
  let sin = 0;
  pagos.forEach(p => { if (PERSONAS[p.quien]) por[p.quien] = r2(por[p.quien] + p.monto); else sin = r2(sin + p.monto); });
  return { por, sin };
}
/* `acum` (v339): pago acumulable (p. ej. Combustible del mes): su importe es siempre lo abonado. */
const syncAbo = m => { m.abo = r2((m.pagos || []).reduce((t, p) => t + p.monto, 0)); if (m.acum) m.imp = m.abo; };
/* Lo que ya tenía abonado y no tiene historial pasa a un solo abono sin fecha. */
[movimientos, metas].forEach(list => list.forEach(m => { if (!Array.isArray(m.pagos)) m.pagos = m.abo > 0 ? [{ fecha: null, monto: m.abo }] : []; }));

/* Pantallas visibles: General (antes Provisión), Análisis y Ajustes. Inicio y Calendario siguen en el código pero ya no están en la barra; un `finanzas_vista` guardado con ellas abre General. */
const VISTAS = ['provision', 'analisis', 'perfil'];
const vista0 = VISTAS.includes(lsGet(KEYS.view)) ? lsGet(KEYS.view) : 'provision';
const state = {
  view: vista0,
  filter: [],
  grouping: lsGet(KEYS.group) === 'urgencia' ? 'urgencia' : 'categoria',
  month: { year: HOY.getFullYear(), month: HOY.getMonth() },
  open: {},
  search: '',
  sort: { col: 'fecha', asc: true },
  apartar: 'dia',
  /* Pagar: tabla o calendario del mes (y el día elegido en el calendario). */
  calDia: '',
  provMes: true,
  provF: ['pagado', 'porvencer', 'ya'],
  /* Formato de la tabla bajo el calendario: 'inicio' (pagos con su estatus) o 'general' (días con sus conceptos). */
  provSort: { col: 'fecha', asc: true },
  /* Calendario contraído a la semana en curso (se toca el encabezado D L M M J V S). */
  provCorto: false,
  provPer: '',
  provPrev: false,
  provYaVacio: false,
  provOff: 0
};
const isCurrentMonth = () => state.month.year === HOY.getFullYear() && state.month.month === HOY.getMonth();

/* =========================================================
   Modelo: estados y textos
   ========================================================= */
function procesar(m) {
  const date = parseDate(m.fecha);
  const saldo = m.imp - m.abo;
  let estado = 'Pendiente';
  let pendiente = saldo;
  if (saldo <= 0) { estado = 'Pagado'; pendiente = 0; }
  else if (date < HOY) estado = 'Vencido';
  return { ...m, date, estado, pendiente };
}

function gastoInfo(m) {
  const done = m.estado === 'Pagado';
  const d = daysFromToday(m.date);
  let tone, text;
  if (done) { tone = 'ok'; text = 'Pagado'; }
  else if (m.estado === 'Vencido') { tone = 'danger'; text = d === -1 ? 'Venció ayer' : `Venció hace ${-d} días`; }
  else if (d === 0) { tone = 'warn'; text = 'Vence hoy'; }
  else if (d === 1) { tone = 'warn'; text = 'Vence mañana'; }
  else { tone = d <= 7 ? 'warn' : 'muted'; text = `Vence en ${d} días`; }
  const pct = m.imp > 0 ? Math.min(100, Math.round(m.abo / m.imp * 100)) : 0;
  return { done, tone, text, pct, pend: m.pendiente, partial: m.abo > 0 && !done };
}

/* Orden de las listas: por fecha y, dentro de un mismo día, del monto menor al mayor. */
const montoVisible = m => m.estado === undefined ? Math.max(0, m.imp - m.abo) : (m.estado === 'Pagado' ? m.imp : m.pendiente);
const porFechaYMonto = (a, c) => (a.date - c.date) || (montoVisible(a) - montoVisible(c)) || a.conc.localeCompare(c.conc, 'es');

function urgenciaKey(m) {
  if (m.estado === 'Pagado') return 'pagado';
  const d = daysFromToday(m.date);
  if (d < 0) return 'vencido';
  if (d === 0) return 'hoy';
  if (d <= 7) return 'semana';
  if (d <= 14) return 'quincena';
  if (d <= 31) return 'mes';
  return 'despues';
}
const URGENCIA = {
  vencido:  { label: 'Vencidos',           hint: 'Fecha pasada',  color: 'var(--danger)' },
  hoy:      { label: 'Hoy',                hint: 'Vencen hoy',        color: 'var(--warn)' },
  semana:   { label: 'Esta semana',        hint: 'Hasta 7 días',   color: 'var(--warn)' },
  quincena: { label: 'Próximas 2 semanas', hint: '8 a 14 días',       color: 'var(--muted)' },
  mes:      { label: 'Este mes',           hint: '15 a 31 días',      color: 'var(--muted)' },
  despues:  { label: 'Más adelante',       hint: 'Más de 31 días',    color: 'var(--muted)' },
  pagado:   { label: 'Pagados',            hint: 'Liquidados',        color: 'var(--ok)' }
};
const URGENCIA_ORDER = ['vencido', 'hoy', 'semana', 'quincena', 'mes', 'despues', 'pagado'];

/* =========================================================
   Construcción de datos por vista
   ========================================================= */
/* Pagos del mes: los movimientos con fecha en el mes. */
const enMes = d => d.getFullYear() === state.month.year && d.getMonth() === state.month.month;
function monthItems() {
  /* Pagos del mes que se ve; en el mes actual también salen los atrasados de meses anteriores (siguen sin pagarse). */
  const inicio = new Date(state.month.year, state.month.month, 1);
  const pagos = movimientos.map(procesar).filter(m => enMes(m.date) || (state.provPrev && isCurrentMonth() && m.estado === 'Vencido' && m.date < inicio)); /* v333: los atrasados de meses anteriores solo entran con el interruptor «Anteriores» (state.provPrev, apagado por defecto) */
  return pagos;
}
/* Mosaicos de Pagar: «Pagado» = con algún abono; «Pagar ya» = pendiente que ya venció (antes de hoy); «Por vencer» = pendiente de hoy en adelante. */
function pasaFiltro(m, f) {
  const d = daysFromToday(m.date);
  if (f === 'pagado') return m.abo > 0;
  if (f === 'vencido') return m.pendiente > 0 && d < 0;
  if (f === 'pendiente') return m.pendiente > 0 && d >= 0;
  return m.estado.toLowerCase() === f;
}



/* =========================================================
   Render: filtros
   ========================================================= */


/* =========================================================
   Render: filas y grupos
   ========================================================= */
function tileHTML(tone, big, small) {
  return `<span class="tile ${tone === 'muted' ? '' : tone}"><b>${big}</b><i>${small}</i></span>`;
}

function gastoRow(m, showCat) {
  const i = gastoInfo(m);
  const c = catOf(m.cat);
  return `<button type="button" class="row" data-action="open" data-id="${esc(m.id)}">
    ${tileHTML(i.tone, m.date.getDate(), MESES_CORTO[m.date.getMonth()])}
    <span class="row-main">
      <span class="row-title">${showCat ? `<span class="row-emoji" aria-hidden="true">${catIcon(c)}</span>` : ''}${esc(m.conc)}</span>
      <span class="row-status t-${i.tone}">${i.done ? ICON.check : ''}${i.text}</span>
      ${i.partial ? `<span class="mini"><span style="width:${i.pct}%"></span></span>` : ''}
    </span>
    <span class="row-amount">
      <span class="amt${i.done ? ' muted' : ''}">${fmtMoney(i.done ? m.imp : i.pend)}</span>
      ${i.partial ? `<span class="amt-sub">de ${fmtMoney(m.imp)}</span>` : ''}
    </span>
  </button>`;
}

function openState(key, fallback) {
  if (state.search.trim()) return true;
  return key in state.open ? state.open[key] : fallback;
}

let groupSeq = 0;
function groupHTML(g) {
  const bid = 'gb' + (++groupSeq);
  return `<section class="group${g.open ? ' open' : ''}" style="--g:${g.color}">
    <h2 class="group-h"><button type="button" class="group-head" data-action="toggle-group" data-gkey="${esc(g.key)}" aria-expanded="${g.open}" aria-controls="${bid}">
      <span class="group-icon">${g.icon}</span>
      <span class="group-meta"><span class="group-name">${esc(g.name)}</span><span class="group-sub">${esc(g.sub)}</span></span>
      <span class="group-total"><span class="group-amount${g.muted ? ' muted' : ''}">${g.amount}</span><span class="group-amount-sub">${g.amountLabel}</span></span>
      ${ICON.chev}
    </button></h2>
    <div class="group-body" id="${bid}">${g.rows}</div>
  </section>`;
}

function groupsGastos(b) {
  const out = [];
  if (b.isUrg) {
    const buckets = {};
    b.items.forEach(m => { const k = urgenciaKey(m); (buckets[k] = buckets[k] || []).push(m); });
    URGENCIA_ORDER.forEach(k => {
      const arr = buckets[k];
      if (!arr) return;
      arr.sort(porFechaYMonto);
      const cfg = URGENCIA[k];
      const pend = sum(arr, 'pendiente'), imp = sum(arr, 'imp');
      const key = `u|${k}`;
      out.push({
        key, name: cfg.label, color: cfg.color, icon: '<span class="dot"></span>',
        sub: `${cfg.hint}, ${plural(arr.length, 'pago', 'pagos')}`,
        amount: fmtMoney(pend > 0 ? pend : imp), amountLabel: pend > 0 ? 'por pagar' : 'pagado', muted: pend <= 0,
        open: openState(key, ['vencido', 'hoy', 'semana'].includes(k)),
        rows: arr.map(m => gastoRow(m, true)).join('')
      });
    });
  } else {
    const map = new Map();
    b.items.forEach(m => {
      const c = catOf(m.cat);
      if (!map.has(c.id)) map.set(c.id, { c, items: [] });
      map.get(c.id).items.push(m);
    });
    const order = { Vencido: 0, Pendiente: 1, Pagado: 2 };
    const groups = Array.from(map.values()).map(g => {
      g.pend = sum(g.items, 'pendiente'); g.imp = sum(g.items, 'imp'); g.abo = sum(g.items, 'abo');
      g.venc = g.items.filter(m => m.estado === 'Vencido').length;
      return g;
    }).sort((a, c) => (c.venc > 0) - (a.venc > 0) || c.pend - a.pend || a.c.id.localeCompare(c.c.id));
    groups.forEach(g => {
      g.items.sort((a, c) => order[a.estado] - order[c.estado] || porFechaYMonto(a, c));
      const pct = g.imp > 0 ? Math.round(g.abo / g.imp * 100) : 0;
      const key = `c|${g.c.id}`;
      out.push({
        key, name: g.c.id, color: 'var(--ink)', icon: catIcon(g.c),
        sub: `${plural(g.items.length, 'gasto', 'gastos')}, ${g.venc ? plural(g.venc, 'vencido', 'vencidos') : `${pct}% pagado`}`,
        amount: fmtMoney(g.pend > 0 ? g.pend : g.imp), amountLabel: g.pend > 0 ? 'por pagar' : 'pagado', muted: g.pend <= 0,
        open: openState(key, g.venc > 0),
        rows: g.items.map(m => gastoRow(m, false)).join('')
      });
    });
  }
  return out;
}

/* Pagos como tabla: columnas ordenables (un toque asc., otro desc.), vencidos teñidos y días debajo de cada pago. */
const ESTADO_ORD = { Vencido: 0, Pendiente: 1, Pagado: 2 };
const SORTS = {
  resp:    (a, c) => (a.resp || 'z').localeCompare(c.resp || 'z'),
  fecha:   (a, c) => a.date - c.date,
  estatus: (a, c) => ESTADO_ORD[a.estado] - ESTADO_ORD[c.estado],
  conc:    (a, c) => a.conc.localeCompare(c.conc, 'es'),
  monto:   (a, c) => a.imp - c.imp
};
const COLS = [['fecha', 'Fecha'], ['resp', 'Responsable', 'Resp.'], ['conc', 'Concepto'], ['monto', 'Monto']];
const BADGE_ICON = {
  Vencido: '<path d="M12 3 2.5 20h19z"/><path d="M12 10v4.5M12 17.5v.01"/>',
  Pendiente: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  Pagado: '<path d="m5 12.5 4.5 4.5L19 7.5"/>'
};
const BADGE_TONE = { Vencido: 'danger', Pendiente: 'warn', Pagado: 'ok' };

function diasTexto(m, i) {
  if (m.estado === 'Pagado') return '';
  if (m.estado === 'Vencido') return plural(-daysFromToday(m.date), 'día atrasado', 'días atrasados');
  return i.text;
}

/* Los atrasados de un pago mensual se juntan en un solo renglón: «$1,500 de $750 · 2 meses». */
function juntarSeries(items) {
  const grupos = new Map();
  items.forEach(m => { if (m.serie && m.estado === 'Vencido') (grupos.get(m.serie) || grupos.set(m.serie, []).get(m.serie)).push(m); });
  const fuera = new Set();
  const juntos = [];
  grupos.forEach(g => {
    if (g.length < 2) return;
    g.sort((a, c) => a.date - c.date);
    g.forEach(m => fuera.add(m));
    juntos.push({ ...g[0], imp: g.reduce((t, m) => t + m.imp, 0), abo: 0, pendiente: g.reduce((t, m) => t + m.pendiente, 0), cuota: g[g.length - 1].imp, meses: g.length });
  });
  return fuera.size ? [...items.filter(m => !fuera.has(m)), ...juntos] : items;
}

function pagoRow(m) {
  const i = gastoInfo(m), c = catOf(m.cat), t = BADGE_TONE[m.estado], dias = m.meses ? `${m.meses} ${freqOf(m) === 'mensual' ? 'meses' : 'pagos'} · ${plural(-daysFromToday(m.date), 'día', 'días')}` : diasTexto(m, i);
  return `<button type="button" class="pt-cols pt-row${m.estado === 'Vencido' ? ' v' : ''}${dosPersonas() ? '' : ' solo'}" data-cat="${esc(c.id)}" data-action="open" data-id="${esc(m.id)}" aria-label="${esc(`${m.date.getDate()} ${MESES_CORTO[m.date.getMonth()]}, ${m.conc}, ${c.id}, ${m.estado}${dias ? ', ' + dias : ''}, ${fmtMoney(i.done ? m.imp : i.pend)}`)}">
    <span class="pt-fecha"><b>${m.date.getDate()}</b><small>${MESES_CORTO[m.date.getMonth()]}</small></span>
    ${dosPersonas() ? `<span class="pt-resp">${avatar(m.resp)}</span>` : ''}
    <span class="pt-cc"><span class="pt-conc"><span class="pt-name">${esc(m.conc)}</span>${repIcon(m)}${enMes(m.date) && (chipMes.get(llaveC(m)) || 0) > 1 ? `<em class="pt-tag" title="${chipMes.get(llaveC(m))} pagos con este nombre este mes">×${chipMes.get(llaveC(m))}</em>` : ''}</span>${dias ? `<span class="pt-nota ${t}">${dias}</span>` : ''}</span>
    <span class="pt-amt${i.done ? ' done' : ''}">${!i.done && m.ap == null && m.abo > 0 ? `<span class="pt-pa"><em>Pendiente:</em><b>${fmtMoney(i.pend)}</b><em>Abonado:</em><small>${fmtMoney(m.abo)}</small></span>` : `<b>${fmtMoney(i.done ? m.imp : m.ap != null ? m.ap : i.pend)}</b>${i.done || m.ap == null ? '' : `<small class="pt-ap">de ${fmtMoney(i.pend)}</small>`}`}</span>
  </button>`;
}

/* El mes va dentro de la tabla de Pagos: se toca para elegir mes o se desliza para cambiarlo. */
const mesBar = () => `<button type="button" class="pt-mes" data-action="month-picker" aria-haspopup="dialog">${MESES[state.month.month]} ${state.month.year}</button>`;

/* «×N»: cuántos pagos con ese nombre hay en el mes que se ve (no cuenta los 30 días siguientes ni los atrasados de otros meses). */
let chipMes = new Map();
function calcularChips() {
  /* Cuenta renglones de la tabla del mes (un grupo de atrasados de la misma serie cuenta como uno). */
  chipMes = new Map();
  for (const x of juntarSeries(monthItems())) { const k = llaveC(x); chipMes.set(k, (chipMes.get(k) || 0) + 1); }
}

function pagosTable(b, conMes = true) {
  calcularChips();
  const { col, asc } = state.sort;
  const items = juntarSeries(b.items).sort((a, c) => (SORTS[col](a, c) || porFechaYMonto(a, c)) * (asc ? 1 : -1));
  const head = COLS.filter(([k]) => k !== 'resp' || dosPersonas()).map(([k, l, sh]) => {
    const on = col === k;
    return `<span class="pt-h${k === 'monto' ? ' r' : ''}"><button type="button" class="pt-sort${on ? ' on' : ''}${on && !asc ? ' desc' : ''}" data-action="sort" data-col="${k}" aria-label="Ordenar por ${l.toLowerCase()}${on ? (asc ? ', de menor a mayor' : ', de mayor a menor') : ''}">${sh || l}</button></span>`;
  }).join('');
  const pend = sum(items, 'pendiente');
  return `<div class="pt">${conMes ? mesBar() : ''}<div class="pt-cols pt-th${dosPersonas() ? '' : ' solo'}">${head}</div>${items.map(pagoRow).join('')}<div class="pt-foot"><span>${plural(b.items.length, 'pago', 'pagos')} · por pagar</span><b>${fmtMoney(pend)}</b></div></div>`;
}

/* Calendario del mes (siempre todo el mes, sin filtros): cada día con pagos lleva una barrita del color de su peor estatus que se llena con lo abonado; al tocar un día la tabla muestra solo sus pagos. */
const DOT = { Vencido: 'danger', Pendiente: 'warn', Pagado: 'ok' }, DOT_RANK = { Vencido: 0, Pendiente: 1, Pagado: 2 };
/* Celda de un día (mes y semana): número, puntos (uno por pago, máx. 3) y lo que vence ese día con el color de su peor estatus. */
/* Calendario de temperatura (v225): $0 = azul apagado (--cal-zero); con pagos sube de amarillo a ámbar, naranja y rojo según lo que vence, en escala de raíz cuadrada respecto al día más pesado del mes. */
const HEAT = [[0, [253, 236, 150]], [.4, [248, 184, 72]], [.72, [241, 115, 62]], [1, [222, 52, 62]]];
let calEsc = { med: 0, hi: 0 };
const montoDia = list => { const pend = sum(list, 'pendiente'); return pend > 0 ? pend : sum(list, 'imp'); };
function calEscala(items) {
  const porDia = new Map();
  items.filter(m => enMes(m.date)).forEach(m => (porDia.get(m.fecha) || porDia.set(m.fecha, []).get(m.fecha)).push(m));
  const v = [...porDia.values()].map(montoDia).filter(x => x > 0).sort((a, c) => a - c);
  calEsc = { med: v.length ? v[Math.floor(v.length / 2)] : 0, hi: v.length ? v[v.length - 1] : 0 };
}
function calColor(v) {
  const { hi } = calEsc;
  if (!hi || v <= 0) return 'var(--cal-zero)';
  const t = Math.sqrt(Math.min(1, v / hi)), i = Math.max(1, HEAT.findIndex(h => t <= h[0])), [t0, a] = HEAT[i - 1], [t1, c] = HEAT[i], k = (t - t0) / (t1 - t0);
  return `rgb(${a.map((x, j) => Math.round(x + (c[j] - x) * k)).join(',')})`;
}
/* Color por lo generado (v310, General): lo apartado/pagado ese día contra la meta diaria. Meta cumplida = verde; hoy sin cumplir = ámbar (el día sigue);
   día pasado: ≥ 70 % ámbar y por debajo rojo; días futuros y domingos sin movimiento = azul apagado. */
function calGenerado(iso, hecho, meta, hoy, domingo) {
  if (!(meta > 0) || iso > hoy || (domingo && !(hecho > 0))) return 'var(--cal-zero)';
  if (hecho >= meta) return 'rgb(98,196,128)';
  return iso === hoy || hecho / meta >= .7 ? 'rgb(248,184,72)' : 'rgb(222,52,62)';
}
const CAL_DIAS = ['D', 'L', 'M', 'M', 'J', 'V', 'S'];
const calTotal = (v, wd = '', max = 0) => `<span class="cal-tot${v ? '' : ' cero'}" aria-label="Total de la semana: ${v ? fmtMoney(v) : 'sin pagos'}">${wd}<b>${v ? kilo(v) : '—'}</b>${max && v ? `<em><s style="width:${Math.round(v / max * 100)}%"></s></em>` : ''}</span>`;
const kilo = n => n >= 1000 ? `${String(Math.round(n / 100) / 10).replace(/\.0$/, '')}k` : String(Math.round(n));
function celdaDia(iso, list, hoy, d, mo, wd = '', ap, col) {
  let est = '', monto = '', aria = '', dots = '', v = 0;
  if (list.length) {
    est = DOT[list.map(m => m.estado).sort((a, c) => DOT_RANK[a] - DOT_RANK[c])[0]];
    const pend = sum(list, 'pendiente');
    v = montoDia(list); monto = kilo(v);
    dots = list.slice(0, 3).map(m => `<i class="${DOT[m.estado]}"></i>`).join('');
    aria = `, ${plural(list.length, 'pago', 'pagos')}, ${pend > 0 ? 'pendiente ' + fmtMoney(pend) : 'pagado'}`;
  }
  /* General (v304): el número de la celda es lo que se debe apartar ese día (el mismo monto de su fila en Historial); el color y los puntos siguen siendo los de lo que vence. */
  if (ap !== undefined) { monto = ap > 0 ? (ap >= 10000 ? kilo(ap) : String(Math.round(ap))) : ''; if (ap > 0) aria += `, apartar ${fmtMoney(ap)}`; }
  const fondo = col || calColor(v);
  return `<button type="button" class="cal-d${est ? ' ' + est : ' z'}${fondo === 'var(--cal-zero)' ? ' cz' : ''}${iso === hoy ? ' hoy' : ''}" data-action="cal-dia" data-dia="${iso}" aria-pressed="${iso === state.calDia}" style="--c:${fondo}" aria-label="${d} de ${MESES[mo].toLowerCase()}${aria}">${wd}<span class="cal-dots" aria-hidden="true">${dots}</span><span class="cal-n">${d}</span><span class="cal-m">${monto}</span></button>`;
}
/* Pie del calendario: leyenda de colores y selector Mes | Semana. */
const calPie = () => '';  // v224: se quitó el pie (escala, Hoy y Mes | Semana)
/* Resumen de lo que muestra la tabla (un día, la semana o el mes). */
const resumenCal = (titulo, list, conTodo) => `<div class="cal-sum"><div><b>${titulo}</b><small>${list.length ? plural(list.length, 'pago', 'pagos') : 'Sin pagos'}</small></div><div class="cal-sum-r"><span>Pendiente</span><b>${fmtMoney(sum(list, 'pendiente'))}</b>${conTodo ? '<button type="button" class="cal-todo" data-action="cal-dia" data-dia="">Todo el mes</button>' : ''}</div></div>`;
function calendarioHTML(b, pliegue = '', corto = false, apartar = false) {
  const y = state.month.year, mo = state.month.month, pre = `${y}-${String(mo + 1).padStart(2, '0')}`;
  const porDia = new Map();
  b.base.filter(m => enMes(m.date)).forEach(m => (porDia.get(m.fecha) || porDia.set(m.fecha, []).get(m.fecha)).push(m));
  const hoy = toISO(HOY), metaDia = apartar ? metasInicio(true).dia : 0;
  if (!state.calDia.startsWith(pre)) state.calDia = '';
  /* La semana empieza en domingo; la última columna suma lo que vence en esa semana (incluye días de los meses vecinos). */
  const offset = new Date(y, mo, 1).getDay(), n = new Date(y, mo + 1, 0).getDate();
  const cells = CAL_DIAS.map(d => `<span class="cal-wd" aria-hidden="true">${d}</span>`);
  const diasAnt = new Date(y, mo, 0).getDate(), porFecha = new Map();
  movimientos.map(procesar).forEach(m => (porFecha.get(m.fecha) || porFecha.set(m.fecha, []).get(m.fecha)).push(m));
  const semV = ini => Array.from({ length: 7 }, (_, i) => montoDia(porFecha.get(toISO(new Date(y, mo, ini + i))) || [])).reduce((t, x) => t + x, 0);
  const filas = Math.ceil((offset + n) / 7), maxSem = Math.max(1, ...Array.from({ length: filas }, (_, r) => semV(1 - offset + r * 7))), totalSem = ini => calTotal(semV(ini), '', maxSem);
  for (let i = 0; i < filas * 7; i++) {
    const d = i - offset + 1;
    if (d < 1) cells.push(`<span class="cal-f" aria-hidden="true">${diasAnt + d}</span>`);
    else if (d > n) cells.push(`<span class="cal-f" aria-hidden="true">${d - n}</span>`);
    else { const iso = `${pre}-${String(d).padStart(2, '0')}`; const x = apartar ? provDia(pre, d) : null; cells.push(celdaDia(iso, porDia.get(iso) || [], hoy, d, mo, '', x ? x.tot : undefined, x ? calGenerado(iso, x.hecho, metaDia, hoy, new Date(y, mo, d).getDay() === 0) : undefined)); }
  }
  /* Contraído: solo la semana en curso (la de hoy en el mes actual; la primera en otro mes). */
  if (corto) {
    const sel = y === HOY.getFullYear() && mo === HOY.getMonth() ? Math.floor((offset + HOY.getDate() - 1) / 7) : 0;
    cells.length = 7 + (sel + 1) * 7; cells.splice(7, sel * 7);
  }
  const ch = `<button type="button" class="cal-ch" data-action="cal-corto" aria-expanded="${!corto}" aria-label="${corto ? 'Expandir' : 'Contraer'} el calendario"></button>`;
  return `<div class="pv-head"><button type="button" class="cal-arr" data-action="shift-month" data-d="-1" aria-label="Mes anterior">‹</button>${mesBar()}<button type="button" class="cal-arr" data-action="shift-month" data-d="1" aria-label="Mes siguiente">›</button></div>
    <div class="pt cal">
      <div class="cal-grid${corto ? ' corto' : ''}">${ch}${cells.join('')}</div>${pliegue}
    </div>`;
}

/* Pie del calendario (v226): «Todo el mes» o el día elegido, con sus pagos y el pendiente; tocarlo con un día elegido vuelve al mes. */
function calResumen(b) {
  const dia = state.calDia ? b.base.filter(m => m.fecha === state.calDia) : null, f = dia && parseDate(state.calDia);
  const titulo = dia ? `${DIAS[f.getDay()][0].toUpperCase()}${DIAS[f.getDay()].slice(1)} ${f.getDate()}` : 'Todo el mes', list = dia || b.base;
  return `<button type="button" class="cal-res" data-action="cal-dia" data-dia=""${dia ? '' : ' disabled'}><span>${titulo}<em>${list.length ? plural(list.length, 'pago', 'pagos') : 'Sin pagos'}</em></span><b>${fmtMoney(sum(list, 'pendiente'))}</b></button>`;
}

/* Pagos del día elegido en el calendario. */
function diaHTML(b) {
  const dia = b.base.filter(m => m.fecha === state.calDia), f = parseDate(state.calDia);
  const titulo = `${DIAS[f.getDay()][0].toUpperCase()}${DIAS[f.getDay()].slice(1)} ${f.getDate()}`;
  return `${state.provMes ? '' : resumenCal(titulo, dia, true)}
    ${dia.length ? pagosTable({ items: dia }, false) : `<div class="empty"><strong>Sin pagos este día</strong></div>`}`;
}



/* Base de Inicio y sus metas: Inicio y el fondo de pantalla 9:16 usan los mismos números.
   Día (v233): lo mínimo que hay que apartar cada día de apartado (lunes a sábado, domingo libre) para tener a tiempo cada pago:
   el mayor de «pendiente acumulado a esa fecha ÷ días de apartado hasta esa fecha» (desde hoy, o desde el 1.º si el mes es futuro; ese día incluido, mínimo 1).
   Semana: seis días de apartado (día × 6), nunca más que lo pendiente. */
/* `filtrado`: el apartado se calcula sobre el mismo monto que muestra el Total: lo abonado si Pagado está encendido y el saldo de Atrasados (antes de hoy)
   y de Pendiente (hoy en adelante) si están encendidos, cada pago en su fecha. Sin filtrar solo cuenta lo pendiente. */
function metasInicio(filtrado = false) {
  const todosMes = monthItems(), iniMes = new Date(state.month.year, state.month.month, 1);
  const hayPrev = todosMes.some(m => m.estado === 'Vencido' && m.date < iniMes);
  const base = todosMes;
  const F = state.provF, enMes = iniMes.getFullYear() === HOY.getFullYear() && iniMes.getMonth() === HOY.getMonth(), ini = enMes && HOY.getDate() < new Date(HOY.getFullYear(), HOY.getMonth() + 1, 0).getDate() ? 1 : Math.max(0, daysFromToday(iniMes)); /* v324: en el mes actual el conteo empieza mañana */
  const pendL = base.filter(m => m.pendiente > 0 && (!filtrado || F.includes(daysFromToday(m.date) < 0 ? 'ya' : 'porvencer')));
  /* `filtrado` (v297): Diario y Semanal salen del Total fijo pero solo de su parte pendiente (lo pagado no hay que apartarlo), igual que el reparto de la tabla de días
     (`itemsApartar()`): el saldo del mes, más el de meses anteriores si Atrasados está encendido. Sin filtrar solo cuenta lo pendiente. */
  const items = (filtrado ? itemsApartar(base, iniMes) : pendL.map(m => ({ m, total: m.pendiente }))).filter(x => x.total > 0), pendTot = sum(items.map(x => ({ v: x.total })), 'v');
  const r = ritmoApartar(items.map(x => ({ off: Math.max(ini, daysFromToday(x.m.date)), monto: x.total })), ini, HOY);
  return { base, hayPrev, pendL, pendTot, nDias: r.nDias, nSem: r.nSem, dia: r.dia, sem: Math.min(pendTot, r.dia * 6) };
}
/* Pagos que entran al reparto del apartado: saldo de los del mes (y de meses anteriores si Atrasados está encendido), más lo ya marcado con palomita de hoy en adelante
   (se suma de nuevo para que el reparto no cambie al marcar). */
/* Gastos operativos (v335): los pagos diarios «Combustible» (ids `comb-`) se cubren al día con lo generado; no entran al apartado. */
const esOperativo = m => /^comb-/.test(m.id || '') || /^Gas \$\d+\/Mant/i.test(m.conc || '');
function itemsApartar(base, iniMes) {
  const { year, month } = state.month, k = pv.mesKey(year, month), cur = HOY.getFullYear() * 12 + HOY.getMonth(), vis = year * 12 + month;
  const ini = vis === cur ? HOY.getDate() : 1, marcas = new Map();
  if (vis >= cur) pv.marcasDe(prov, k).forEach(x => { if (x.dia >= ini && provMarca(k, x.dia, x.id)) (marcas.get(x.id) || marcas.set(x.id, []).get(x.id)).push(x); });
  /* v340: lo atrasado (saldo con fecha antes de hoy), del mes o de meses anteriores, solo entra con el mosaico Atrasados encendido; el círculo decide si están los de meses anteriores. */
  const atr = state.provF.includes('ya');
  return base.filter(m => !esOperativo(m)).map(m => ({ m, total: r2((atr || daysFromToday(m.date) >= 0 ? m.pendiente : 0) + (marcas.get(m.id) || []).reduce((t, x) => t + x.monto, 0)) })).filter(x => x.total > 0);
}
/* Total visible (v340): los importes del mes; con Atrasados apagado se le resta lo atrasado del mes y con él encendido se le suma lo pendiente de meses anteriores (si el círculo los incluye). */
function totalVisible(base, iniMes) {
  const tot = sum(base.filter(m => m.date >= iniMes), 'imp');
  if (state.provF.includes('ya')) return r2(tot + sum(base.filter(m => m.date < iniMes && m.pendiente > 0), 'pendiente'));
  return r2(tot - sum(base.filter(m => m.date >= iniMes && m.pendiente > 0 && daysFromToday(m.date) < 0), 'pendiente'));
}
/* Día sin apartado (v323): domingo, 25-dic y 1-ene. */
const diaLibre = f => f.getDay() === 0 || (f.getMonth() === 11 && f.getDate() === 25) || (f.getMonth() === 0 && f.getDate() === 1);
/* Ritmo mínimo de apartado (v233): pagos [{off, monto}] con `off` = días desde `base` hasta su fecha; se aparta de lunes a sábado desde `ini`.
   Devuelve el diario (mayor de acumulado ÷ días de apartado hasta cada fecha), los días de apartado hasta el último pago y las semanas (días ÷ 6). */
function ritmoApartar(pagos, ini, base) {
  const diasAp = off => { let n = 0; for (let k = ini; k <= off; k++) if (!diaLibre(new Date(base.getFullYear(), base.getMonth(), base.getDate() + k))) n++; return Math.max(1, n); };
  const porFecha = new Map();
  pagos.forEach(x => porFecha.set(x.off, (porFecha.get(x.off) || 0) + x.monto));
  let acum = 0, ritmo = 0, nDias = 1;
  [...porFecha.keys()].sort((a, c) => a - c).forEach(k => { acum += porFecha.get(k); nDias = diasAp(k); ritmo = Math.max(ritmo, acum / nDias); });
  return { dia: Math.ceil(ritmo), nDias, nSem: Math.round(nDias / 6 * 10) / 10 || 0.1 };
}
/* Provisional: Pagar ya, las tres cifras del mes, Día | Semana, calendario (semana o mes) y la tabla de pagos. */
/* Cifras de los seis mosaicos de General (v330): las usa también la imagen del mes, para que coincidan con la pantalla. */
function kpisMosaicos() {
  const { base, nDias, nSem, dia, sem } = metasInicio(true), F = state.provF, iniMes = new Date(state.month.year, state.month.month, 1);
  const tot = sum(base.filter(m => m.date >= iniMes), 'imp'), ya = base.filter(m => m.pendiente > 0 && daysFromToday(m.date) < 0), fut = base.filter(m => m.pendiente > 0 && daysFromToday(m.date) >= 0);
  const totVis = totalVisible(base, iniMes);
  return { tot: totVis, dia, nDias, sem, nSemTxt: String(nSem).replace(/\.0$/, ''), abo: sum(base, 'abo'), porV: sum(fut, 'pendiente'), atr: sum(ya, 'pendiente') };
}
/* Mosaicos de Inicio (fila de mes, Pagado | Pendiente | Total, Atrasados, Por vencer y Día | Semana); los usan Inicio y Provisión. */
function inicioMosaicosHTML() {
  const { base, hayPrev, pendL, nDias, nSem, dia, sem } = metasInicio(true);
  const iniMes = new Date(state.month.year, state.month.month, 1), abo = sum(base, 'abo'), pend = sum(base, 'pendiente'), tot = sum(base.filter(m => m.date >= iniMes), 'imp');
  const ya = base.filter(m => m.pendiente > 0 && daysFromToday(m.date) < 0);
  const fut = base.filter(m => m.pendiente > 0 && daysFromToday(m.date) >= 0);
  const nSemTxt = String(nSem).replace(/\.0$/, '');
  const $$m = n => fmtMoney(Math.round(n));
  /* Sin atrasados, ¡Pagar ya! se atenúa y no se puede encender; Pendiente enciende solo Por vencer. */
  const yaVacio = !ya.length;
  state.provYaVacio = yaVacio;
  const F = state.provF, on = k => k === 'ya' ? F.includes('ya') && !yaVacio : k === 'pend' ? F.includes('porvencer') : F.includes(k);
  const btn = (k, cls, html, lab) => `<button type="button" class="${cls}" data-action="prov-f" data-f="${k}" aria-pressed="${on(k)}" aria-label="${lab}">${html}</button>`;
  const porV = sum(fut, 'pendiente');
  const hayAnt = isCurrentMonth() && movimientos.some(x => { const m = procesar(x); return m.estado === 'Vencido' && m.date < iniMes; });
  const verAnt = hayAnt || state.provPrev, sinAtr = yaVacio && !verAnt;
  /* Total fijo (v293): los importes del mes; con Atrasados encendido se le suma lo pendiente de meses anteriores. Pagado y Pendiente no lo mueven. */
  const totVis = totalVisible(base, iniMes);
  /* Pendiente es el «padre»: enciende Por vencer y ¡Pagar ya! juntos; cada uno se apaga solo. Pagado + Por vencer + ¡Pagar ya! = Total. Día y Semana solo cambian el monto. */
  return `
    <div class="pv-head"><button type="button" class="cal-arr" data-action="shift-month" data-d="-1" aria-label="Mes anterior">‹</button>${mesBar()}<button type="button" class="cal-arr" data-action="shift-month" data-d="1" aria-label="Mes siguiente">›</button></div>
    <div class="pv-mes pv-g3"><div class="pv-c pv-info" role="group" aria-label="Total del mes"><span class="pv-l">TOTAL</span><b>${$$m(totVis)}</b></div><div class="pv-c pv-dest" role="group" aria-label="Apartado diario: lo mínimo para tener cada pago a tiempo apartando ${nDias} días (lunes a sábado) hasta el último pago"><span class="pv-l">DIARIO <small>×${nDias}</small></span><b>${$$m(dia)}</b></div><div class="pv-c" role="group" aria-label="Apartado semanal: ${nSemTxt} semanas de apartado"><span class="pv-l">SEMANAL <small>×${nSemTxt}</small></span><b>${$$m(sem)}</b></div>${btn('pagado', 'pv-c ok', `<span class="pv-l">PAGADO</span><b>${$$m(abo)}</b>`, 'Pagado: mostrar los pagos liquidados')}${btn('pend', 'pv-c warn', `<span class="pv-l">PENDIENTE</span><b>${$$m(porV)}</b>`, 'Pendiente: mostrar lo que vence de mañana en adelante')}<button type="button" class="pv-c danger${sinAtr ? ' vacio' : ''}${yaVacio ? ' nada' : ''}" data-action="prov-f" data-f="ya" aria-pressed="${on('ya')}"${sinAtr ? ' disabled' : ''} aria-label="Atrasados: ${yaVacio ? 'nada atrasado' : 'mostrar atrasados y lo de hoy'}"><span class="pv-l danger">ATRASADOS${verAnt ? `<i class="pv-dot${state.provPrev ? ' on' : ''}" role="switch" aria-checked="${!!state.provPrev}" aria-label="Incluir atrasados de meses anteriores" data-action="prov-prev"></i>` : ''}</span><b>${yaVacio ? 'nada atrasado' : $$m(sum(ya, 'pendiente'))}</b></button></div>`;
}
/* ¿Pasa el pago por el mosaico f? Los tres son excluyentes: Pagado = liquidado, Atrasados = con saldo de antes de hoy, Pendiente (porvencer) = con saldo de hoy en adelante. */
function pasaMosaico(m, f) { const d = daysFromToday(m.date); return f === 'ya' ? m.pendiente > 0 && d < 0 : f === 'pagado' ? m.pendiente <= 0 : f === 'porvencer' ? m.pendiente > 0 && d >= 0 : true; }
function renderProvisional() {
  const { base } = metasInicio();
  $('#kpi-dash').innerHTML = inicioMosaicosHTML();
  const F = state.provF;
  $('#kpi-dash').hidden = false;
  $('#list-caption').textContent = 'Inicio'; $('#list-count').textContent = '';
  /* Cada mosaico (Pagado, Pendiente, Atrasados) muestra u oculta su grupo; Total no hace nada. Al entrar están los tres encendidos. */
  const items = base.filter(m => F.some(f => pasaMosaico(m, f)));
  /* Día y Semana son solo informativos: la tabla no cambia. */
  if (items.length) { $('#list').innerHTML = pagosTable({ base, items }, false); return; }
  $('#list').innerHTML = `<div class="empty"><strong>Sin pagos</strong>${base.length ? 'Enciende algún mosaico.' : 'Anota un pago con el botón +.'}</div>`;
}

/* Calendario: semana (con flechas) o mes completo (pliegue), y debajo los pagos de lo que se ve; tocar un día muestra solo los suyos. */
function renderCalendario() {
  const base = monthItems(), b = { base, items: base };
  calEscala(base);
  $('#kpi-dash').hidden = true;
  $('#list-caption').textContent = 'Calendario'; $('#list-count').textContent = '';
  const lunes = new Date(HOY.getFullYear(), HOY.getMonth(), HOY.getDate() - HOY.getDay() + 7 * state.provOff), domingo = new Date(lunes.getFullYear(), lunes.getMonth(), lunes.getDate() + 6);
  let cal;
  if (state.provMes) {
    cal = calendarioHTML(b, calPie());
  } else {
    const lun = lunes, dom = domingo;
    const todos = movimientos.map(procesar), hoy = toISO(HOY);
    const cells = []; let tot = 0;
    for (let i = 0; i < 7; i++) {
      const f = new Date(lun.getFullYear(), lun.getMonth(), lun.getDate() + i), iso = toISO(f), lista = todos.filter(m => m.fecha === iso);
      tot += montoDia(lista);
      cells.push(celdaDia(iso, lista, hoy, f.getDate(), f.getMonth(), `<small class="cal-wd" aria-hidden="true">${CAL_DIAS[i]}</small>`));
    }
    const rango = lun.getMonth() === dom.getMonth() ? `${lun.getDate()} – ${dom.getDate()} ${MESES_CORTO[dom.getMonth()]}` : `${lun.getDate()} ${MESES_CORTO[lun.getMonth()]} – ${dom.getDate()} ${MESES_CORTO[dom.getMonth()]}`;
    cal = `<div class="pv-head"><button type="button" class="cal-arr" data-action="prov-sem" data-d="-1" aria-label="Semana anterior">‹</button><span class="pt-mes">${state.provOff === 0 ? 'Esta semana · ' : ''}${rango}</span><button type="button" class="cal-arr" data-action="prov-sem" data-d="1" aria-label="Semana siguiente">›</button></div><div class="pt cal"><div class="cal-grid wk">${cells.join('')}</div>${calPie()}</div>`;
  }
  /* Debajo del calendario va la tabla de días (Provisión); tocar un día del calendario lo despliega. */
  const abrir = state.calDia && state.calDia.slice(0, 7) === pv.mesKey(state.month.year, state.month.month) ? +state.calDia.slice(8) : 0;
  $('#list').innerHTML = cal + provTablaHTML(abrir);
}

/* =========================================================
   Provisión: apartado diario por concepto (`provision.js`; las marcas se guardan en este teléfono).
   ========================================================= */
let prov = pv.cargar();
const provAbierto = new Set();
let provIniciado = '';
const DOW3 = ['DOM', 'LUN', 'MAR', 'MIÉ', 'JUE', 'VIE', 'SÁB'];
const PENCIL_SVG = '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/></svg>';
const CHEV = '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="m6 15 6-6 6 6"/></svg>';
const provGuardar = () => { if (!pv.guardar(prov)) toast('No se pudo guardar en este teléfono'); };
const nDiasMes = () => new Date(state.month.year, state.month.month + 1, 0).getDate();

/* Plan de apartado (v251): cada día de apartado (lunes a sábado, de hoy —o del 1.º en un mes futuro— al fin del mes) se aparta lo mismo que dice Inicio
   en «Apartado diario» (`metasInicio().dia`) y se asigna a los pagos pendientes por orden de fecha (lo atrasado primero); así cada pago queda cubierto
   a tiempo. `plan[d]` = [{m: pago, parte}]. */
let provPlan = [];
/* Marca válida de un concepto: existe y el abono que registró sigue en el pago (si se borró desde el detalle, deja de contar). */
function provMarca(k, dia, id) {
  const x = pv.marca(prov, k, dia, id), m = movimientos.find(y => y.id === id);
  return x && m && (m.pagos || []).some(q => q.t === x.t) ? x : null;
}
function calcularPlan() {
  const { year, month } = state.month, n = nDiasMes(), k = pv.mesKey(year, month), cur = HOY.getFullYear() * 12 + HOY.getMonth(), vis = year * 12 + month;
  const plan = Array.from({ length: n + 1 }, () => []);
  if (vis < cur) {
    /* Mes pasado: no hay reparto; cada pago con saldo sale en su día de vencimiento (completo, sin editar) y lo marcado sale como marcado. */
    metasInicio().base.filter(m => !esOperativo(m)).forEach(m => {
      const dia = +m.fecha.slice(8), mk = provMarca(k, dia, m.id);
      if (mk) plan[dia].push({ m, parte: mk.monto }); else if (m.pendiente > 0) plan[dia].push({ m, parte: m.pendiente });
    });
    return plan;
  }
  const ini = vis === cur ? HOY.getDate() : 1, iniOff = Math.max(0, daysFromToday(new Date(year, month, 1)));
  const items = itemsApartar(metasInicio().base, new Date(year, month, 1));
  if (!items.length) return plan;
  const dia = metasInicio(true).dia;
  items.sort((a, b) => a.m.date - b.m.date || a.total - b.total);
  items.forEach(x => { x.falta = x.total; });
  const desde = vis === cur && HOY.getDate() < n ? HOY.getDate() + 1 : ini; /* v324: el reparto empieza mañana (hoy solo conserva lo marcado) */
  for (let d = ini; d <= n; d++) {
    if (diaLibre(new Date(year, month, d))) continue;
    let cupo = d < desde ? 0 : dia; const hechos = new Set();
    /* Primero lo fijo: lo ya marcado y lo que se cambió a mano. */
    items.forEach(x => {
      const mk = provMarca(k, d, x.m.id), man = pv.montoManual(prov, k, d, x.m.id);
      const parte = mk ? mk.monto : man ? Math.min(man, x.falta) : 0;
      if (parte > 0) { plan[d].push({ m: x.m, parte: r2(parte) }); x.falta = r2(x.falta - parte); cupo = Math.max(0, r2(cupo - parte)); hechos.add(x); }
    });
    for (const x of items) {
      if (cupo <= 0) break;
      if (hechos.has(x) || x.falta <= 0) continue;
      const parte = r2(Math.min(cupo, x.falta));
      plan[d].push({ m: x.m, parte }); x.falta = r2(x.falta - parte); cupo = r2(cupo - parte);
    }
    plan[d].sort((a, b) => a.m.date - b.m.date || a.m.pendiente - b.m.pendiente);
  }
  return plan;
}
/* Pagos realizados (v274): cada abono ya registrado sale en el día en que se pagó (o en la fecha del pago si no tiene), como fila atenuada y marcada; los abonos que
   vienen de la palomita de Provisión no se repiten porque ya salen como fila marcada del plan. Se ven con el mosaico Pagado encendido. */
let provPagados = [];
function calcularPagados() {
  const { year, month } = state.month, k = pv.mesKey(year, month), por = Array.from({ length: nDiasMes() + 1 }, () => []);
  /* Solo se omiten los abonos de palomita que el plan de ese día realmente muestra como fila marcada (en el mes actual el plan empieza hoy: las de días pasados no salen ahí y deben salir aquí). */
  const marcadas = new Set(pv.marcasDe(prov, k).filter(x => (provPlan[x.dia] || []).some(c => c.m.id === x.id)).map(x => x.t));
  monthItems().forEach(m => (m.pagos || []).forEach((q, i) => {
    const f = q.fecha || m.fecha;
    if (!(q.monto > 0) || marcadas.has(q.t) || f.slice(0, 7) !== k) return;
    por[+f.slice(8)].push({ m, parte: r2(q.monto), pagado: true, t: q.t, i });
  }));
  return por;
}
/* Cifras de un día: total (a apartar + ya pagado), lo ya marcado o pagado y si todo está hecho. */
function provDia(k, dia, sin) {
  /* Cada fila es de un grupo: pagado (abono registrado o palomita), atrasado (antes de hoy) o por vencer; los mosaicos encendidos muestran sus grupos.
     El monto del día es lo que falta por apartar; si no hay nada pendiente a la vista (p. ej. solo «Pagado»), es lo pagado. */
  const F = state.provF, hoyISO = toISO(HOY);
  const mk = c => !!c.pagado || !!provMarca(k, dia, c.m.id);
  const grp = c => mk(c) ? 'pagado' : toISO(c.m.date) < hoyISO ? 'ya' : 'porvencer';
  const cs = [...(provPlan[dia] || []), ...(provPagados[dia] || [])].filter(c => F.includes(grp(c)) && !(sin && sin.has(c.m.id)));
  const pend = r2(cs.filter(c => grp(c) !== 'pagado').reduce((t, c) => t + c.parte, 0)), pag = r2(cs.filter(mk).reduce((t, c) => t + c.parte, 0));
  return { cs, tot: pend || pag, hecho: pag, nh: cs.filter(mk).length, todos: cs.length > 0 && cs.every(mk) };
}
function provConceptosHTML(k, dia, cs, tot, sinTotal = false) {
  if (!cs.length) return '';
  const hoyISO = toISO(HOY);
  return cs.map(({ m, parte, pagado, t, i }, k2) => {
    const on = !!pagado || !!provMarca(k, dia, m.id), v = toISO(m.date) < hoyISO && !pagado;
    const pasado = state.month.year * 12 + state.month.month < HOY.getFullYear() * 12 + HOY.getMonth();
    const monto = on || pasado ? `<span class="pr-mo">${fmtMoney(parte)}</span>` : `<label class="pr-mw"><i>$</i><input class="pr-mi" style="width:${String(parte).length + 0.4}ch" data-pr="m" data-dia="${dia}" data-id="${esc(m.id)}" value="${parte}" inputmode="decimal" aria-label="Monto a apartar de ${esc(m.conc)}"></label>`;
    return `<div class="pr-r${on ? ' on' : ''}${v ? ' v' : ''}${k2 % 2 ? ' alt' : ''}" data-cat="${esc(catLabelOf(m.cat))}"><span class="pr-f"><b>${m.date.getDate()}</b><small>${MESES_CORTO[m.date.getMonth()]}</small></span><button type="button" class="pr-c" data-action="pr-det" data-id="${esc(m.id)}">${esc(m.conc)}</button>${monto}${pagado ? `<button type="button" class="pr-ck" role="checkbox" aria-checked="true" data-action="pr-qa" data-id="${esc(m.id)}" data-t="${t || ''}" data-i="${i}" aria-label="Quitar abono de ${esc(m.conc)}"></button>` : `<button type="button" class="pr-ck" role="checkbox" aria-checked="${on}" data-action="pr-mk" data-dia="${dia}" data-id="${esc(m.id)}" data-monto="${parte}" aria-label="Marcar ${esc(m.conc)} como apartado"></button>`}</div>`;
  }).join('') + (sinTotal ? '' : `<div class="pr-tot"><span>Total</span><b>${fmtMoney(tot)}</b></div>`);
}
function provDiaHTML(dia, k, hoyDia) {
  const { cs, tot, todos } = provDia(k, dia), ref = 'd:' + dia, open = provAbierto.has(ref), f = new Date(state.month.year, state.month.month, dia);
  const n = cs.length, txt = n ? plural(n, 'pago', 'pagos') : f.getDay() === 0 ? 'Libre' : '—';
  const cuerpo = open ? `<div class="pr-body">${provConceptosHTML(k, dia, cs, tot)}</div>` : '';
  return `<div class="pr-card${open ? ' open' : ''}${todos ? ' hecho' : ''}${dia === hoyDia ? ' hoy' : ''}" data-ref="${ref}">
    <button type="button" class="pr-head" data-action="pr-toggle" data-ref="${ref}" aria-expanded="${open}"><span class="pr-f"><b>${dia}</b><small>${DIAS[f.getDay()].slice(0, 3)}</small></span><span class="pr-cn"><b${n ? '' : ' class="mut"'}>${txt}</b></span><span class="pr-mo">${tot && !open ? fmtMoney(tot) : ''}</span><span class="pr-chev">${CHEV}</span></button>${cuerpo}</div>`;
}
/* Encabezado ordenable de las tablas de Inicio y General: un toque ordena de mayor a menor, otro de menor a mayor. */
function provHead(cols) {
  const { col, asc } = state.provSort;
  return cols.map(([k, l]) => `<span><button type="button" class="pr-sort${col === k ? ' on' : ''}" data-action="pr-sort" data-col="${k}" aria-label="Ordenar por ${l.toLowerCase()}${col === k ? (asc ? ', de menor a mayor' : ', de mayor a menor') : ''}">${l}${col === k ? `<i aria-hidden="true">${asc ? '▲' : '▼'}</i>` : ''}</button></span>`).join('');
}
/* Tabla de días del mes (la usan Provisión y Calendario). `abrir` = día que se despliega, p. ej. el que se toca en el calendario. */
function provTablaHTML(abrir) {
  const { year, month } = state.month, k = pv.mesKey(year, month), n = nDiasMes();
  const hoyDia = year === HOY.getFullYear() && month === HOY.getMonth() ? HOY.getDate() : 0;
  if (provIniciado !== k) { provIniciado = k; provAbierto.clear(); if (hoyDia) provAbierto.add('d:' + hoyDia); }
  if (abrir) provAbierto.add('d:' + abrir);
  provPlan = calcularPlan(); provPagados = calcularPagados();
  const dias = [];
  const todos = ['pagado', 'porvencer', 'ya'].every(x => state.provF.includes(x));
  const ds = [];
  for (let d = 1; d <= n; d++) { const x = provDia(k, d); if (todos || x.cs.length) ds.push({ d, n: x.cs.length, tot: x.tot }); }
  const { col, asc } = state.provSort, key = col === 'pagos' ? 'n' : col === 'monto' ? 'tot' : 'd';
  ds.sort((a, b) => ((a[key] - b[key]) || (a.d - b.d)) * (asc ? 1 : -1));
  ds.forEach(x => dias.push(provDiaHTML(x.d, k, hoyDia)));
  if (!dias.length) return `<div class="empty"><strong>Sin pagos</strong>Enciende algún mosaico.</div>`;
  return `<div class="pr-tabla"><div class="pr-dh g">${provHead([['fecha', 'FECHA'], ['pagos', 'PAGOS'], ['monto', 'MONTO']])}<span></span></div>${dias.join('')}${provResumen().pie}</div>`;
}
/* Tabla en formato Inicio: un pago por fila con su estatus (−11 d atrasado, en 14 d por vencer); los mosaicos encendidos filtran. */
/* Pagos que salen con los mosaicos encendidos y su monto (los usan el pie de Inicio y el de General): un pago sale por su saldo si Pendiente/Atrasados están
   encendidos, y por lo abonado si Pagado está encendido (también los abonos parciales). */
function provResumen(deDia = false) {
  const F = state.provF, { base } = metasInicio();
  const pendOn = m => m.pendiente > 0 && F.includes(daysFromToday(m.date) < 0 ? 'ya' : 'porvencer'), pagOn = m => F.includes('pagado') && m.abo > 0;
  const monto = m => pendOn(m) ? m.pendiente : m.abo;
  /* deDia (Lista, v305): con un día elegido en el calendario solo salen los pagos que vencen ese día; el pie suma solo esos. */
  const items = base.filter(m => (pendOn(m) || pagOn(m)) && (!deDia || !state.calDia || m.fecha === state.calDia));
  return { base, pendOn, monto, items, pie: `<div class="pr-pie"><span>${plural(items.length, 'pago', 'pagos')} · ${items.some(pendOn) ? 'por pagar' : 'pagado'}</span><b>${fmtMoney(items.reduce((t, m) => t + monto(m), 0))}</b></div>` };
}
/* Filas de pagos con su palomita (formato Lista): los del mes entero con el orden de los encabezados (sin día elegido) o solo los que vencen el día elegido (bloque «Vencen este día»). */
function provPagosHTML(deDia) {
  const { base, pendOn, monto, items: sinOrden, pie } = provResumen(deDia);
  const { col, asc } = state.provSort, val = m => col === 'monto' ? monto(m) : col === 'concepto' ? 0 : +m.date;
  const items = sinOrden.slice().sort(deDia ? (a, b) => (a.date - b.date) || String(a.id).localeCompare(String(b.id)) : (a, b) => ((col === 'concepto' ? a.conc.localeCompare(b.conc, 'es') : val(a) - val(b)) || a.date - b.date || String(a.id).localeCompare(String(b.id))) * (asc ? 1 : -1));
  /* Palomita en lugar del lápiz (v301): igual que la de General, registra un abono por el saldo (hoy) y se puede quitar si salió de una palomita; los pagos liquidados
     por otro lado (detalle del pago) salen palomeados y fijos. Para editar, se toca la fila (el detalle trae el lápiz). */
  const k = pv.mesKey(state.month.year, state.month.month), diaHoy = state.month.year === HOY.getFullYear() && state.month.month === HOY.getMonth() ? HOY.getDate() : 0;
  const marcas = pv.marcasDe(prov, k).filter(x => provMarca(k, x.dia, x.id));
  let nh = 0;
  const GRUPO = 'Combustible', enGrupo = m => !deDia && (/^comb-/.test(m.id || '') || m.conc === GRUPO), gr = items.filter(enGrupo), agrupa = gr.length >= 3, abierto = provAbierto.has('grp');
  const filas = items.map((m, i) => {
    const mk = marcas.find(x => x.id === m.id), hecho = m.pendiente <= 0 || !!mk, dia = mk ? mk.dia : (diaHoy || m.date.getDate());
    if (hecho) nh++;
    const quitable = hecho && !mk && (m.pagos || []).some(q => q.monto > 0);
    const ck = hecho && !mk ? (quitable ? `<span class="pr-ck" role="checkbox" tabindex="0" aria-checked="true" data-action="pr-qa" data-id="${esc(m.id)}" aria-label="Quitar abono de ${esc(m.conc)}"></span>` : `<span class="pr-ck" role="checkbox" aria-checked="true" aria-disabled="true" aria-label="${esc(m.conc)} pagado"></span>`) : `<span class="pr-ck" role="checkbox" tabindex="0" aria-checked="${hecho}" data-action="pr-mk" data-dia="${dia}" data-id="${esc(m.id)}" data-monto="${mk ? mk.monto : m.pendiente}" aria-label="${hecho ? 'Quitar abono de' : 'Marcar como pagado'} ${esc(m.conc)}"></span>`;
    const ok = !pendOn(m), d = daysFromToday(m.date), v = !ok && m.estado === 'Vencido';
    const marca = ok ? '' : v ? `<small class="a">−${-d} d</small>` : ''; /* v326: sin «hoy» ni «en N d» */
    let cab = '';
    if (agrupa && enGrupo(m) && m === gr[0]) {
      const atr = gr.filter(x => x.estado === 'Vencido' && pendOn(x)).length, totG = gr.reduce((t, x) => t + monto(x), 0);
      cab = `<button type="button" class="pr-ri pr-gr${i % 2 ? ' alt' : ''}" data-cat="${esc(catLabelOf(m.cat))}" data-action="pr-toggle" data-ref="grp" aria-expanded="${abierto}"><span class="pr-f"><b>${m.date.getDate()}</b><small>${MESES_CORTO[m.date.getMonth()]}</small></span><span class="pr-cn"><b>${esc(GRUPO)}</b>${atr ? `<small class="a">${atr} atrasados</small>` : ''}</span><span class="pr-mo">${fmtMoney(totG)}</span><span class="pr-chev">${CHEV}</span></button>`;
    }
    if (agrupa && enGrupo(m) && !abierto) return cab;
    return cab + `<button type="button" class="pr-ri${agrupa && enGrupo(m) ? ' sub' : ''}${v ? ' v' : ''}${ok ? ' ok' : ''}${i % 2 ? ' alt' : ''}" data-cat="${esc(catLabelOf(m.cat))}" data-action="pr-det" data-id="${esc(m.id)}"><span class="pr-f"><b>${m.date.getDate()}</b><small>${MESES_CORTO[m.date.getMonth()]}</small></span><span class="pr-cn"><b>${esc(m.conc)}</b>${marca}</span><span class="pr-mo">${fmtMoney(monto(m))}</span>${ck}</button>`;
  }).join('');
  return { base, filas, n: items.length, nh, ids: new Set(items.map(m => m.id)), tot: items.reduce((t, m) => t + monto(m), 0), pie };
}
/* Tabla en formato Lista (v307): un pago por fila con su estatus (−11 d atrasado, en 14 d por vencer); los mosaicos encendidos filtran. */
function provListaHTML() {
  const { base, filas, n, pie } = provPagosHTML(false);
  if (!n) return `<div class="empty"><strong>Sin pagos</strong>${base.length ? 'Enciende algún mosaico.' : 'Anota un pago con el botón +.'}</div>`;
  return `<div class="pr-tabla"><div class="pr-dh">${provHead([['fecha', 'FECHA'], ['concepto', 'CONCEPTO'], ['monto', 'MONTO']])}<span></span></div>${filas}${pie}</div>`;
}
/* Tabla única de General (v306): el mes en formato Lista (v307); con un día elegido en el calendario, solo ese día en dos bloques (lo que vence y lo que se aparta). */
function provDiaElegidoHTML(k, dia) {
  /* v308: sin duplicados. «Hoy / Vencen este día» trae los pagos que vencen ese día; «Por apartar (próximos)» trae solo lo demás (lo ya mostrado arriba no se repite).
     Cada bloque cierra con su conteo (hechos/total) y su monto. */
  const f = new Date(state.month.year, state.month.month, dia), v = provPagosHTML(true), x = provDia(k, dia, v.ids);
  const nombre = state.calDia === toISO(HOY) ? 'Hoy' : 'Vencen este día';
  const aparta = x.cs.length ? `<div class="pr-card open"><div class="pr-body">${provConceptosHTML(k, dia, x.cs, x.tot, true)}</div></div>` : `<div class="pr-nada">Nada más por apartar este día.</div>`;
  return `<div class="pr-tabla"><div class="pr-fl"><b>${DIAS[f.getDay()].slice(0, 3)} ${dia} ${MESES_CORTO[f.getMonth()]}</b><button type="button" data-action="cal-dia" data-dia="${state.calDia}">Quitar filtro</button></div>
    <div class="pr-bn"><span>${nombre}${v.n && v.nh === v.n ? ' · todo pagado' : ''}</span></div>${v.n ? v.filas : `<div class="pr-nada">Nada vence este día.</div>`}
    ${v.n ? `<div class="pr-pie cnt"><span>${v.nh}/${plural(v.n, 'pago', 'pagos')}</span><b>${fmtMoney(v.tot)}</b></div>` : ''}
  </div><div class="pr-tabla">
    <div class="pr-bn"><span>Por apartar (próximos)</span><span>${x.cs.length ? `<b>${fmtMoney(x.tot)}</b>` : ''}</span></div>${aparta}
    ${x.cs.length ? `<div class="pr-pie cnt"><span>${x.nh}/${plural(x.cs.length, 'apartado', 'apartados')}</span><b>${fmtMoney(x.tot)}</b></div>` : ''}</div>`;
}
function provUnificadaHTML() {
  const k = pv.mesKey(state.month.year, state.month.month), sel = state.calDia && state.calDia.slice(0, 7) === k ? +state.calDia.slice(8) : 0;
  return sel ? provDiaElegidoHTML(k, sel) : provListaHTML();
}
function renderProvision() {
  /* Arriba los mosaicos de Inicio, luego el calendario (sin su fila de mes) y la tabla de días. */
  $('#kpi-dash').innerHTML = inicioMosaicosHTML(); $('#kpi-dash').hidden = false;
  $('#list-caption').textContent = 'General'; $('#list-count').textContent = '';
  const base = monthItems(); calEscala(base);
  provPlan = calcularPlan(); provPagados = calcularPagados();  /* el calendario muestra lo que se aparta cada día */
  const cal = calendarioHTML({ base, items: base }, calPie(), state.provCorto, true).replace(/^<div class="pv-head">[\s\S]*?<\/div>\s*/, '');
  $('#list').innerHTML = cal + provUnificadaHTML();
  uiGuardar();
}
/* Repinta la pantalla que muestra la tabla de días. */
const repintarProv = () => (state.view === 'calendario' ? renderCalendario() : renderProvision());
/* Marcar = abonar al pago lo que se apartó (se ve en la tabla de Inicio); desmarcar = quitar ese abono. */
/* La palomita pide confirmar antes de registrar (o quitar) el abono. */
function provConfirmar(dia, id, monto) {
  const k = pv.mesKey(state.month.year, state.month.month), m = movimientos.find(x => x.id === id);
  if (!m) return;
  const quita = !!provMarca(k, dia, id), x = quita ? provMarca(k, dia, id) : null, cant = quita ? x.monto : Math.min(monto, r2(m.imp - m.abo));
  if (!quita && !(cant > 0)) { toast('Este pago ya está liquidado'); return; }
  openSheet(quita ? 'Quitar abono' : 'Confirmar abono', `<p class="note">${quita ? 'Se quita el abono de' : 'Se registra un abono a'} <b>${esc(m.conc)}</b>.</p>
    <p class="pr-conf">${fmtMoney(cant)}</p>
    <div class="btn-row"><button type="button" class="btn btn-soft" data-action="close-sheet">Cancelar</button><button type="button" class="btn ${quita ? 'btn-danger' : 'btn-primary'}" data-action="pr-mk-si" data-dia="${dia}" data-id="${esc(id)}" data-monto="${monto}">${quita ? 'Quitar abono' : 'Abonar ' + fmtMoney(cant)}</button></div>`);
}
async function provMarcar(dia, id, monto) {
  const k = pv.mesKey(state.month.year, state.month.month), m = movimientos.find(x => x.id === id);
  if (!m) return;
  const x = provMarca(k, dia, id);
  if (x) {
    const i = (m.pagos || []).findIndex(q => q.t === x.t);
    if (i >= 0) { const [q] = m.pagos.splice(i, 1); if (q.t) sync.marcarBorrado(`p:${q.t}`); syncAbo(m); }
    pv.ponerMarca(prov, k, dia, id, null);
  } else {
    const falta = r2(m.imp - m.abo), abono = r2(Math.min(monto, falta));
    if (!(abono > 0)) { toast('Este pago ya está liquidado'); return; }
    const t = Date.now();
    (m.pagos = m.pagos || []).push({ fecha: toISO(HOY), monto: abono, quien: quienDef(), t });
    syncAbo(m);
    pv.ponerMarca(prov, k, dia, id, { t, monto: abono });
  }
  provGuardar();
  if (!(await persist(m))) toast('No se pudo guardar en este dispositivo');
  render();
}
/* Quitar un abono que no salió de una palomita (se pagó por el detalle, etc.): la palomita de las dos tablas lo revoca. Con `t`/`i` (tabla General, una fila por abono)
   quita ese abono; sin ellos (tabla Inicio, una fila por pago) quita el último abono del pago. Si el abono venía de una palomita, también se suelta su marca. */
function provAbonoDe(m, t, i) {
  const ps = m.pagos || [];
  if (t) { const j = ps.findIndex(q => String(q.t) === t); if (j >= 0) return j; }
  if (i != null && i !== '' && ps[+i]) return +i;
  for (let j = ps.length - 1; j >= 0; j--) if (ps[j].monto > 0) return j;
  return -1;
}
function provQuitarConfirmar(id, t, i) {
  const m = movimientos.find(x => x.id === id);
  if (!m) return;
  const j = provAbonoDe(m, t, i);
  if (j < 0) { toast('No hay abonos que quitar'); return; }
  const q = m.pagos[j];
  openSheet('Quitar abono', `<p class="note">Se quita el abono de <b>${esc(m.conc)}</b>.</p>
    <p class="pr-conf">${fmtMoney(q.monto)}</p>
    <div class="btn-row"><button type="button" class="btn btn-soft" data-action="close-sheet">Cancelar</button><button type="button" class="btn btn-danger" data-action="pr-qa-si" data-id="${esc(id)}" data-t="${q.t || ''}" data-i="${j}">Quitar abono</button></div>`);
}
async function provQuitar(id, t, i) {
  const m = movimientos.find(x => x.id === id);
  if (!m) return;
  const j = provAbonoDe(m, t, i);
  if (j < 0) return;
  const [q] = m.pagos.splice(j, 1);
  if (q.t) {
    sync.marcarBorrado(`p:${q.t}`);
    Object.keys(prov.marcas).forEach(k => pv.marcasDe(prov, k).filter(x => x.t === q.t).forEach(x => pv.ponerMarca(prov, k, x.dia, x.id, null)));
  }
  syncAbo(m);
  provGuardar();
  if (!(await persist(m))) toast('No se pudo guardar en este dispositivo');
  render();
}
function provAccion(a, t) {
  const ref = t.dataset.ref, k = pv.mesKey(state.month.year, state.month.month);
  switch (a) {
    case 'pr-toggle': provAbierto.has(ref) ? provAbierto.delete(ref) : provAbierto.add(ref); repintarProv(); return;
    case 'pr-mk': provConfirmar(+t.dataset.dia, t.dataset.id, +t.dataset.monto); return;
    case 'pr-mk-si': closeSheet(); provMarcar(+t.dataset.dia, t.dataset.id, +t.dataset.monto); return;
    case 'pr-qa': provQuitarConfirmar(t.dataset.id, t.dataset.t, t.dataset.i); return;
    case 'pr-qa-si': closeSheet(); provQuitar(t.dataset.id, t.dataset.t, t.dataset.i); return;
    case 'pr-det': openDetail(t.dataset.id); return;
    case 'pr-edit': openForm(t.dataset.id); return;
  }
  provGuardar(); repintarProv();
}

document.addEventListener('input', e => { if (e.target.classList && e.target.classList.contains('pr-mi')) e.target.value = e.target.value.replace(/[^\d.,]/g, ''); });
document.addEventListener('change', e => {
  const t = e.target;
  if (!t.classList || !t.classList.contains('pr-mi')) return;
  pv.ponerMonto(prov, pv.mesKey(state.month.year, state.month.month), +t.dataset.dia, t.dataset.id, t.value);
  provGuardar(); repintarProv();
});

function renderList(groups, caption, countText, emptyKind, baseEmpty) {
  $('#list-caption').textContent = caption;
  $('#list-count').textContent = countText;
  if (groups.length) { $('#list').innerHTML = groups.map(groupHTML).join(''); return; }
  $('#list').innerHTML = baseEmpty
    ? `<div class="empty"><strong>Nada en ${MESES[state.month.month].toLowerCase()}</strong>Agrega el primer pago de este mes.<button type="button" class="btn btn-primary" data-action="add" data-mode="new">Anotar pago</button></div>`
    : `<div class="empty"><strong>Sin resultados</strong>Prueba con otro filtro.</div>`;
}

/* =========================================================
   Render maestro
   ========================================================= */
function render() {
  refrescarHoy();
  const hoyIdx = HOY.getFullYear() * 12 + HOY.getMonth();
  generarRepetidos(hoyIdx + 1);
  const isP = state.view === 'perfil', isN = state.view === 'analisis', isV = state.view === 'provisional', isC = state.view === 'calendario', isR = state.view === 'provision';
  document.body.dataset.view = state.view;
  ['.hero', '.list-head', '#list'].forEach(sel => { $(sel).hidden = isP; });
  $('#perfil').hidden = !isP;
  $$('#view-switch .nav-btn').forEach(b => { if (b.dataset.view === state.view) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current'); });
  $('#month-label').disabled = true;
  $('.controls').hidden = true;
  $('#seg').hidden = true;
  const addBtn = $('.nav-add'), addLabel = isN || isV || isC || isR ? 'Agregar pago o abono' : 'Agregar meta o ahorro';
  addBtn.setAttribute('aria-label', addLabel); addBtn.title = addLabel;

  if (isP) {
    $('#search-bar').hidden = true;
    $('#month-text').textContent = 'Ajustes';
    renderPerfil();
  } else if (isR) {
    $('#search-bar').hidden = true;
    $('#month-text').textContent = 'General';
    renderProvision();
  } else if (isC) {
    $('#search-bar').hidden = true;
    $('#month-text').textContent = 'Calendario';
    renderCalendario();
  } else if (isV) {
    $('#search-bar').hidden = true;
    $('#month-text').textContent = 'Inicio';
    renderProvisional();
  } else if (isN) {
    $('#search-bar').hidden = true;
    $('#month-text').textContent = 'Análisis';
    renderAnalisis();
  }
  uiGuardar();
}

/* =========================================================
   Hojas (bottom sheets)
   ========================================================= */
const sheet = { el: $('#sheet'), panel: $('#sheet-panel'), body: $('#sheet-body'), title: $('#sheet-title'), ctx: null, last: null };

/* Con la hoja abierta, el resto de la página queda inerte: el foco no se escapa del diálogo. */
const setInert = on => $$('.app, .bottom-nav').forEach(el => { el.inert = on; });

function openSheet(title, html) {
  /* Un aviso a medias (p. ej. Deshacer) no debe quedar tapando o interceptando toques de la hoja. */
  clearTimeout(toastTimer); $('#toast').classList.remove('show');
  if (sheet.el.hidden) sheet.last = document.activeElement;
  sheet.title.textContent = title;
  $$('.sheet-head [data-head]').forEach(b => b.remove());
  sheet.body.innerHTML = html;
  sheet.body.scrollTop = 0;
  sheet.el.hidden = false;
  setInert(true);
  document.body.style.overflow = 'hidden';
}
function closeSheet() {
  if (sheet.el.hidden) return;
  sheet.el.hidden = true;
  sheet.ctx = null;
  document.body.style.overflow = '';
  setInert(false);
  if (sheet.last && document.contains(sheet.last)) { try { sheet.last.focus({ preventScroll: true }); } catch (e) {} }
  if (state.view === 'perfil') renderPerfil();
  if (state.view === 'provisional') renderProvisional();
  if (state.view === 'calendario') renderCalendario();
  if (state.view === 'provision') renderProvision();
  if (recargaPendiente) recargarDatos();
  setTimeout(autoSincronizar, 500);
}

let toastTimer;
function toast(msg, action) {
  const t = $('#toast');
  t.textContent = msg;
  if (action) {
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'toast-btn'; b.textContent = action.label;
    b.addEventListener('click', () => { clearTimeout(toastTimer); t.classList.remove('show'); action.run(); });
    t.append(b);
  }
  t.classList.toggle('has-action', !!action);
  t.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('show'), action ? 6000 : 2200);
}

/* Error de formulario: texto en la alerta, campo marcado y con el foco */
function formError(errId, fieldId, msg) {
  $$('[aria-invalid]', sheet.body).forEach(el => el.removeAttribute('aria-invalid'));
  $('#' + errId).textContent = msg;
  const el = $('#' + fieldId);
  el.setAttribute('aria-invalid', 'true');
  el.setAttribute('aria-describedby', errId);
  el.focus();
}

/* ----- Detalle ----- */
function historialHTML(m) {
  const ps = (m.pagos || []).map((x, i) => ({ ...x, i })).sort((x, y) => (y.fecha ? parseDate(y.fecha) : 0) - (x.fecha ? parseDate(x.fecha) : 0));
  if (!ps.length) return { n: 0, html: '<p class="acc-vacio">Todavía no hay abonos.</p>' };
  const lapiz = '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/></svg>';
  const { por, sin } = porPersona(ps), conQuien = ps.some(x => PERSONAS[x.quien]);
  const reparto = conQuien ? `<div class="ap-det">${aportesBar(por, r2(m.abo - sin))}<div class="ap-ley">${Object.entries(PERSONAS).map(([k, n]) => `<span>${avatar(k)}${n} <b>${fmtMoney(por[k])}</b></span>`).join('')}</div>${sin ? `<small>Sin asignar: ${fmtMoney(sin)}</small>` : ''}</div>` : '';
  return { n: ps.length, html: `${reparto}
    ${ps.map(x => `<button type="button" class="hist-row" data-action="abono-edit" data-idx="${x.i}" aria-label="Editar abono de ${fmtMoney(x.monto)}${PERSONAS[x.quien] ? ' de ' + PERSONAS[x.quien] : ''}"><span class="hist-q">${avatar(x.quien)}${x.fecha ? fmtDateFull(x.fecha) : 'Sin fecha'}</span><b>${fmtMoney(x.monto)}${lapiz}</b></button>`).join('')}` };
}

/* Editar o eliminar un abono del historial; el pendiente y el estatus se recalculan solos. */
function openAbonoEdit(id, idx) {
  const m = movimientos.find(x => x.id === id), p = m && (m.pagos || [])[idx];
  if (!p) return;
  const max = r2(m.imp - (m.abo - p.monto));
  sheet.ctx = { type: 'abono-edit', id, idx };
  openSheet('Editar abono', `
    <form id="abono-edit-form" novalidate>
      <div class="two-col">
        <div><label for="ae-monto">Monto</label><input id="ae-monto" type="number" inputmode="decimal" min="0" step="0.01" value="${p.monto}"></div>
        <div><label for="ae-fecha">Fecha</label><input id="ae-fecha" type="date" value="${p.fecha || ''}"></div>
      </div>
      ${quienHTML(PERSONAS[p.quien] ? p.quien : null)}
      <p class="hint">Máximo: ${fmtMoney(max)}</p>
      <p class="form-error" id="ae-error" role="alert"></p>
      <div class="fbtns edit">
        <button type="button" class="btn btn-soft" data-action="abono-back">Cancelar</button>
        <button type="button" class="btn btn-danger" data-action="abono-del">Eliminar</button>
        <button type="submit" class="btn btn-primary">Guardar</button>
      </div>
    </form>`);
  sheet.panel.focus({ preventScroll: true });
}

function submitAbonoEdit() {
  const { id, idx } = sheet.ctx;
  const m = movimientos.find(x => x.id === id), p = m && (m.pagos || [])[idx];
  if (!p) return;
  const monto = peso(parseFloat($('#ae-monto').value));
  const fecha = $('#ae-fecha').value;
  const max = r2(m.imp - (m.abo - p.monto));
  const err = !(monto > 0) ? 'Escribe un monto mayor a 0.'
    : monto > max ? `Máximo ${fmtMoney(max)}, que es lo que permite el total.`
    : !fecha && p.fecha ? 'Selecciona la fecha.' : '';
  if (err) { formError('ae-error', monto > 0 && monto <= max ? 'ae-fecha' : 'ae-monto', err); return; }
  p.monto = monto; p.fecha = fecha || null;
  const qb = $('.quien [aria-pressed=true]'); if (qb) p.quien = qb.dataset.q;
  syncAbo(m);
  finish(m, 'Abono actualizado');
}

function conceptoHTML(m) {
  const k = llaveC(m), anio = m.fecha.slice(0, 4);
  const grupo = movimientos.filter(x => llaveC(x) === k && x.fecha.slice(0, 4) === anio).sort(byFecha);
  if (grupo.length < 2) return null;
  const total = sum(grupo, 'imp');
  const ult = grupo.filter(x => x.id !== m.id && x.abo >= x.imp).pop();
  const sig = grupo.find(x => x.id !== m.id && x.fecha > m.fecha && x.abo < x.imp);
  const fila = (t, v) => `<div class="hist-row"><span>${t}</span><b>${v}</b></div>`;
  return { n: grupo.length, html: `
    ${fila('Total del año', fmtMoney(total))}${fila('Promedio por pago', fmtMoney(Math.round(total / grupo.length * 100) / 100))}
    ${ult ? fila('Último pagado', `${fmtDate(ult.fecha)} · ${fmtMoney(ult.imp)}`) : ''}${sig ? fila('Siguiente', `${fmtDate(sig.fecha)} · ${fmtMoney(sig.imp)}`) : ''}` };
}

function openDetail(id) {
  const raw = movimientos.find(m => m.id === id);
  if (!raw) return;
  const m = procesar(raw), i = gastoInfo(m), c = catOf(m.cat);
  const ab = historialHTML(m), co = conceptoHTML(m);
  const acc = (key, titulo, n, html) => `<button type="button" class="acc" data-action="acc" aria-expanded="false" aria-controls="acc-${key}"><b>${titulo}</b><span>${n} ›</span></button><div class="acc-p" id="acc-${key}" hidden>${html}</div>`;
  const accion = i.done
    ? '<button type="button" class="btn btn-soft" data-action="reopen">Deshacer último abono</button>'
    : `<form id="abono-form" class="d-form" novalidate>
        <div class="two-col">
          <div class="d-col"><label class="q-lab" for="abono">Monto</label><label class="fld" for="abono"><span>$</span><input id="abono" type="text" inputmode="decimal" autocomplete="off" value="${i.pend}"></label></div>
          <div class="d-col"><label class="q-lab" for="abono-fecha">Fecha</label><label class="fld" for="abono-fecha"><input id="abono-fecha" type="date" value="${toISO(HOY)}"></label></div>
        </div>
        ${quienHTML(quienDef())}
        <p class="form-error" id="abono-error" role="alert"></p>
        <button type="submit" class="btn btn-primary" id="abono-btn">Pagar ${fmtMoney(i.pend)}</button>
      </form>`;
  sheet.ctx = { type: 'detail', id, pend: i.pend };
  openSheet(m.conc, `
    <div class="d-meta">
      <span class="d-pill">${catIcon(c)}${esc(c.id)}</span>
      <span class="d-pill">${svg('<rect x="3.5" y="5" width="17" height="15" rx="3"/><path d="M3.5 10h17M8 3v4M16 3v4"/>')}${fmtDateFull(m.fecha)}</span>
      ${m.repite && m.serie ? `<span class="d-pill">${svg(REP_PATH)}${FREQS[freqOf(m)].label}</span>` : ''}
      <span class="d-pill st-${i.tone}">${i.text}</span>
    </div>
    <div class="d-big"><span class="q-lab">${i.done ? 'Total' : 'Pendiente'}</span><b>${fmtMoney(i.done ? m.imp : i.pend)}</b><small>de ${fmtMoney(m.imp)} · abonado ${fmtMoney(m.abo)}</small></div>
    ${accion}
    ${acc('ab', 'Historial de abonos', ab.n, ab.html)}
    ${co ? acc('co', `Historial de «${esc(m.conc)}»`, plural(co.n, 'pago', 'pagos'), co.html) : ''}
    <button type="button" class="btn btn-danger d-del" data-action="delete">Eliminar pago</button>`);
  /* El lápiz de la cabecera edita el pago. */
  $('.sheet-head .icon-btn').insertAdjacentHTML('beforebegin', `<button type="button" class="icon-btn" data-head="1" data-action="edit" aria-label="Editar pago">${svg('<path d="M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/>')}</button>`);
  sheet.panel.focus({ preventScroll: true });
}

/* Deja visible lo recién guardado: limpia filtro/búsqueda que lo esconderían y abre su grupo. */
function reveal(raw) {
  const d = parseDate(raw.fecha); state.month = { year: d.getFullYear(), month: d.getMonth() };
  if (state.filter.length && !state.filter.some(f => pasaFiltro(procesar(raw), f))) state.filter = [];
  const q = state.search.trim().toLowerCase();
  if (q && !`${raw.conc} ${raw.cat}`.toLowerCase().includes(q)) {
    state.search = ''; $('#search').value = ''; $('#search-bar').hidden = true;
  }
  state.open[state.grouping === 'urgencia' ? `u|${urgenciaKey(procesar(raw))}` : `c|${catOf(raw.cat).id}`] = true;
}

async function finish(raw, msg, otro = false) {
  const ok = await persist(raw);
  /* Al guardar una serie, no pintar la pantalla hasta que sus ocurrencias estén guardadas
     y volver a leer IndexedDB. Así la vista usa la misma lista persistida, no una copia vieja. */
  if (raw.serie && raw.repite) {
    await seriesWrite;
    try {
      movimientos = (await db.all('movimientos')).sort(byFecha);
    } catch (e) { /* conservar la lista en memoria si falla la lectura */ }
  }
  reveal(raw);
  /* Pago nuevo: la hoja queda vacía para anotar el siguiente sin volver a abrirla. */
  if (otro) (sheet.ctx && sheet.ctx.type === 'rapido' ? openRapido() : openForm(null)); else closeSheet();
  render();
  const row = !otro && $$('.row, .pt-row').find(r => r.dataset.id === raw.id);
  if (row) { row.scrollIntoView({ block: 'center', behavior: 'smooth' }); row.classList.add('flash'); }
  toast(ok ? msg : 'No se pudo guardar en este dispositivo');
}

function submitAbono() {
  const { id } = sheet.ctx;
  const m = movimientos.find(x => x.id === id);
  if (!m) return;
  const monto = peso(parseFloat($('#abono').value.replace(',', '.')));
  const fecha = $('#abono-fecha').value;
  const falta = r2(m.imp - m.abo);
  const err = !(monto > 0) ? 'Escribe un monto mayor a 0.'
    : monto > falta ? `Máximo ${fmtMoney(falta)}, que es lo que falta.`
    : !fecha ? 'Selecciona la fecha del pago.' : '';
  if (err) { formError('abono-error', monto > 0 && monto <= falta ? 'abono-fecha' : 'abono', err); return; }
  (m.pagos = m.pagos || []).push({ fecha, monto, quien: quienSel(), t: Date.now() });
  syncAbo(m);
  finish(m, m.abo >= m.imp ? 'Pagado por completo' : `Abono registrado: ${fmtMoney(monto)}`);
}

/* ----- Anotar pago o editar: (+) ----- */
const isDirty = () => { const c = sheet.ctx; return !!(c && c.type === 'form' && !c.id && ($('#f-conc').value.trim() || $('#f-imp').value)); };
function dismissDiscard() { const b = $('#discard'); if (b) b.remove(); const f = $('#f-conc'); if (f) f.focus(); }
function askDiscard(onYes) {
  if ($('#discard')) { dismissDiscard(); return; }
  if (!isDirty()) { onYes(); return; }
  const box = document.createElement('div');
  box.id = 'discard'; box.className = 'discard';
  box.setAttribute('role', 'alertdialog'); box.setAttribute('aria-labelledby', 'discard-t');
  box.innerHTML = `<p id="discard-t">¿Descartar lo que escribiste?</p><div class="btn-row"><button type="button" class="btn btn-soft" data-action="discard-no">Seguir editando</button><button type="button" class="btn btn-danger" data-action="discard-yes">Descartar</button></div>`;
  sheet.discard = onYes;
  sheet.body.prepend(box);
  sheet.body.scrollTop = 0;
  $('[data-action=discard-no]', box).focus();
}
function requestClose() { askDiscard(closeSheet); }

/* ----- Formulario ----- */
function defaultDate() {
  if (isCurrentMonth()) return toISO(HOY);
  return toISO(new Date(state.month.year, state.month.month, 1));
}

/* Conceptos que ya existen (por nombre): categoría y importe más usados para sugerirlos al escribir. */
function sugerencias(texto) {
  const q = llave(texto);
  if (!q) return [];
  const g = new Map();
  for (const x of movimientos.slice().sort(byFecha)) {
    if (!llave(x.conc).includes(q)) continue;
    const k = llaveC(x);
    const e = g.get(k) || { nombre: x.conc, cat: x.cat, n: 0, imps: new Map() };
    e.nombre = x.conc; e.cat = x.cat; e.n++;
    e.imps.set(x.imp, { n: ((e.imps.get(x.imp) || {}).n || 0) + 1, ult: e.n });
    g.set(k, e);
  }
  return [...g.values()].map(e => ({ ...e, imp: [...e.imps.entries()].sort((a, b) => b[1].n - a[1].n || b[1].ult - a[1].ult)[0][0] })).sort((a, b) => b.n - a.n).slice(0, 4);
}
const DATE_CHIPS = [['Ayer', -1], ['Hoy', 0], ['Mañana', 1]];
const addDays = (n) => toISO(new Date(HOY.getFullYear(), HOY.getMonth(), HOY.getDate() + n));

/* ---- Anotar rápido (v205): una línea «super 850»; todo lo demás sale por defecto ---- */
/* Monto = el último número de la línea; concepto = el resto del texto. */
function parsearLinea(txt) {
  const t = String(txt || '').replace(/\$/g, ' ');
  const nums = [...t.matchAll(/\d[\d,]*(?:\.\d+)?|\.\d+/g)];
  if (!nums.length) return { conc: t.replace(/\s+/g, ' ').trim(), imp: 0 };
  const m = nums[nums.length - 1];
  const imp = peso(parseFloat(m[0].replace(/,/g, '')) || 0);
  const conc = (t.slice(0, m.index) + ' ' + t.slice(m.index + m[0].length)).replace(/\s+/g, ' ').trim();
  return { conc, imp };
}
/* Lo que más se repite: nombre + categoría, con el monto más usado. */
function frecuentes() {
  const g = new Map();
  for (const x of movimientos.slice().sort(byFecha)) {
    const k = llaveC(x), e = g.get(k) || { nombre: x.conc, n: 0, imps: new Map() };
    e.nombre = x.conc; e.n++; e.imps.set(x.imp, (e.imps.get(x.imp) || 0) + 1);
    g.set(k, e);
  }
  return [...g.values()].sort((a, b) => b.n - a.n).slice(0, 5)
    .map(e => ({ nombre: e.nombre, imp: [...e.imps.entries()].sort((a, b) => b[1] - a[1])[0][0] }));
}
function openRapido() {
  const last = lsGet(KEYS.cat);
  const cat = CATS.some(c => catString(c) === last) ? last : catString(CATS.find(c => c.id === 'Personal'));
  sheet.ctx = { type: 'rapido', cat, catElegida: false, panel: false, off: 0, pagado: true, resp: Object.keys(PERSONAS).length ? miPersona() : '', fr: frecuentes() };
  openSheet('Anotar gasto', `
    <form id="rapido-form" class="r-form" novalidate autocomplete="off">
      <label class="r-linea" for="r-linea"><input id="r-linea" type="text" autocomplete="off" autocapitalize="sentences" enterkeyhint="done" placeholder="Ej. súper 850" aria-label="Concepto y monto"></label>
      <div id="r-prev" class="r-prev" aria-live="polite"></div>
      <p class="form-error" id="r-error" role="alert"></p>
      <button type="submit" class="btn btn-primary" id="r-guardar" disabled>Guardar</button>
      <button type="button" class="r-mas" data-action="r-mas">Más opciones (repetir, fecha, abono)</button>
    </form>`);
  pintarRapido();
  sheet.panel.focus({ preventScroll: true });
  requestAnimationFrame(() => { const i = $('#r-linea'); if (i) i.focus(); });
}
/* Qué entendió de la línea: pastillas que se tocan solo para cambiar algo. */
function pintarRapido() {
  const c = sheet.ctx, prev = $('#r-prev');
  if (!c || c.type !== 'rapido' || !prev) return;
  const { conc, imp } = parsearLinea($('#r-linea').value);
  const hay = conc.length > 0 || imp > 0;
  $('#r-guardar').disabled = !(imp > 0);
  if (!hay) {
    prev.innerHTML = c.fr.length ? `<span class="r-h">Frecuentes</span><div class="r-chips">${c.fr.map(f => `<button type="button" class="r-chip" data-action="r-fr" data-linea="${esc(`${f.nombre} ${f.imp}`)}">${esc(f.nombre)} <small>${fmtMoney(f.imp)}</small></button>`).join('')}</div>` : '';
    return;
  }
  const conocida = conc ? sugerencias(conc).find(x => llave(x.nombre) === llave(conc)) : null;
  const cat = c.catElegida ? c.cat : conocida ? conocida.cat : c.cat;
  const nueva = !conocida && conc.length >= 2 && !c.catElegida;
  const fechaTxt = c.off === -1 ? 'Ayer' : c.off === 1 ? 'Mañana' : 'Hoy';
  prev.innerHTML = `<div class="r-chips">
      <span class="r-chip on">${esc(conc || 'Gasto')} · ${imp > 0 ? fmtMoney(imp) : '$0'}</span>
      <button type="button" class="r-chip" data-action="r-catpanel" aria-expanded="${c.panel || nueva}">${esc(catLabelOf(cat))}</button>
      <button type="button" class="r-chip" data-action="r-fecha">${fechaTxt}</button>
      <button type="button" class="r-chip" data-action="r-pag">${c.pagado ? 'Pagado' : 'Por pagar'}</button>
      ${dosPersonas() && PERSONAS[c.resp] ? `<button type="button" class="r-chip" data-action="r-resp">${avatar(c.resp)}${esc(PERSONAS[c.resp])}</button>` : ''}
    </div>
    ${c.panel || nueva ? `<span class="r-h">${nueva ? 'Categoría (toca una)' : 'Categoría'}</span><div class="r-cats">${CATS.map(k => `<button type="button" class="r-cat" data-action="r-cat" data-cat="${esc(catString(k))}" aria-pressed="${catString(k) === cat}"><svg class="ic" viewBox="0 0 24 24" aria-hidden="true">${k.icon}</svg>${esc(k.id)}</button>`).join('')}</div>` : ''}`;
}
function guardarRapido() {
  const c = sheet.ctx, { conc, imp } = parsearLinea($('#r-linea').value);
  if (!(imp > 0)) { $('#r-error').textContent = 'Escribe también el monto, por ejemplo «súper 850».'; return; }
  const conocida = conc ? sugerencias(conc).find(x => llave(x.nombre) === llave(conc)) : null;
  const cat = c.catElegida ? c.cat : conocida ? conocida.cat : c.cat;
  const nombre = conocida ? conocida.nombre : (conc || 'Gasto');
  const fecha = addDays(c.off);
  const item = { id: Date.now().toString(), fecha, cat, conc: nombre, imp, abo: 0, pagos: [] };
  if (c.resp && PERSONAS[c.resp]) item.resp = c.resp;
  if (c.pagado) { item.pagos.push({ fecha: fecha < toISO(HOY) ? fecha : toISO(HOY), monto: imp, quien: PERSONAS[c.resp] ? c.resp : quienDef(), t: Date.now() }); syncAbo(item); }
  movimientos.push(item); movimientos.sort(byFecha);
  lsSet(KEYS.cat, cat);
  finish(item, `Guardado: ${nombre} ${fmtMoney(imp)}`, false);
}

function openForm(id) {
  const editing = id ? movimientos.find(m => m.id === id) : null;
  if (id && !editing) return;
  const last = lsGet(KEYS.cat);
  const catStr = editing ? editing.cat : (CATS.some(c => catString(c) === last) ? last : catString(CATS.find(c => c.id === 'Personal')));
  const selected = catLabelOf(catStr);

  sheet.ctx = { type: 'form', id: id || null, cat: catStr, pagadoManual: false };
  openSheet(editing ? 'Editar pago' : 'Anotar pago', `
    <form id="form" class="fform qform" novalidate>
      <div class="q-monto"><span aria-hidden="true">$</span><input id="f-imp" type="text" inputmode="decimal" autocomplete="off" placeholder="0" aria-label="Importe" value="${editing ? editing.imp : ''}"></div>
      <div class="f-row2">
        <div class="f-col f-col-c"><label class="q-lab" for="f-conc">Concepto</label><label class="fld" for="f-conc"><input id="f-conc" type="text" autocomplete="off" placeholder="Ej. Tacos" value="${editing ? esc(editing.conc) : ''}"></label></div>
        ${editing ? '' : `<div class="f-col"><span class="q-lab" id="f-paid-l">Pagado</span><label class="f-paid" for="f-paid"><input type="checkbox" class="switch" id="f-paid" role="switch" aria-labelledby="f-paid-l"></label></div>`}
      </div>
      <span class="q-lab" id="f-date-l">Fecha</span>
      <div class="f-dates" role="group" aria-labelledby="f-date-l">
        ${DATE_CHIPS.map(([l, o]) => `<button type="button" class="dchip" data-action="f-date" data-off="${o}" aria-pressed="false">${l}</button>`).join('')}
        <label class="dchip" id="f-otra" aria-pressed="false"><svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><rect x="3.5" y="5" width="17" height="15" rx="3"/><path d="M3.5 10h17M8 3v4M16 3v4"/></svg><span id="f-otra-t">Otra</span><input id="f-fecha" type="date" aria-label="Elegir otra fecha" value="${editing ? editing.fecha : defaultDate()}"></label>
      </div>
      <span class="q-lab" id="f-cat-l">Categoría</span>
      <div class="q-cats" role="radiogroup" aria-labelledby="f-cat-l">${CATS.map(c => `<label class="q-cat"><input type="radio" name="f-cat" value="${c.id}"${c.id === selected ? ' checked' : ''}><span>${catIcon(c)}${esc(c.id)}</span></label>`).join('')}</div>
      ${respHTML(editing ? (PERSONAS[editing.resp] ? editing.resp : '') : miPersona())}
      <div class="rep-card">
        <label class="switch-row" for="f-rep"><span>Se repite</span><input type="checkbox" class="switch" id="f-rep" role="switch"${editing && editing.repite ? ' checked' : ''}></label>
        <div id="f-fin-wrap"${editing && editing.repite ? '' : ' hidden'}>
          <div class="freq-row" role="radiogroup" aria-label="Frecuencia">${Object.entries(FREQS).map(([k, v]) => `<label class="freq-opt"><input type="radio" name="f-freq" value="${k}"${k === (editing ? freqOf(editing) : 'mensual') ? ' checked' : ''}><span>${v.label}</span></label>`).join('')}</div>
          <label class="fin-row" for="f-fin"><span>Termina</span><input id="f-fin" type="date" value="${editing && editing.fin ? editing.fin : ''}"></label>
          <p class="note" id="f-fin-hint"></p>
        </div>
      </div>
      <p class="form-error" id="f-error" role="alert"></p>
      <div class="fbtns${editing ? ' edit' : ' solo'}">
        ${editing ? '<button type="button" class="btn btn-soft" data-action="close-sheet">Cancelar</button><button type="button" class="btn btn-danger" data-action="delete">Eliminar</button>' : ''}
        <button type="submit" class="btn btn-primary">Guardar</button>
      </div>
    </form>`);
  pintarFecha();
  const imp = $('#f-imp'); imp.style.width = Math.max(1, imp.value.length) + 'ch';
  if (editing) sheet.panel.focus({ preventScroll: true }); else imp.focus({ preventScroll: true });
}

/* Marca el atajo de fecha que coincide (o «Otra» con la fecha elegida) y, en un pago nuevo, deja «Pagado» según la fecha:
   hoy o antes = pagado; después = pendiente. Si se tocó el interruptor a mano, ya no se mueve solo. */
function pintarFecha() {
  const v = $('#f-fecha').value;
  let hit = false;
  $$('.f-dates [data-off]').forEach(b => { const on = !!v && v === addDays(+b.dataset.off); b.setAttribute('aria-pressed', String(on)); hit = hit || on; });
  $('#f-otra').setAttribute('aria-pressed', String(!hit));
  $('#f-otra-t').textContent = !hit && v ? fmtDate(v) : 'Otra';
  const paid = $('#f-paid');
  if (paid) {
    if (!sheet.ctx.pagadoManual) paid.checked = !!v && v <= toISO(HOY);
    $('#f-paid-l').textContent = paid.checked ? 'Pagado' : 'No pagado';
  }
  actualizarFin();
}

/* Frecuencia y «Termina»: solo con «Se repite»; el texto dice cuántos pagos serán. */
function actualizarFin() {
  const wrap = $('#f-fin-wrap');
  if (!wrap) return;
  wrap.hidden = !$('#f-rep').checked;
  const fecha = $('#f-fecha').value, fin = $('#f-fin').value, hint = $('#f-fin-hint');
  if (!fin || !fecha) { hint.textContent = 'Se repite hasta que lo detengas.'; return; }
  /* Calendario completo de la serie desde su primer pago; los ya pagados no cuentan como pendientes. */
  const lista = movimientos, id = sheet.ctx.id, prev = id ? lista.find(m => m.id === id) : null;
  const otros = prev && prev.serie ? lista.filter(m => m.serie === prev.serie && m.id !== id).sort(byFecha) : [];
  const inicio = otros.length && otros[0].fecha < fecha ? otros[0].fecha : fecha;
  const d = parseDate(inicio);
  const pagado = new Map(otros.map(m => [m.fecha, m.abo >= m.imp]));
  pagado.set(fecha, prev ? prev.abo >= (parseFloat($('#f-imp').value) || prev.imp) : !!($('#f-paid') && $('#f-paid').checked));
  let n = 0, q = 0;
  const fr = FREQS[$('input[name=f-freq]:checked') ? $('input[name=f-freq]:checked').value : 'mensual'];
  for (let k = 0; k < 2000; k++) {
    const f = fr.dias
      ? new Date(d.getFullYear(), d.getMonth(), d.getDate() + k * fr.dias)
      : new Date(d.getFullYear(), d.getMonth() + k * fr.meses, Math.min(d.getDate(), new Date(d.getFullYear(), d.getMonth() + k * fr.meses + 1, 0).getDate()));
    if (toISO(f) > fin) break;
    n++;
    if (!pagado.get(toISO(f))) q++;
  }
  hint.textContent = !n ? 'La fecha de fin es anterior al vencimiento.' : q === 0 ? (n === 1 ? "Ya está pagado." : `Los ${n} pagos ya están pagados.`) : `${q === 1 ? 'Queda 1 pago' : `Quedan ${q} pagos`} de ${n}`;
}

function submitForm() {
  const { id, cat } = sheet.ctx;
  const fecha = $('#f-fecha').value;
  const imp = peso(parseFloat($('#f-imp').value.replace(',', '.')) || 0);
  /* Si el nombre ya existe, se conserva como estaba escrito (mayúsculas y acentos). */
  const escrito = $('#f-conc').value.trim() || 'Gasto';
  const conc = id ? escrito : (sugerencias(escrito).find(x => llave(x.nombre) === llave(escrito)) || { nombre: escrito }).nombre;
  const list = movimientos;
  const prev = id ? list.find(m => m.id === id) : null;
  if (id && !prev) return;
  const fin = !$('#f-rep').checked ? '' : $('#f-fin').value;
  const freq = $('#f-rep').checked && $('input[name=f-freq]:checked') ? $('input[name=f-freq]:checked').value : 'mensual';
  const err = !fecha ? 'Selecciona una fecha.'
    : (+fecha.slice(0, 4) < 2000 || +fecha.slice(0, 4) > 2100) ? 'Revisa el año de la fecha.'
    : fin && fin < fecha ? 'La fecha de fin no puede ser anterior al vencimiento.'
    : imp < 0 ? 'El monto no puede ser negativo.'
    : imp <= 0 ? 'El importe debe ser mayor a 0.'
    : (prev && imp < prev.abo) ? `El importe no puede ser menor a lo ya abonado (${fmtMoney(prev.abo)}).` : '';
  if (err) { formError('f-error', !fecha ? 'f-fecha' : (fin && fin < fecha) ? 'f-fin' : 'f-imp', err); return; }

  let item;
  if (prev) {
    const concAntes = prev.conc;
    const respAntes = prev.resp || '', resp = respSel();
    item = Object.assign(prev, { fecha, cat, conc, imp });
    if (resp) item.resp = resp; else delete item.resp;
    {
      if ($('#f-rep').checked) { item.repite = true; if (!item.serie) item.serie = item.id; } else delete item.repite;
      if (fin) item.fin = fin; else delete item.fin;
      if (item.serie && fin) {
        const sobran = list.filter(m => m.serie === item.serie && m.fecha > fin && !(m.abo > 0));
        for (const m of sobran) { list.splice(list.indexOf(m), 1); unpersist(m.id); }
      }
      if (item.repite && freq !== 'mensual') item.freq = freq; else delete item.freq;
      /* Repetir, frecuencia y fin valen para toda la serie. */
      if (item.serie) list.filter(m => m.serie === item.serie && m !== item).forEach(m => {
        /* Si se cambió el nombre, las copias siguientes (de fecha posterior) lo toman también. */
        if (conc !== concAntes && m.fecha > item.fecha) m.conc = conc;
        if (resp !== respAntes && m.fecha > item.fecha) { if (resp) m.resp = resp; else delete m.resp; }
        if (item.repite) m.repite = true; else delete m.repite;
        if (item.fin) m.fin = item.fin; else delete m.fin;
        if (item.freq) m.freq = item.freq; else delete m.freq;
        persist(m);
      });
    }
  } else {
    item = { id: Date.now().toString(), fecha, cat, conc, imp, abo: 0, pagos: [] };
    if (respSel()) item.resp = respSel();
    if ($('#f-rep').checked) { item.repite = true; item.serie = item.id; if (fin) item.fin = fin; if (freq !== 'mensual') item.freq = freq; }
    if ($('#f-paid').checked && imp > 0) { item.pagos.push({ fecha: fecha < toISO(HOY) ? fecha : toISO(HOY), monto: imp, quien: quienDef(), t: Date.now() }); syncAbo(item); }
    list.push(item);
    lsSet(KEYS.cat, cat);
  }
  list.sort(byFecha);
  if (item.serie && item.repite) generarSeries(list, 'movimientos', HOY.getFullYear() * 12 + HOY.getMonth() + 1, item.serie);
  finish(item, id ? 'Cambios guardados' : `Guardado: ${conc} ${fmtMoney(imp)}`, !id);
}

/* ----- Selector de mes ----- */
function openMonthPicker() {
  const set = new Set([`${HOY.getFullYear()}-${HOY.getMonth()}`, `${state.month.year}-${state.month.month}`]);
  movimientos.forEach(m => { const d = parseDate(m.fecha); set.add(`${d.getFullYear()}-${d.getMonth()}`); });
  const list = Array.from(set).map(k => { const [y, mo] = k.split('-').map(Number); return { y, mo }; }).sort((a, b) => (a.y * 12 + a.mo) - (b.y * 12 + b.mo));
  const count = (y, mo) => movimientos.filter(m => { const d = parseDate(m.fecha); return d.getFullYear() === y && d.getMonth() === mo; }).length;
  sheet.ctx = { type: 'months' };
  openSheet('Ir a otro mes', `
    <button type="button" class="month-opt today" data-action="pick-today">Ir a hoy<small>${MESES[HOY.getMonth()]} ${HOY.getFullYear()}</small></button>
    ${list.map(x => `<button type="button" class="month-opt" data-action="pick-month" data-year="${x.y}" data-month="${x.mo}" aria-current="${x.y === state.month.year && x.mo === state.month.month}">${MESES[x.mo]} ${x.y}<small>${plural(count(x.y, x.mo), 'pago', 'pagos')}</small></button>`).join('')}`);
  const cur = $('.month-opt[aria-current="true"]', sheet.body);
  if (cur) cur.scrollIntoView({ block: 'center' });
  sheet.panel.focus({ preventScroll: true });
}

/* =========================================================
   Más opciones: tema, importar y exportar
   ========================================================= */
const ICO = {
  list: svg('<path d="M4 6h16M4 12h16M4 18h10"/>'),
  upload: svg('<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="m17 8-5-5-5 5"/><path d="M12 3v12"/>'),
  download: svg('<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="m7 10 5 5 5-5"/><path d="M12 15V3"/>')
};


const AJ_ICONOS = {
  PDF: '<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5"/><path d="M9 14h6M9 17h4"/>',
  IMG: '<rect x="3" y="4" width="18" height="16" rx="3"/><circle cx="9" cy="10" r="1.6"/><path d="m21 16-5-5-8 8"/>',
  PHONE: '<rect x="7" y="2.5" width="10" height="19" rx="2.5"/><path d="M11 18.5h2"/>',
  UP: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="m17 8-5-5-5 5"/><path d="M12 3v12"/>',
  DOWN: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="m7 10 5 5 5-5"/><path d="M12 15V3"/>',
  SYNC: '<path d="M21 12a9 9 0 0 1-15.5 6.2"/><path d="M3 12a9 9 0 0 1 15.5-6.2"/><path d="M18 2v4h-4"/><path d="M6 22v-4h4"/>',
  PLUS: '<path d="M12 5v14M5 12h14"/>',
  PENCIL: '<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/>'
};
const ajIc = d => `<span class="aj-ic">${svg(d)}</span>`;
const ajFila = (accion, d, t, sub, extra = '') => `<button type="button" class="aj-row" data-action="${accion}"${extra}>${ajIc(d)}<span class="aj-t"><b>${t}</b><small>${sub}</small></span><span class="aj-ch" aria-hidden="true">›</span></button>`;
let ultimaPareja = { miembros: [], enviadas: [] };
/* «Pareja»: con pareja, su nombre; con invitación enviada, «Pendiente»; si no, invitar. Más «Tu nombre». */
function parejaHTML({ miembros, enviadas }) {
  const yo = usuario() ? usuario().email.toLowerCase() : '';
  const otro = miembros.find(m => String(m.email).toLowerCase() !== yo);
  let fila;
  if (otro) {
    const n = otro.alias || otro.nombre || otro.email;
    fila = `<button type="button" class="aj-row" data-action="pareja"><span class="av av-k" aria-hidden="true">${esc(inicial({ alias: n }))}</span><span class="aj-t"><b>${esc(n)}</b><small>Comparten las mismas finanzas</small></span><span class="aj-ch" aria-hidden="true">›</span></button>`;
  } else if (enviadas.length) fila = ajFila('pareja', AJ_ICONOS.PLUS, 'Invitación enviada', `${esc(enviadas[0].email)} · Pendiente`);
  else fila = ajFila('invitar', AJ_ICONOS.PLUS, 'Invitar a tu pareja', 'Para llevar las mismas finanzas entre los dos');
  const mi = PERSONAS[miPersona()] || (usuario() && usuario().nombre ? usuario().nombre.split(' ')[0] : '');
  return fila + ajFila('alias', AJ_ICONOS.PENCIL, 'Tu nombre', esc(mi || 'Sin nombre'));
}
function renderPerfil() {
  const cfg = sync.getCfg(), conn = sync.connection(), u = usuario();
  const cuando = cfg.last ? new Date(cfg.last) : null;
  const hora = cuando ? cuando.toLocaleTimeString('es-MX', { hour: 'numeric', minute: '2-digit' }) : '';
  const cuandoLargo = cuando ? cuando.toLocaleString('es-MX', { dateStyle: 'medium', timeStyle: 'short' }) : 'nunca';
  const nombre = (PERSONAS[miPersona()] || (u && u.nombre ? u.nombre.split(' ')[0] : '') || (u ? u.email.split('@')[0] : '')).trim();
  /* Con lo que ya se conoce de la cuenta (guardado en el teléfono) se dibuja de inmediato; luego se completa con la nube. */
  const cache = Object.keys(PERSONAS).map(k => ({ email: PERSONAS_EMAIL[k], alias: PERSONAS[k] }));
  $('#perfil').innerHTML = `
    <div class="aj-me">
      <span class="av av-e" aria-hidden="true">${esc(inicial({ alias: nombre }))}</span>
      <span class="aj-meb"><b>${esc(nombre || 'Tu cuenta')}</b><small>${esc(u ? u.email : 'Sin sesión')}</small></span>
      <button type="button" class="aj-pill${conn && !cfg.error ? '' : ' off'}" data-action="sync-estado" aria-label="Estado de la sincronización"><span class="s-dot${conn && !cfg.error ? '' : ' off'}"></span>${!conn ? 'Sin sesión' : cfg.error ? 'Sin sincronizar' : hora || 'Pendiente'}</button>
    </div>
    <h2 class="perfil-h">Pareja</h2>
    <div class="aj-grp" id="pareja-grp">${parejaHTML(ultimaPareja.miembros.length ? ultimaPareja : { miembros: cache, enviadas: [] })}</div>
    <h2 class="perfil-h">Imágenes</h2>
    <div class="aj-tiles">
      <button type="button" class="aj-tile" data-action="share-month">${ajIc(AJ_ICONOS.IMG)}<span><b>Mes</b><small>Imagen</small></span></button>
      <button type="button" class="aj-tile" data-action="share-month-pdf">${ajIc(AJ_ICONOS.PDF)}<span><b>Mes</b><small>PDF</small></span></button>
      <button type="button" class="aj-tile" data-action="fondo-apartar">${ajIc(AJ_ICONOS.PHONE)}<span><b>Fondo</b><small>Pantalla 9:16</small></span></button>
    </div>
    <h2 class="perfil-h">Tema</h2>
    ${temaHTML()}
    <h2 class="perfil-h">Datos</h2>
    <div class="aj-grp">
      ${ajFila('open-import', AJ_ICONOS.UP, 'Importar', 'JSON o CSV')}
      ${ajFila('export-json', AJ_ICONOS.DOWN, 'Exportar respaldo', 'Archivo JSON')}
      ${conn ? ajFila('sync-card', AJ_ICONOS.SYNC, 'Sincronizar ahora', cfg.error ? esc(cfg.error) : `Última vez: ${cuandoLargo}`) : ''}
    </div>
    <div class="aj-grp aj-salir"><button type="button" class="aj-row aj-out" data-action="borrar-todo">Eliminar todos los datos</button></div>
    ${u ? '<div class="aj-grp aj-salir"><button type="button" class="aj-row aj-out" data-action="cerrar-sesion">Cerrar sesión</button></div>' : ''}`;
  cargarCompartir();
}

/* Apartar: cuánto separar por día, semana, quincena o mes para llegar a la fecha de pago de cada pendiente
   (solo los próximos 30 días). Monto ÷ periodos completos que faltan; atrasados y de hoy van aparte. */
/* Apartar mira los próximos 15 días corridos (pagos). */
/* Ventana: lo que falta del mes en curso, mínimo 15 días. */
const apDias = () => Math.max(15, daysFromToday(new Date(HOY.getFullYear(), HOY.getMonth() + 1, 0)));
const APARTAR = [['dia', 'Día', 1], ['semana', 'Semana', 7], ['quince', 'Mes', 0]];
/* Semana = la del calendario (lunes a domingo) y «15 Días» = 15 días corridos desde hoy: suman el monto completo de lo que vence en ese lapso; «Día» reparte entre los días que faltan. */
const APARTAR_FILAS = 20;
const diasHastaDomingo = () => (7 - HOY.getDay()) % 7;
function apartarItems() {
  return movimientos.map(procesar).filter(m => m.pendiente > 0).map(m => ({ ...m, pend: m.pendiente })).map(m => ({ ...m, d: daysFromToday(m.date) })).filter(m => m.d <= apDias()).sort((a, c) => a.date - c.date);
}
const apartarMonto = (m, len) => Math.ceil(m.pend / Math.max(1, Math.ceil(m.d / len)));

/* Misma distribución que Pagos: mosaicos de periodo y tabla. */
/* «12 pagos». */
const desglose = lista => plural(lista.length, 'pago', 'pagos');

/* Datos del fondo 9:16 con el periodo que está elegido en Apartar (se genera desde Ajustes). */
/* Fondo de pantalla 9:16: la misma meta diaria que muestra Inicio. */
function datosFondoApartar() {
  /* v329: sigue a los mosaicos encendidos (apartado, % pagado y por vencer salen de lo que la tabla muestra). */
  const { dia, nDias, sem, nSem } = metasInicio(true);
  return { apartar: '1', label: 'APARTADO DIARIO', meta: dia, dias: nDias, sem, nSemTxt: String(nSem).replace(/\.0$/, ''), tot: kpisMosaicos().tot };
}


/* Imagen PNG del mes (v227; cuadrada 1:1 desde v235): encabezado con totales, calendario de temperatura, pagos por semana y barra de categorías,
   siempre en oscuro y de 720 × 720 px (del mes que se ve en la app). Se dibuja como SVG con foreignObject; fuentes embebidas. */
const IMG_W = 720, IMG_H = 720;
const blobDataURL = blob => new Promise((ok, fail) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = fail; r.readAsDataURL(blob); });

async function monthCSS() {
  let css = await (await fetch('styles.css')).text();
  const urls = [...new Set([...css.matchAll(/url\('?(fonts\/[^')]+)'?\)/g)].map(m => m[1]))];
  for (const u of urls) css = css.split(u).join(await blobDataURL(await (await fetch(u)).blob()));
  return css.replace(/url\('?(data:[^')]+)'?\)/g, 'url($1)') + '\nbody{min-height:0;padding:0}' + MI_CSS;
}

/* Estilos propios de la imagen del mes (v235, cuadrada 720×720; todo bajo .mi; colores fijos porque la imagen siempre es oscura).
   El calendario tiene altura fija (262 px, 5 o 6 semanas); filas y letra de la lista se ajustan con --rh y --rf (ver monthImages) y puede sobrar espacio abajo. */
const MI_CSS = `
.mi{--bg:#0C0C10;--card:#16161C;--row:#1C1C23;--ink:#F4F4EF;--mute:#9A9AA5;--line:rgb(244 244 239 / .10);--zero:#1D2733;--zero-ink:#7F90A4;--off:#121217;--off-ink:#51515B;box-sizing:border-box;width:${IMG_W}px;height:${IMG_H}px;padding:20px 24px 14px;background:#0C0C10;color:#F4F4EF;font-family:'DM Sans',system-ui,sans-serif;line-height:1.3;display:flex;flex-direction:column;gap:8px;overflow:hidden}
.mi *{box-sizing:border-box}
.mi [data-mc]{--cc:#9A9AA5}
.mi [data-mc="Vivienda"]{--cc:#FB923C}.mi [data-mc="Servicios"]{--cc:#94A3B8}.mi [data-mc="Transporte"]{--cc:#22D3EE}.mi [data-mc="Finanzas"]{--cc:#60A5FA}.mi [data-mc="Salud"]{--cc:#E879F9}.mi [data-mc="Educación"]{--cc:#A78BFA}.mi [data-mc="Personal"]{--cc:#F472B6}.mi [data-mc="Familia"]{--cc:#2DD4BF}
.mi .top{display:flex;justify-content:space-between;align-items:flex-end;gap:12px}
.mi h1{font:800 30px/1 'Bricolage Grotesque','DM Sans',sans-serif;margin:0;white-space:nowrap}
.mi .top small{display:block;color:var(--mute);font-size:12px;font-weight:600;margin-top:5px}
.mi .kp{display:flex;gap:7px}
.mi .kp div{text-align:center;background:#1B1B22;border-radius:8px;padding:7px 11px}
.mi .kp span{display:block;font-size:8.5px;font-weight:700;letter-spacing:.08em;text-transform:uppercase;color:var(--mute);white-space:nowrap}
.mi .kp b{display:block;font-size:21px;font-weight:800;margin-top:1px;font-variant-numeric:tabular-nums}
.mi .g{flex:none;height:262px;display:grid;grid-template-columns:repeat(7,1fr);grid-template-rows:auto auto repeat(var(--fi,5),1fr);gap:3px;background:#1B1B22;border-radius:8px;padding:8px}
.mi .dow{height:14px;text-align:center;font-size:9px;font-weight:700;letter-spacing:.08em;color:var(--mute)}
.mi .c{border-radius:5px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:2px;color:#0C0C10;font-variant-numeric:tabular-nums}
.mi .c b{font-size:15px;font-weight:800;line-height:1}
.mi .c i{font-style:normal;font-size:12.5px;font-weight:700;line-height:1}
.mi .c.z{background:var(--zero);color:var(--zero-ink)}.mi .c.z b{font-weight:700}
.mi .c.off{background:var(--off);color:var(--off-ink)}.mi .c.off b{font-weight:600}
.mi .cols{flex:none;display:grid;grid-template-columns:repeat(var(--nc,3),1fr);column-gap:8px;align-items:start}
.mi .col{display:grid;gap:8px}
.mi .wk{border-radius:8px;overflow:hidden;background:#1B1B22}
.mi .wh{display:flex;justify-content:space-between;align-items:center;height:var(--rh,15px);padding:0 10px;background:#25252F}
.mi .wh span{font-size:calc(var(--rf,11.5px) * .8);font-weight:700;letter-spacing:.06em;text-transform:uppercase;color:var(--mute)}
.mi .wh b{font-size:var(--rf,11.5px);font-weight:800;font-variant-numeric:tabular-nums}
.mi .r{position:relative;display:grid;grid-template-columns:18px 1fr auto;gap:7px;align-items:center;height:var(--rh,15px);line-height:1.1;padding:0 10px 0 12px;background:color-mix(in srgb,var(--cc) 15%,#1C1C23);border-top:1px solid #0C0C10;font-variant-numeric:tabular-nums}
.mi .r::before{content:"";position:absolute;left:0;top:0;bottom:0;width:3px;background:var(--cc)}
.mi .r>div{transform:translateY(.5px)}
.mi .r .d{font-size:var(--rf,11.5px);font-weight:800;text-align:center}
.mi .r .n{font-size:var(--rf,11.5px);font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.mi .r .m{font-size:var(--rf,11.5px);font-weight:700}
.mi .r .m.big{font-weight:800}
.mi .cat{display:grid;gap:6px;margin-top:auto;background:#1B1B22;border-radius:8px;padding:9px 12px 8px}
.mi .kp3{display:grid;grid-template-columns:repeat(3,1fr);gap:8px;flex:none}.mi .kp3 div{padding:7px 11px}
.mi .kp3 div{padding:5px 11px}.mi .kp3 b{font-size:19px}.mi .kp3 .dest{background:#F4F4EF}.mi .kp3 .dest span{color:#55555F}.mi .kp3 .dest b{color:#0C0C10}.mi .kp3 .ok span{color:#22C55E}.mi .kp3 .warn span{color:#FACC15}.mi .kp3 .danger span{color:#F87171}
.mi .gm{grid-column:1/-1;text-align:center;font:800 15px/1 'Bricolage Grotesque','DM Sans',sans-serif;letter-spacing:.02em;padding:2px 0 4px}
.mi .r.pd{opacity:.55}.mi .r.pd .m{color:#C9C9D1}.mi .ck{color:#22C55E;margin-right:5px;font-weight:800}
.mi .wh.atr{background:#2A1517}.mi .wh.atr span{color:#F87171}
.mi .r.ra{grid-template-columns:44px 1fr auto}.mi .r.ra .d{font-size:calc(var(--rf,11.5px) * .85);color:#F87171;text-align:left;white-space:nowrap}
.mi .cbar{display:flex;height:7px;border-radius:4px;overflow:hidden;gap:2px}
.mi .cbar s{display:block;background:var(--cc);text-decoration:none}
.mi .lg{display:flex;justify-content:space-between;font-size:10.5px;font-weight:600;color:#C9C9D1;font-variant-numeric:tabular-nums}
.mi .lg span{display:flex;align-items:center;gap:4px;white-space:nowrap}
.mi .lg i{width:7px;height:7px;border-radius:2px;background:var(--cc)}
.mi .foot{color:#6E6E78;font-size:9px;text-align:center;margin:0}
.mi .vacio{flex:1;display:grid;place-items:center;color:var(--mute);font-size:16px;font-weight:600}
`;

/* Pagos del mes en la imagen. `omit` = cuántos de los pagos más chicos se dejan fuera de la lista (salen en «+N pagos más»);
   `k` = factor de tamaño de filas, celdas y letra (lo calcula monthImages para llenar la imagen sin espacio vacío). */
function monthPagos() { return movimientos.map(procesar).filter(m => enMes(m.date)); }
function monthMarkup(omit = 0, k = 1) {
  const y = state.month.year, mo = state.month.month, mes = MESES[mo].toLowerCase(), nDias = new Date(y, mo + 1, 0).getDate();
  /* v329: la imagen sigue a los mosaicos encendidos (Pagado / Pendiente / Atrasados): solo salen los pagos que la tabla muestra, con el monto que ahí se ve. */
  const R = provResumen(), vis = new Map(R.items.map(m => [m.id, R.monto(m)]));
  const L = monthPagos().filter(m => vis.has(m.id)).map(m => ({ ...m, imp: vis.get(m.id) })).sort((a, c) => a.fecha.localeCompare(c.fecha) || String(a.conc).localeCompare(String(c.conc)));
  const mon = n => fmtMoney(n), monR = n => fmtMoney(Math.round(n)), tot = L.reduce((t, m) => t + m.imp, 0);
  const box = document.createElement('div'); box.className = 'mi';
  box.setAttribute('xmlns', 'http://www.w3.org/1999/xhtml');
  if (!L.length) {
    box.innerHTML = `<div class="top"><div><h1>${mes[0].toUpperCase() + mes.slice(1)}</h1><small>${y}</small></div></div><div class="vacio">Sin pagos en ${mes}</div>`;
    return new XMLSerializer().serializeToString(box);
  }
  const dia = m => Number(m.fecha.slice(8)), cat = m => catOf(m.cat).id;
  /* Atrasados de meses anteriores (v241): lo pendiente que sigue sin pagarse; solo en el mes actual y si «Anteriores» está encendido en Inicio. */
  const iniMes = new Date(y, mo, 1);
  const atr = !isCurrentMonth() ? [] : R.items.filter(m => m.date < iniMes && m.pendiente > 0 && R.pendOn(m)).sort((a, c) => a.fecha.localeCompare(c.fecha) || String(a.conc).localeCompare(String(c.conc)));
  const atrTot = atr.reduce((t, m) => t + m.pendiente, 0);
  /* Mismo cálculo que Inicio: lo mínimo por día de apartado (lunes a sábado) para cubrir cada pago a tiempo, apartando desde el día 1. */
  const ap = ritmoApartar([...L.map(m => ({ off: dia(m) - 1, monto: m.imp })), ...atr.map(m => ({ off: 0, monto: m.pendiente }))], 0, new Date(y, mo, 1));
  /* En el mes actual el apartado cuenta desde hoy (lo pendiente y los atrasados entre los días que quedan), igual que Inicio (v242). */
  const mi = isCurrentMonth() ? metasInicio(true) : null, kDia = mi ? mi.dia : ap.dia, kSem = mi ? mi.sem : ap.dia * 6;
  const dias = L.map(dia), por = {}; L.forEach(m => { por[dia(m)] = (por[dia(m)] || 0) + m.imp; });
  const max = Math.max(...Object.values(por));
  const col = v => {
    const t = Math.sqrt(Math.min(1, v / max)), i = Math.max(1, HEAT.findIndex(h => t <= h[0])), [t0, a] = HEAT[i - 1], [t1, c] = HEAT[i], f = (t - t0) / (t1 - t0);
    return `rgb(${a.map((x, j) => Math.round(x + (c[j] - x) * f)).join(',')})`;
  };
  const off = new Date(y, mo, 1).getDay(), filas = Math.ceil((off + nDias) / 7), sem = [], filasG = [];
  for (let w = 0; w < filas; w++) {
    let s = 0, fila = '';
    for (let d = 0; d < 7; d++) {
      const n = w * 7 + d - off + 1;
      if (n < 1 || n > nDias) { fila += `<div class="c off"><b>${n < 1 ? new Date(y, mo, 0).getDate() + n : n - nDias}</b></div>`; continue; }
      const v = por[n] || 0; s += v;
      fila += v ? `<div class="c" style="background:${col(v)}"><b>${n}</b><i>${monR(v)}</i></div>` : `<div class="c z"><b>${n}</b></div>`;
    }
    sem.push(s); filasG.push(fila);
  }
  const grid = `<div class="gm">${mes[0].toUpperCase() + mes.slice(1)} ${y}</div>` + ['D', 'L', 'M', 'M', 'J', 'V', 'S'].map(x => `<div class="dow">${x}</div>`).join('') + filasG.join('');
  /* Los pagos que no caben (los de menor importe) quedan fuera de la lista. */
  const fuera = new Set([...L].sort((a, c) => a.imp - c.imp || c.fecha.localeCompare(a.fecha)).slice(0, omit));
  const V = L.filter(m => !fuera.has(m));
  const semanas = [];
  for (let w = 0; w < filas; w++) {
    const ini = w * 7 - off + 1, fin = ini + 6, W = V.filter(m => dia(m) >= ini && dia(m) <= fin);
    if (!W.length) continue;
    const a = Math.max(1, ini), b = Math.min(nDias, fin), sub = L.filter(m => dia(m) >= ini && dia(m) <= fin).reduce((t, m) => t + m.imp, 0);
    semanas.push({ n: W.length + 1, html: `<div class="wk"><div class="wh"><span>${a === b ? a : `${a} – ${b}`} ${MESES_CORTO[mo]}</span><b>${monR(sub)}</b></div>${W.map(m => `<div class="r${m.pendiente <= 0 ? ' pd' : ''}" data-mc="${esc(cat(m))}"><div class="d">${dia(m)}</div><div class="n">${esc(m.conc)}</div><div class="m${m.imp >= 2000 ? ' big' : ''}">${m.pendiente <= 0 ? '<span class="ck">✓</span>' : ''}${mon(m.imp)}</div></div>`).join('')}</div>` });
  }
  if (atr.length) semanas.unshift({ n: atr.length + 1, html: `<div class="wk"><div class="wh atr"><span>Atrasados anteriores</span><b>${monR(atrTot)}</b></div>${atr.map(m => `<div class="r ra" data-mc="${esc(cat(m))}"><div class="d">${dia(m)} ${MESES_CORTO[Number(m.fecha.slice(5, 7)) - 1].toLowerCase()}</div><div class="n">${esc(m.conc)}</div><div class="m">${mon(m.pendiente)}</div></div>`).join('')}</div>` });
  /* Cada semana va entera, en orden, y se reparten en hasta 3 columnas de forma que la más alta sea lo más baja posible (y las demás parejas). */
  const nc = Math.min(3, semanas.length), suma = (i, j) => semanas.slice(i, j).reduce((t, x) => t + x.n, 0);
  let mejor = null;
  const cortes = [], n = semanas.length;
  if (nc === 3) { for (let x = 1; x < n - 1; x++) for (let y = x + 1; y < n; y++) cortes.push([x, y]); } else if (nc === 2) { for (let x = 1; x < n; x++) cortes.push([x]); } else cortes.push([]);
  cortes.forEach(c => {
    const lim = [0, ...c, semanas.length], tams = lim.slice(1).map((e, i) => suma(lim[i], e)), cost = [Math.max(...tams), tams.reduce((t, x) => t + x * x, 0)];
    if (!mejor || cost[0] < mejor.cost[0] || (cost[0] === mejor.cost[0] && cost[1] < mejor.cost[1])) mejor = { lim, cost };
  });
  const lim = mejor ? mejor.lim : [0, semanas.length];
  const wk = lim.slice(1).map((e, i) => `<div class="col">${semanas.slice(lim[i], e).map(x => x.html).join('')}</div>`).join('');
  const C = {}; L.forEach(m => { C[cat(m)] = (C[cat(m)] || 0) + m.imp; });
  const CL = Object.entries(C).sort((a, c) => c[1] - a[1]);
  const pct = v => `${Math.round(v / tot * 100)} %`;
  const ini = dias.reduce((a, c) => Math.min(a, c)), fin = dias.reduce((a, c) => Math.max(a, c));
  const kk = Math.max(0.5, k);
  const vars = `--fi:${filas};--rh:${Math.round(15 * kk)}px;--rf:${(11.5 * Math.min(1.35, Math.sqrt(kk))).toFixed(2)}px`;
  box.setAttribute('style', vars);
  const nota = (omit ? `+${plural(omit, 'pago', 'pagos')} más (${monR([...fuera].reduce((t, m) => t + m.imp, 0))}) no caben en la lista` : mi ? 'Montos = importe de cada pago · apartado desde hoy, de lunes a sábado' : 'Montos = importe de cada pago · apartado mínimo por día, de lunes a sábado') + (atr.length ? ` · incluye ${monR(atrTot)} atrasados` : '');
  const K = kpisMosaicos();
  box.innerHTML = `<div class="kp kp3"><div><span>Total</span><b>${monR(K.tot)}</b></div><div class="dest"><span>Diario ×${K.nDias}</span><b>${monR(K.dia)}</b></div><div><span>Semanal ×${K.nSemTxt}</span><b>${monR(K.sem)}</b></div><div class="ok"><span>Pagado</span><b>${monR(K.abo)}</b></div><div class="warn"><span>Pendiente</span><b>${monR(K.porV)}</b></div><div class="danger"><span>Atrasados</span><b>${monR(K.atr)}</b></div></div>
    <div class="g">${grid}</div>
    <div class="cols" style="--nc:${nc}">${wk}</div>
    <div class="cat"><div class="cbar">${CL.map(([k2, v]) => `<s data-mc="${esc(k2)}" style="width:${v / tot * 100}%"></s>`).join('')}</div><div class="lg">${CL.map(([k2, v]) => `<span data-mc="${esc(k2)}"><i></i>${esc(k2)} ${pct(v)}</span>`).join('')}</div></div>
    <p class="foot">${nota}</p>`;
  return new XMLSerializer().serializeToString(box);
}

/* La imagen del mes sale en una sola pieza (ancho × escala 2). */
const IMG_SC = 2;

async function monthImages(tipo = 'image/png') {
  const theme = 'dark';
  const css = await monthCSS();
  // Mide con un iframe del mismo ancho (así los media queries coinciden) y busca el mayor tamaño de letra y filas con el que todo cabe en 720 × 720:
  // si ni al tamaño mínimo caben todos los pagos, deja fuera los más chicos («+N pagos más»).
  const fr = document.createElement('iframe');
  fr.style.cssText = `position:fixed;left:-9999px;top:0;width:${IMG_W}px;height:${IMG_H}px;border:0`;
  fr.srcdoc = `<!DOCTYPE html><html data-theme="${theme}"><head><meta charset="utf-8"><style>${css}</style></head><body>${monthMarkup()}</body></html>`;
  document.body.appendChild(fr);
  let markup;
  try {
    await new Promise(r => { fr.onload = r; });
    await fr.contentDocument.fonts.ready;
    const body = fr.contentDocument.body;
    const cabe = (omit, k) => { body.innerHTML = monthMarkup(omit, k); const b = body.firstElementChild; return b.scrollHeight <= IMG_H + 1; };
    const KMIN = 0.8, KMAX = 1.5, n = monthPagos().length;
    let omit = 0;
    while (omit < n - 1 && !cabe(omit, KMIN)) omit += omit < 6 ? 1 : 2;
    let lo = KMIN, hi = KMAX;
    for (let i = 0; i < 9; i++) { const mid = (lo + hi) / 2; if (cabe(omit, mid)) lo = mid; else hi = mid; }
    markup = monthMarkup(omit, lo);
  } finally { fr.remove(); }
  const H = IMG_H;
  const pages = [[0, H]];  // una sola imagen, cuadrada (v235)
  // El SVG se rasteriza ya a su tamaño final (ancho × escala), sin escalar un mapa de bits pequeño.
  const W = IMG_W * IMG_SC, Hs = H * IMG_SC;
  const svgText = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${Hs}" viewBox="0 0 ${IMG_W} ${H}" data-theme="${theme}"><foreignObject x="0" y="0" width="${IMG_W}" height="${H}"><style><![CDATA[${css}]]></style>${markup}</foreignObject></svg>`;
  const img = new Image();
  img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svgText);
  await img.decode();
  const bg = '#0C0C10'; // las imágenes de Compartir siempre van en oscuro
  return Promise.all(pages.map(([y0, y1]) => {
    const cv = document.createElement('canvas'); cv.width = W; cv.height = (y1 - y0) * IMG_SC;
    const x = cv.getContext('2d');
    x.fillStyle = bg; x.fillRect(0, 0, cv.width, cv.height);
    x.drawImage(img, 0, y0 * IMG_SC, W, cv.height, 0, 0, W, cv.height);
    return new Promise(res => cv.toBlob(res, tipo, 0.95));
  }));
}

/* PDF de una sola página con la imagen del mes (JPEG incrustado, sin librerías): la página mide la mitad de los píxeles, en puntos. */
async function pdfDeImagen(jpg) {
  const bmp = await createImageBitmap(jpg), w = bmp.width, h = bmp.height, pw = w / 2, ph = h / 2;
  bmp.close();
  const enc = new TextEncoder(), partes = [], offs = [];
  let len = 0;
  const add = d => { const u = typeof d === 'string' ? enc.encode(d) : d; partes.push(u); len += u.length; };
  const obj = (n, d) => { offs[n] = len; add(`${n} 0 obj\n`); add(d); add('\nendobj\n'); };
  const data = new Uint8Array(await jpg.arrayBuffer()), contenido = `q ${pw} 0 0 ${ph} 0 0 cm /Im0 Do Q`;
  add('%PDF-1.4\n');
  obj(1, '<< /Type /Catalog /Pages 2 0 R >>');
  obj(2, '<< /Type /Pages /Kids [3 0 R] /Count 1 >>');
  obj(3, `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pw} ${ph}] /Resources << /XObject << /Im0 4 0 R >> >> /Contents 5 0 R >>`);
  offs[4] = len; add(`4 0 obj\n<< /Type /XObject /Subtype /Image /Width ${w} /Height ${h} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${data.length} >>\nstream\n`); add(data); add('\nendstream\nendobj\n');
  obj(5, `<< /Length ${contenido.length} >>\nstream\n${contenido}\nendstream`);
  const xref = len;
  add(`xref\n0 6\n0000000000 65535 f \n${[1, 2, 3, 4, 5].map(n => String(offs[n]).padStart(10, '0') + ' 00000 n \n').join('')}trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`);
  return new Blob(partes, { type: 'application/pdf' });
}

async function shareMonth(pdf = false) {
  const title = `Finanzas · ${MESES[state.month.month]} ${state.month.year}`;
  try {
    const base = `finanzas-${state.month.year}-${String(state.month.month + 1).padStart(2, '0')}`;
    let files;
    if (pdf) files = [new File([await pdfDeImagen((await monthImages('image/jpeg'))[0])], `${base}.pdf`, { type: 'application/pdf' })];
    else {
      const blobs = await monthImages();
      files = blobs.map((b, i) => new File([b], blobs.length > 1 ? `${base}-${i + 1}.png` : `${base}.png`, { type: 'image/png' }));
    }
    if (navigator.canShare?.({ files })) { await navigator.share({ files, title }); return; }
    files.forEach((f, i) => setTimeout(() => {
      const a = document.createElement('a'); a.href = URL.createObjectURL(f); a.download = f.name; a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    }, i * 300));
    toast(pdf ? 'PDF descargado' : files.length > 1 ? `${files.length} imágenes descargadas` : 'Imagen descargada');
  } catch (e) { if (e.name !== 'AbortError') toast('No se pudo compartir'); }
}

/* Fondo de pantalla 9:16 con la meta diaria al centro (al tocar el mosaico «Meta diaria»). */
async function shareFondo(d) {
  if (!d.apartar && !isCurrentMonth()) { toast('Vuelve al mes actual para generar el fondo'); return; }
  const meta = +d.meta || 0;
  try {
    await Promise.all(['800 40px "Bricolage Grotesque"', '700 27px "DM Sans"', '600 20px "JetBrains Mono"'].map(f => document.fonts.load(f)));
    const W = 1080, H = 1920, cv = document.createElement('canvas'); cv.width = W; cv.height = H;
    const x = cv.getContext('2d');
    x.fillStyle = '#0C0C10'; x.fillRect(0, 0, W, H);
    const g = x.createRadialGradient(540, 925, 0, 540, 925, 620);
    g.addColorStop(0, 'rgba(250,204,21,.13)'); g.addColorStop(1, 'rgba(250,204,21,0)');
    x.fillStyle = g; x.fillRect(0, 0, W, H);
    /* v331: solo la fila de arriba de General: Diario grande en tarjeta clara y, abajo, Semanal | Total. */
    const sem = +d.sem || 0, tot = +d.tot || 0, nSemTxt = String(d.nSemTxt || ''), numF = fs => `800 ${fs}px "Bricolage Grotesque"`, ls = v => { if ('letterSpacing' in x) x.letterSpacing = v; };
    const card = (px, py, w, h, r, fill, stroke) => { x.fillStyle = fill; x.beginPath(); x.roundRect(px, py, w, h, r); x.fill(); if (stroke) { x.strokeStyle = stroke; x.lineWidth = 2; x.stroke(); } };
    /* Rótulo centrado con su parte pequeña («×22»). */
    const rotulo = (cx, y, main, small, fs, color) => {
      x.fillStyle = color; x.textAlign = 'left'; x.font = `700 ${fs}px "DM Sans"`; ls(`${(fs * .12).toFixed(1)}px`);
      const w1 = x.measureText(main).width, sp = small ? x.measureText(' ').width : 0; x.font = `700 ${Math.round(fs * .9)}px "DM Sans"`;
      const w2 = small ? x.measureText(small).width : 0, x0 = cx - (w1 + sp + w2) / 2;
      x.font = `700 ${fs}px "DM Sans"`; x.fillText(main, x0, y); if (small) { x.font = `700 ${Math.round(fs * .9)}px "DM Sans"`; x.fillText(small, x0 + w1 + sp, y); }
      ls('0px');
    };
    /* Cifra con «$» chico a la izquierda, centrada; si no cabe en `max`, baja de tamaño. */
    const cifra = (cx, base, fs0, max, num, dolar, fill) => {
      let fs = fs0; const med = f => { x.font = numF(f); const w = x.measureText(num).width; x.font = numF(Math.round(f * dolar[0])); return w + x.measureText('$').width + 6; };
      ls(`${(-fs0 * .033).toFixed(1)}px`); while (fs > 40 && med(fs) > max) { fs -= 4; ls(`${(-fs * .033).toFixed(1)}px`); }
      const dw = (x.font = numF(Math.round(fs * dolar[0])), x.measureText('$').width + 6); x.font = numF(fs); const nw = x.measureText(num).width, x0 = cx - (nw + dw) / 2;
      x.textAlign = 'left'; x.fillStyle = dolar[1]; x.font = numF(Math.round(fs * dolar[0])); x.fillText('$', x0, base - fs * dolar[2]);
      x.fillStyle = fill; x.font = numF(fs); x.fillText(num, x0 + dw, base); ls('0px');
    };
    card(60, 735, 960, 380, 56, '#F4F4EF');
    rotulo(540, 795, 'DIARIO', `×${+d.dias || 1}`, 32, '#55555F');
    cifra(540, 1040, 270, 860, meta.toLocaleString('es-MX'), [.41, '#A16207', .36], '#0C0C10');
    [[60, 'SEMANAL', `×${nSemTxt}`, sem], [550, 'TOTAL', '', tot]].forEach(([px, lab, sub, val]) => {
      card(px, 1135, 470, 200, 40, '#16161C', 'rgba(244,244,239,.12)');
      rotulo(px + 235, 1201, lab, sub, 27, 'rgba(244,244,239,.55)');
      cifra(px + 235, 1285, 76, 420, val.toLocaleString('es-MX'), [1, '#F4F4EF', 0], '#F4F4EF');
    });
    x.textAlign = 'center'; if ('letterSpacing' in x) x.letterSpacing = '9px';
    x.fillStyle = 'rgba(244,244,239,.25)'; x.font = '600 28px "JetBrains Mono"'; x.fillText('FINANZAS', 544, 1800);
    const blob = await new Promise(res => cv.toBlob(res, 'image/png'));
    const file = new File([blob], `fondo-apartado-diario-${toISO(HOY)}.png`, { type: 'image/png' });
    if (navigator.canShare?.({ files: [file] })) { await navigator.share({ files: [file], title: 'Apartado diario' }); return; }
    const a = document.createElement('a'); a.href = URL.createObjectURL(file); a.download = file.name; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    toast('Fondo descargado');
  } catch (e) { if (e.name !== 'AbortError') toast('No se pudo generar la imagen'); }
}

/* Dashboard de Pagar: tarjeta partida Total | Por pagar, tres mosaicos de estado (filtran la lista)
   y resumen operativo (total cartera; vuelve a mostrar todo). */
/* Análisis: números de todos los pagos pendiente por categoría y total contra pagado de los últimos meses. */
const fmtK = n => n >= 1000 ? `$${(n / 1000).toFixed(n >= 100000 ? 0 : 1)}k` : fmtMoney(n);
/* Los pagos numerados («Tanda 3/18», «Préstamo Mamá 1/10») cuentan bajo un mismo nombre. */
const baseNombre = s => String(s).replace(/\s+\d+\/\d+(?=\s|\)|$)/, '').trim();
/* Por concepto del mes que se ve: cuánto suma cada nombre (los 5 mayores y «Ver todos»). */
function conceptosHTML(items) {
  const g = new Map();
  for (const x of items.slice().sort(byFecha)) {
    const nombre = baseNombre(x.conc), k = llaveC({ conc: nombre, cat: x.cat }), e = g.get(k) || { nombre, cat: x.cat, n: 0, total: 0 };
    e.n++; e.total += x.imp;
    g.set(k, e);
  }
  const lista = [...g.values()].sort((a, b) => b.total - a.total);
  const max = lista.length ? lista[0].total : 1, ver = state.conceptosTodos ? lista : lista.slice(0, 5);
  return `<section class="an-card" aria-label="Por concepto">
      <h2 class="an-h">Por concepto${lista.length ? ` · ${plural(lista.length, 'concepto', 'conceptos')}` : ''}</h2>
      ${lista.length ? `${ver.map(e => `<div class="cp-row"><div class="cp-top"><span class="cp-n">${esc(e.nombre)}<em class="pt-tag">${esc(catLabelOf(e.cat))}</em>${e.n > 1 ? `<em class="pt-tag">×${e.n}</em>` : ''}</span><b>${fmtMoney(e.total)}</b></div><div class="cp-bar"><i data-cat="${esc(catLabelOf(e.cat))}" style="width:${Math.max(3, Math.round(e.total / max * 100))}%"></i></div></div>`).join('')}${lista.length > 5 ? `<button type="button" class="an-more" data-action="conc-todos">${state.conceptosTodos ? 'Ver menos' : `Ver todos (${lista.length})`}</button>` : ''}`
        : '<p class="an-vacio">No hay pagos en este mes.</p>'}
    </section>`;
}

/* Avance de metas: los pagos numerados («Préstamo Mamá 1/10») agrupados por nombre y total de pagos. */
function metasHTML(all) {
  const g = new Map();
  for (const m of all) {
    const r = String(m.conc).match(/^(.*?)\s+(\d+)\/(\d+)(?=\s|\)|$)/);
    if (!r) continue;
    const k = `${llave(r[1])}|${r[3]}`, e = g.get(k) || { nombre: r[1].trim(), tot: +r[3], items: [] };
    e.items.push(m); g.set(k, e);
  }
  const lista = [...g.values()].map(e => {
    e.items.sort(byFecha);
    const pagados = e.items.filter(m => m.pendiente <= 0).length, sig = e.items.find(m => m.pendiente > 0);
    return { ...e, pagados, sig, total: sum(e.items, 'imp'), abo: e.items.reduce((t, m) => t + Math.min(m.abo, m.imp), 0) };
  }).sort((a, b) => (a.sig ? a.sig.fecha : '9') < (b.sig ? b.sig.fecha : '9') ? -1 : 1);
  if (!lista.length) return '';
  const dia = f => { const d = parseDate(f); return `${d.getDate()} ${MESES_CORTO[d.getMonth()]}`; };
  return `<section class="an-card" aria-label="Avance de apartados">
      <h2 class="an-h">Avance de apartados</h2>
      ${lista.map(e => `<div class="cp-row"><div class="cp-top"><span class="cp-n">${esc(e.nombre)}</span><b>${fmtMoney(e.total)}</b></div><div class="cp-bar"><i style="width:${e.total ? Math.round(e.abo / e.total * 100) : 0}%"></i></div><div class="an-meta"><span>${e.pagados} de ${e.tot} pagos</span><span>${e.sig ? `Próximo ${dia(e.sig.fecha)} · ${fmtMoney(e.sig.pendiente)}` : 'Completa'}</span></div></div>`).join('')}
    </section>`;
}

/* Análisis: todo sigue al mes elegido (flechas, gráfica de meses o deslizar de lado). */
function renderAnalisis() {
  const all = movimientos.map(procesar);
  const pend = all.filter(m => m.pendiente > 0);
  const y = state.month.year, mo = state.month.month, mesSel = `${y}-${String(mo + 1).padStart(2, '0')}`, nomMes = MESES[mo];
  const abonadoMes = movimientos.reduce((t, m) => t + (m.pagos || []).reduce((s, p) => s + ((p.fecha || m.fecha).slice(0, 7) === mesSel ? p.monto : 0), 0), 0);
  /* El mes: lo mismo que la tabla de Inicio (pagos del mes; en el mes actual, también los atrasados de meses anteriores). */
  const delMesL = monthItems();
  const totMes = sum(delMesL, 'imp'), aboMes = delMesL.reduce((t, m) => t + Math.min(m.abo, m.imp), 0), faltaMes = sum(delMesL, 'pendiente');
  const pctMes = totMes ? Math.round(aboMes / totMes * 100) : 0;
  const tiles = [
    ['Atrasados', pend.filter(m => m.estado === 'Vencido').length, 'lg-b'],
    ['Próx. 30 días', pend.filter(m => { const d = daysFromToday(m.date); return d >= 0 && d <= 30; }).length],
    ['Liquidados', all.filter(m => m.estado === 'Pagado').length]
  ].map(([l, v, k]) => `<div class="kpi-lg an-t ${k || ''}"><span class="kpi-lg-t">${l}</span><span><span class="kpi-lg-m">${v}</span></span></div>`).join('');
  $('#kpi-dash').innerHTML = `<div class="pv-head"><button type="button" class="cal-arr" data-action="shift-month" data-d="-1" aria-label="Mes anterior">‹</button>${mesBar()}<button type="button" class="cal-arr" data-action="shift-month" data-d="1" aria-label="Mes siguiente">›</button></div>
    <div class="an-hero">
      <span class="an-hero-t">${nomMes}</span>
      <div class="an-hero-b">
        <div class="an-ring" role="img" aria-label="${pctMes} % pagado"><svg viewBox="0 0 36 36" aria-hidden="true"><circle cx="18" cy="18" r="15" fill="none" style="stroke:var(--line-3)" stroke-width="4"/><circle cx="18" cy="18" r="15" fill="none" style="stroke:var(--ink)" stroke-width="4" stroke-linecap="round" pathLength="100" stroke-dasharray="${pctMes} 100"/></svg><span>${pctMes} %</span></div>
        <div class="an-hero-n"><small>Falta por pagar</small><b>${fmtMoney(faltaMes)}</b><small>Abonado ${fmtMoney(aboMes)} de ${fmtMoney(totMes)}</small></div>
      </div>
    </div>
    <div class="kpi-legend sin-sub an">${tiles}</div>`;
  $('#kpi-dash').hidden = false;

  /* Mes a mes: nueve meses desde el actual (o desde el elegido si queda fuera); tocar uno lo elige. */
  const idxSel = y * 12 + mo, idxHoy = HOY.getFullYear() * 12 + HOY.getMonth();
  let ini = idxHoy; if (idxSel < ini) ini = idxSel; else if (idxSel > ini + 8) ini = idxSel - 8;
  const meses = Array.from({ length: 9 }, (_, k) => {
    const idx = ini + k, yy = Math.floor(idx / 12), mm = idx % 12;
    const l = all.filter(m => m.date.getFullYear() === yy && m.date.getMonth() === mm);
    return { idx, mo: mm, total: sum(l, 'imp'), pagado: Math.min(sum(l, 'abo'), sum(l, 'imp')) };
  });
  const top = Math.max(1, ...meses.map(m => m.total)), pesado = meses.reduce((a, m) => m.total > a.total ? m : a, meses[0]), prom = sum(meses, 'total') / meses.length;
  const grafica = `<section class="an-card" aria-label="Mes a mes">
      <h2 class="an-h">Mes a mes · total y pagado</h2>
      <div class="an2-chart">${meses.map(m => `<button type="button" class="an2-col" data-action="an-mes" data-idx="${m.idx}" aria-pressed="${m.idx === idxSel}" aria-label="${MESES[m.mo]}: total ${fmtMoney(m.total)}, pagado ${fmtMoney(m.pagado)}"><b>${m.total ? fmtK(m.total) : ''}</b><span class="an2-bar" style="height:${m.total ? Math.max(3, Math.round(m.total / top * 112)) : 0}px"><i style="height:${m.total ? (m.pagado / m.total * 100).toFixed(1) : 0}%"></i></span><small>${MESES_CORTO[m.mo]}</small></button>`).join('')}</div>
      <div class="an2-nota"><span>${pesado.total ? `Más pesado: ${MESES[pesado.mo]} ${fmtMoney(pesado.total)}` : ''}</span><span>Promedio ${fmtMoney(Math.round(prom))}</span></div>
    </section>`;

  /* Por categoría: lo del mes elegido, con su % */
  const porCat = new Map();
  delMesL.forEach(m => { const c = catOf(m.cat); porCat.set(c.id, { c, v: ((porCat.get(c.id) || {}).v || 0) + m.imp }); });
  const cats = [...porCat.values()].sort((a, c) => c.v - a.v), max = cats.length ? cats[0].v : 0;
  const porCategoria = `<section class="an-card" aria-label="Por categoría">
      <h2 class="an-h">Por categoría${cats.length ? ` · ${plural(cats.length, 'categoría', 'categorías')}` : ''}</h2>
      ${cats.length ? cats.map(({ c, v }) => `<div class="cp-row" data-cat="${esc(c.id)}"><div class="cp-top"><span class="cp-n">${esc(c.id)}<em class="pt-tag">${totMes ? Math.round(v / totMes * 100) : 0} %</em></span><b>${fmtMoney(v)}</b></div><div class="cp-bar"><i style="width:${(v / max * 100).toFixed(1)}%"></i></div></div>`).join('') : '<p class="an-vacio">No hay pagos en este mes.</p>'}
    </section>`;

  /* Aportado en el mes elegido por cada persona (abonos de pagos con fecha de ese mes). */
  const delMes = [], apCat = new Map();
  movimientos.forEach(m => (m.pagos || []).forEach(p => {
    if ((p.fecha || m.fecha).slice(0, 7) !== mesSel) return;
    delMes.push(p);
    if (!PERSONAS[p.quien]) return;
    const c = catOf(m.cat), e = apCat.get(c.id) || { c, por: Object.fromEntries(Object.keys(PERSONAS).map(k => [k, 0])) };
    e.por[p.quien] = r2(e.por[p.quien] + p.monto); apCat.set(c.id, e);
  }));
  const { por, sin } = porPersona(delMes), conQ = r2(abonadoMes - sin), ks = Object.keys(PERSONAS);
  const dif = ks.length === 2 ? r2(Math.abs(por[ks[0]] - por[ks[1]]) / 2) : 0, menos = ks.length === 2 && por[ks[0]] < por[ks[1]] ? ks[0] : ks[1];
  const catsAp = [...apCat.values()].map(e => ({ ...e, t: r2(ks.reduce((t, k) => t + e.por[k], 0)) })).sort((a, c) => c.t - a.t), maxAp = catsAp.length ? catsAp[0].t : 0;
  const aporte = ks.length < 2 ? `
    <section class="an-card an-linea" aria-label="Aportado en ${nomMes.toLowerCase()}"><span>Aportado en ${nomMes.toLowerCase()}</span><span>${ks.length ? `<b>${esc(PERSONAS[ks[0]])}</b> · ` : ''}<b>${fmtMoney(abonadoMes)}</b></span></section>` : `
    <section class="an-card" aria-label="Aportado en ${nomMes.toLowerCase()}">
      <h2 class="an-h">Aportado en ${nomMes.toLowerCase()}</h2>
      ${conQ ? `<div class="ap-dos">${ks.map((k, i) => `${i ? '<span class="ap-div" aria-hidden="true"></span>' : ''}<div><span class="ap-n">${avatar(k)}${PERSONAS[k]}</span><b>${fmtMoney(por[k])}</b><small>${Math.round(por[k] / conQ * 100)} %</small></div>`).join('')}</div>
      ${aportesBar(por, conQ)}
      <p class="ap-bal">${dif < 1 ? 'Van parejos' : `Para quedar a mitades, <b>${PERSONAS[menos]}</b> pondría <b>${fmtMoney(dif)}</b> más`}</p>
      ${catsAp.map(e => `<div class="cp-row"><div class="cp-top"><span class="cp-n">${esc(e.c.id)}</span><span class="ap-cv">${ks.map(k => fmtMoney(e.por[k])).join(' · ')}</span></div><div class="ap-bar" style="width:${(e.t / maxAp * 100).toFixed(1)}%">${ks.map(k => `<i class="ap-${k}" style="width:${e.t ? (e.por[k] / e.t * 100).toFixed(1) : 0}%"></i>`).join('')}</div></div>`).join('')}` : '<p class="an-vacio">Al abonar, elige quién aporta y aquí verás cuánto puso cada uno.</p>'}
      ${sin ? `<p class="ap-sin">Sin asignar: ${fmtMoney(sin)}</p>` : ''}
    </section>`;
  $('#list').innerHTML = `${grafica}${porCategoria}${metasHTML(all)}${conceptosHTML(delMesL)}${aporte}`;
}

function kpiDashboard(base, todo = false, vis = base) {
  /* Mosaicos con todo el mes; Total y Por pagar siguen los filtros encendidos. */
  const totalAbo = sum(base, 'abo');
  let totalImp = sum(base, 'imp'), pend = sum(base, 'pendiente');
  const yaL = base.filter(m => m.pendiente > 0 && daysFromToday(m.date) < 0);
  const porVencerL = base.filter(m => m.pendiente > 0 && daysFromToday(m.date) >= 0);
  const atrasado = sum(yaL, 'pendiente');
  const porVencer = sum(porVencerL, 'pendiente');
  /* Con filtros encendidos, Total y Por pagar suman exactamente los mosaicos encendidos (Pagado = abonado; los otros, lo que falta). */
  const fs = state.filter;
  if (fs.length) {
    const p = fs.includes('vencido') ? atrasado : 0, v = fs.includes('pendiente') ? porVencer : 0;
    pend = p + v; totalImp = pend + (fs.includes('pagado') ? totalAbo : 0);
  }

  const tiles = [
    { k: 'a', filter: 'pagado', label: todo ? 'Cubierto' : 'Pagado', v: totalAbo },
    { k: 'c', filter: 'pendiente', label: 'Por vencer', v: porVencer },
    { k: 'b', filter: 'vencido', label: 'Pagar ya', v: atrasado }
  ].map(t => {
    const on = state.filter.includes(t.filter);
    return `<button type="button" class="kpi-lg lg-${t.k}" data-action="filter" data-filter="${t.filter}" aria-pressed="${on}"><span class="kpi-lg-t">${t.label}</span><span><span class="kpi-lg-m">${fmtMoney(t.v)}</span></span></button>`;
  }).join('');

  return `
    <div class="kpi-legend sin-sub">${tiles}</div>
    <div class="kpi-split pagar">
      <button type="button" class="kpi-half" data-action="resumen" aria-label="Total del mes: mostrar todo" aria-pressed="${!state.filter.length && state.sort.col === 'fecha' && state.sort.asc}"><span class="kpi-sec">TOTAL</span><span class="kpi-pv">${fmtMoney(totalImp)}</span></button>
      <span class="kpi-div" aria-hidden="true"></span>
      <button type="button" class="kpi-half" data-action="resumen" aria-pressed="${!state.filter.length && state.sort.col === 'fecha' && state.sort.asc}"><span class="kpi-sec">${todo ? 'PENDIENTE' : 'POR PAGAR'}</span><span class="kpi-pv">${fmtMoney(pend)}</span></button>
    </div>`;
}

/* «Sincronizar ahora» de Ajustes: sincroniza con tu cuenta de una vez. */
async function syncRapido(btn) {
  if (!sync.connection()) return;
  btn.classList.add('girando'); btn.disabled = true;
  try {
    try { await sincronizar(); }
    catch (e) {
      if (e.code !== 'drop' || !window.confirm(`${e.message}\n\n¿Enviar de todos modos?`)) throw e;
      await sync.push(movimientos, metas, { dbOk, force: true });
    }
    toast('Sincronizado con tu cuenta');
  } catch (e) {
    sync.setCfg({ error: e.message || 'No se pudo sincronizar' });
    toast(e.message || 'No se pudo sincronizar');
  } finally {
    btn.classList.remove('girando'); btn.disabled = false;
    if (state.view === 'perfil' && sheet.el.hidden) renderPerfil();
  }
}

/* Sincronizar = traer la copia de la hoja, combinarla con lo de este teléfono y enviar el resultado.
   Si no se puede leer la hoja no se envía nada (así un teléfono nunca pisa lo que subió el otro). */
let sincronizando = null;
function sincronizar() {
  if (!sincronizando) sincronizando = (async () => {
    if (!dbOk) throw new Error('No se pudo abrir el almacenamiento de este teléfono; no se sincroniza.');
    await seriesWrite;
    const data = await sync.pull();
    if (data) {
      const r = sync.combinar({ movimientos, metas, borrados: sync.borrados() },
        { movimientos: sanear(data.movimientos), metas: sanear(data.metas), borrados: data.borrados && typeof data.borrados === 'object' ? data.borrados : {} });
      sync.guardarBorrados(r.borrados);
      const ops = {};
      [['movimientos', movimientos, r.movimientos], ['metas', metas, r.metas]].forEach(([st, antes, despues]) => {
        const ya = new Map(antes.map(x => [x.id, JSON.stringify(x)])), ids = new Set(despues.map(x => x.id));
        const put = despues.filter(x => ya.get(x.id) !== JSON.stringify(x)), remove = antes.filter(x => !ids.has(x.id)).map(x => x.id);
        if (put.length || remove.length) ops[st] = { put, remove };
      });
      if (Object.keys(ops).length) {
        await dbBatch(ops);
        movimientos = r.movimientos.sort(byFecha); metas = r.metas.sort(byFecha);
        await absorberPlanes();
        if (sheet.el.hidden) render(); else recargaPendiente = true;
      }
    }
    /* Cuenta vacía a propósito (p. ej. tras separarse): no hay nada que enviar y no es un error. */
    if (!movimientos.length && !metas.length) { sync.setCfg({ last: Date.now(), error: '', count: 0 }); return; }
    await sync.push(movimientos, metas, { dbOk });
  })().finally(() => { sincronizando = null; });
  return sincronizando;
}

/* Deja solo registros completos (id, fecha, concepto, importe); así uno malo nunca vacía la base a medias. */
function sanear(list) {
  const ids = new Set(), ok = [];
  for (const x of Array.isArray(list) ? list : []) {
    if (!x || typeof x !== 'object' || typeof x.id !== 'string' || !x.id || ids.has(x.id)) continue;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(String(x.fecha)) || typeof x.conc !== 'string' || !Number.isFinite(+x.imp) || +x.imp < 0) continue;
    const pagos = Array.isArray(x.pagos) ? x.pagos.filter(p => p && Number.isFinite(+p.monto) && +p.monto > 0).map(p => ({ fecha: p.fecha || null, monto: +p.monto, ...(p.quien ? { quien: String(p.quien) } : {}), ...(Number.isFinite(+p.t) && +p.t > 0 ? { t: +p.t } : {}) })) : [];
    ids.add(x.id);
    const abo = r2(pagos.reduce((t, p) => t + p.monto, 0));
    ok.push({ ...x, imp: x.acum ? abo : +x.imp, pagos, abo });
  }
  return ok;
}

/* ---- Finanzas compartidas (compartir.js): lista de personas, invitar y salir ---- */
const inicial = m => String(m.alias || m.nombre || m.email || '?').trim().charAt(0).toUpperCase();
async function cargarCompartir() {
  if (!$('#pareja-grp')) return;
  try {
    const r = await comp.estado();
    ultimaPareja = r;
    aplicarMiembros(r.miembros);
    const g = $('#pareja-grp');
    if (g) g.innerHTML = parejaHTML(r);
  } catch (e) { /* sin red: se queda lo que ya se dibujó */ }
}
/* Hoja de «Pareja»: dejar de compartir, o quitar la invitación enviada. */
function openPareja() {
  const yo = usuario() ? usuario().email.toLowerCase() : '';
  const otro = ultimaPareja.miembros.find(m => String(m.email).toLowerCase() !== yo), env = ultimaPareja.enviadas[0];
  sheet.ctx = { type: 'pareja' };
  if (otro) {
    const n = otro.alias || otro.nombre || otro.email;
    openSheet(n, `<p class="note">Comparten las mismas finanzas con <b>${esc(n)}</b> (${esc(otro.email)}). Lo que anota cualquiera aparece en los dos teléfonos.</p>
      <button type="button" class="s-link" data-action="pareja-salir">Dejar de compartir</button>`);
  } else if (env) {
    openSheet('Invitación enviada', `<p class="note">La invitación para <b>${esc(env.email)}</b> le aparece en su app cuando entre con esa cuenta. Cuando la acepte, verán las mismas finanzas.</p>
      <button type="button" class="s-link" data-action="pareja-quitar" data-email="${esc(env.email)}">Quitar invitación</button>`);
  } else return;
  sheet.panel.focus({ preventScroll: true });
}
function openAlias() {
  const yo = usuario(), k = miPersona();
  sheet.ctx = { type: 'alias' };
  openSheet('Tu nombre', `
    <p class="note">Así te verá la otra persona y así aparece en «Responsable» y «¿Quién aporta?». Déjalo vacío para usar el nombre de tu cuenta de Google.</p>
    <form id="alias-form" class="s-form" autocomplete="off">
      <label class="q-lab" for="alias-in">Nombre</label>
      <label class="fld" for="alias-in"><input id="alias-in" type="text" maxlength="24" autocomplete="off" placeholder="${esc(yo && yo.nombre ? yo.nombre.split(' ')[0] : 'Tu nombre')}" value="${esc(PERSONAS[k] || '')}"></label>
      <p class="form-error" id="alias-error" role="alert"></p>
      <button type="submit" class="btn btn-primary" id="alias-ok">Guardar</button>
    </form>`);
  sheet.panel.focus({ preventScroll: true });
}
async function submitAlias() {
  const btn = $('#alias-ok'), v = $('#alias-in').value.trim();
  btn.disabled = true; btn.textContent = 'Guardando…';
  try {
    await comp.ponerAlias(v);
    closeSheet(); await refrescarPersonas(); toast('Nombre guardado'); render();
  } catch (e) { $('#alias-error').textContent = e.message || 'No se pudo guardar'; btn.disabled = false; btn.textContent = 'Guardar'; }
}
function openInvitar() {
  sheet.ctx = { type: 'invitar' };
  openSheet('Invitar a alguien', `
    <p class="note">Escribe el correo de Google de esa persona. No se envía ningún correo: la invitación le aparece en su app cuando entre con esa cuenta.</p>
    <form id="invitar-form" class="s-form" autocomplete="off">
      <label class="q-lab" for="inv-email">Correo</label>
      <label class="fld" for="inv-email"><input id="inv-email" type="email" inputmode="email" autocomplete="off" placeholder="correo@gmail.com" required></label>
      <p class="form-error" id="inv-form-error" role="alert"></p>
      <button type="submit" class="btn btn-primary" id="inv-enviar">Invitar</button>
    </form>`);
  sheet.panel.focus({ preventScroll: true });
}
async function submitInvitar() {
  const email = $('#inv-email').value.trim(), btn = $('#inv-enviar');
  btn.disabled = true; btn.textContent = 'Invitando…';
  try {
    await comp.invitar(email);
    closeSheet(); toast('Invitación lista: le aparecerá en su app'); if (state.view === 'perfil') renderPerfil();
  } catch (e) {
    $('#inv-form-error').textContent = e.message || 'No se pudo invitar';
    btn.disabled = false; btn.textContent = 'Invitar';
  }
}
/* «Eliminar todos los datos» (Ajustes): vacía este teléfono y, con sesión, la nube de la cuenta. Antes de vaciar anota una marca de
   borrado por cada registro y abono (los de este teléfono y los de la nube): otro teléfono que aún los tenga los pierde al sincronizar
   en vez de volver a subirlos. Lo que se importe después (con fecha de cambio posterior) sí se queda. */
async function borrarTodo() {
  const conn = sync.connection(), compartida = ultimaPareja.miembros.length > 1, n = movimientos.length + metas.length;
  if (!window.confirm(`¿Eliminar TODOS los datos? Se borran ${plural(n, 'pago', 'pagos')} de este teléfono${conn ? ' y de la nube de tu cuenta' : ''}${compartida ? '. Como comparten cuenta, la otra persona también los perderá' : ''}. No se puede deshacer.`)) return;
  if (compartida && !window.confirm('Segunda confirmación: la cuenta compartida quedará vacía para los dos. ¿Eliminar todo?')) return;
  clearTimeout(autoTimer);
  try {
    if (sincronizando) await sincronizando.catch(() => {});
    const ahora = Date.now(), b = { ...sync.borrados() };
    const marcar = (store, lista) => (lista || []).forEach(x => {
      if (!x || x.id == null) return;
      b[`${store}:${x.id}`] = ahora;
      (x.pagos || []).forEach(p => { if (p && p.t) b[`p:${p.t}`] = ahora; });
    });
    marcar('movimientos', movimientos); marcar('metas', metas);
    if (conn) {
      const data = await sync.pull();
      if (data) { marcar('movimientos', data.movimientos); marcar('metas', data.metas); }
      await sync.vaciarNube(b);
    }
    await dbBatch({ movimientos: { clear: true }, metas: { clear: true } });
    sync.guardarBorrados(b);
    sync.setCfg({ count: 0, ...(conn ? {} : { last: 0 }), error: '' });
    movimientos = []; metas = [];
    closeSheet(); render(); toast('Datos eliminados');
  } catch (e) { toast(e.message || 'No se pudo eliminar'); }
}
async function salirCompartir() {
  if (!window.confirm('¿Dejar de compartir? Te quedas solo con los pagos donde eres el responsable; los demás se quedan con la otra persona, y ya no verán lo que anote el otro.')) return;
  try { await comp.salir(); sync.olvidarHogar(); sync.guardarBorrados({}); await refrescarPersonas(); toast('Dejaste de compartir'); try { await sincronizar(); } catch (e) { /* se sincroniza sola después */ } renderPerfil(); } catch (e) { toast(e.message || 'No se pudo salir'); }
}
/* Invitación recibida: pantalla completa al entrar (y al volver a la app) si alguien invitó a este correo. */
/* Mi letra (e/k) en la cuenta compartida, según los miembros que devuelve la nube. */
const slotMio = miembros => { const yo = usuario() ? usuario().email.toLowerCase() : '', m = miembros.find(x => String(x.email).toLowerCase() === yo); return m && m.slot === 'k' ? 'k' : 'e'; };
/* Al unirme a otra cuenta mi letra puede cambiar (p. ej. de e a k): lo que ya tenía anotado a mi nombre pasa a la letra nueva. */
async function remapearPersona(de, a) {
  for (const m of movimientos) {
    let cambio = false;
    if (m.resp === de) { m.resp = a; cambio = true; }
    (m.pagos || []).forEach(p => { if (p.quien === de) { p.quien = a; cambio = true; } });
    if (cambio) await persist(m);
  }
}
const invPospuestas = new Set();
let invActual = null;
async function revisarInvitaciones() {
  const el = $('#invita');
  if (!haySesion() || navigator.onLine === false || !el.hidden || !$('#login').hidden) return;
  try {
    const lista = (await comp.misInvitaciones()).filter(i => !invPospuestas.has(i.id));
    if (!lista.length || !el.hidden) return;
    invActual = lista[0];
    const nom = invActual.de_nombre || invActual.de_email;
    $('#inv-de').textContent = `${nom.split(' ')[0]} te invitó`;
    $('#inv-av').textContent = nom.charAt(0).toUpperCase();
    $('#inv-nombre').textContent = nom; $('#inv-de-email').textContent = invActual.de_email;
    $('#inv-pagos').textContent = invActual.pagos ? plural(invActual.pagos, 'pago', 'pagos') : 'Aún sin pagos';
    $('#inv-error').textContent = '';
    el.hidden = false;
  } catch (e) { /* sin red o sin sesión: se revisa después */ }
}
$('#inv-no').addEventListener('click', () => { if (invActual) invPospuestas.add(invActual.id); $('#invita').hidden = true; });
$('#inv-si').addEventListener('click', async () => {
  const b = $('#inv-si'); b.disabled = true; b.textContent = 'Uniéndome…';
  try {
    const antes = slotMio(await comp.miembros());
    await comp.aceptar(invActual.id);
    const ahora = slotMio(await comp.miembros());
    if (antes !== ahora) await remapearPersona(antes, ahora);
    sync.olvidarHogar();
    sync.guardarBorrados({}); /* los borrados de la cuenta anterior no valen en la nueva */
    refrescarPersonas();
    $('#invita').hidden = true; toast('Ya comparten sus finanzas');
    try { await sincronizar(); } catch (e) { /* ya se unió; se sincroniza sola en cuanto se pueda */ }
    if (state.view === 'perfil') renderPerfil();
  } catch (e) { $('#inv-error').textContent = e.message || 'No se pudo aceptar'; }
  finally { b.disabled = false; b.textContent = 'Aceptar y unirme'; }
});

function download(name, text, type) {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = document.createElement('a');
  a.href = url; a.download = name;
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function openImport(msg = '') {
  sheet.ctx = { type: 'import' };
  openSheet('Importar datos', `
    <p class="note">Elige un archivo <b>JSON</b> (el de Exportar) o un <b>CSV</b> con las columnas Tipo, Fecha, Concepto, Categoría, Importe y Abonado. También sirve una hoja de Excel guardada como CSV: se omiten los renglones de Ingreso.</p>
    <div class="imp-pick">
      <span class="btn btn-primary file-btn">Elegir archivo<input type="file" id="imp-file" accept=".json,.csv,.txt,application/json,text/csv" aria-label="Elegir archivo para importar"></span>
      <button type="button" class="btn btn-soft" data-action="template">Descargar plantilla CSV</button>
    </div>
    <p class="form-error" id="imp-error" role="alert">${esc(msg)}</p>`);
  sheet.panel.focus({ preventScroll: true });
}

async function readImportFile(file) {
  if (!file) return;
  try {
    if (file.size > 5e6) throw new Error('El archivo pesa más de 5 MB.');
    showImportPreview(file.name, parseImport(await file.text(), CATS));
  } catch (err) {
    $('#imp-error').textContent = err.message || 'No pude leer el archivo.';
  }
}

function showImportPreview(name, p) {
  const movIds = new Set(movimientos.map(x => x.id)), metIds = new Set(metas.map(x => x.id));
  const total = p.movimientos.length + p.metas.length;
  const existen = p.movimientos.filter(x => movIds.has(x.id)).length + p.metas.filter(x => metIds.has(x.id)).length;
  const label = `Importar ${plural(total, 'registro', 'registros')}`;
  const have = movimientos.length + metas.length > 0;
  sheet.ctx = { type: 'import', parsed: p };
  openSheet('Importar datos', `
    <p class="imp-file">${esc(name)}</p>
    <div class="figs">
      <div class="fig"><span>Pagos</span><b>${p.movimientos.length + p.metas.length}</b></div>
      <div class="fig"><span>Importe</span><b>${fmtMoney(sum(p.movimientos, 'imp') + sum(p.metas, 'imp'))}</b></div>
    </div>
    <p class="note">${total ? `${plural(total - existen, 'nuevo', 'nuevos')}${existen ? ` · ${existen} ya existen y se actualizan` : ''}` : 'No encontré pagos en el archivo.'}${p.ingresos ? ` · ${plural(p.ingresos, 'ingreso omitido', 'ingresos omitidos')} (Finanzas no registra ingresos)` : ''}</p>
    ${p.skipped.length ? `<details class="imp-skip"><summary>${plural(p.skipped.length, 'renglón omitido', 'renglones omitidos')}</summary><ul>${p.skipped.slice(0, 10).map(s => `<li>${esc(s.where)}: ${esc(s.reason)}</li>`).join('')}${p.skipped.length > 10 ? `<li>…y ${p.skipped.length - 10} más</li>` : ''}</ul></details>` : ''}
    ${total && have ? `<div role="radiogroup" aria-labelledby="imp-mode-l">
      <span class="label" id="imp-mode-l">¿Cómo lo importo?</span>
      <label class="opt"><input type="radio" name="imp-mode" value="add" checked><span>Agregar a lo que ya tengo<small>No borra nada; lo que ya existe se actualiza y conserva sus abonos.</small></span></label>
      <label class="opt"><input type="radio" name="imp-mode" value="replace"><span>Reemplazar todo<small>Borra tus ${plural(movimientos.length + metas.length, 'pago', 'pagos')} actuales y deja solo lo del archivo.</small></span></label>
    </div>` : ''}
    <div class="btn-row">
      <button type="button" class="btn btn-soft" data-action="open-import">Otro archivo</button>
      ${total ? `<button type="button" class="btn btn-primary" id="imp-go" data-action="import-go" data-label="${label}">${label}</button>` : ''}
    </div>`);
  sheet.panel.focus({ preventScroll: true });
}

const copyOf = list => list.map(x => ({ ...x, pagos: (x.pagos || []).map(p => ({ ...p })) }));

async function applyImport() {
  const p = sheet.ctx && sheet.ctx.parsed;
  if (!p) return;
  const replace = (document.querySelector('input[name=imp-mode]:checked') || {}).value === 'replace';
  const snap = { mov: copyOf(movimientos), met: copyOf(metas) };
  const now = Date.now();
  const stamp = x => ({ ...x, createdAt: x.createdAt || now, updatedAt: now });
  try {
    /* En «Agregar», si el registro ya existe se conservan los abonos y la repetición que tenga la app. */
    const unir = (nuevos, actuales) => nuevos.map(x => {
      const ya = replace ? null : actuales.find(m => m.id === x.id);
      if (!ya) return stamp(x);
      const conservar = ya.abo >= x.abo;
      return stamp({ ...(conservar ? { ...x, pagos: ya.pagos, abo: ya.abo } : x), ...(ya.serie && !x.serie ? { serie: ya.serie, repite: ya.repite, freq: ya.freq, fin: ya.fin } : {}), createdAt: ya.createdAt });
    });
    await dbBatch({ movimientos: { clear: replace, put: unir(p.movimientos, movimientos) }, metas: { clear: replace, put: unir(p.metas, metas) } });
    if (replace) {
      const b = sync.borrados(), traen = new Set([...p.movimientos.map(x => 'movimientos:' + x.id), ...p.metas.map(x => 'metas:' + x.id)]);
      [...movimientos.map(x => 'movimientos:' + x.id), ...metas.map(x => 'metas:' + x.id)].forEach(k => { if (!traen.has(k)) b[k] = now; });
      sync.guardarBorrados(b);
    }
    movimientos = (await db.all('movimientos')).sort(byFecha);
    metas = (await db.all('metas')).sort(byFecha);
    await absorberPlanes();
    autoSync();
  } catch (e) {
    return toast('No se pudo importar en este dispositivo');
  }
  setView(state.view);
  toast(`Importado: ${plural(p.movimientos.length + p.metas.length, 'pago', 'pagos')}`, { label: 'Deshacer', run: () => undoImport(snap) });
}

async function undoImport(snap) {
  try {
    await dbBatch({ movimientos: { clear: true, put: snap.mov }, metas: { clear: true, put: snap.met } });
    sync.quitarBorrado([...snap.mov.map(x => `movimientos:${x.id}`), ...snap.met.map(x => `metas:${x.id}`)]);
  } catch (e) {
    return toast('No se pudo deshacer');
  }
  movimientos = copyOf(snap.mov).sort(byFecha);
  metas = copyOf(snap.met).sort(byFecha);
  render();
  toast('Importación deshecha');
}

/* =========================================================
   Acciones
   ========================================================= */
function setView(v) {
  closeSheet();
  state.view = v;
  lsSet(KEYS.view, v);
  state.filter = [];
  state.provPer = '';
  state.search = '';
  $('#search').value = '';
  $('#search-bar').hidden = true;
  window.scrollTo(0, 0);
  render();
}

function setGrouping(g) {
  state.grouping = g;
  lsSet(KEYS.group, g);
  render();
  /* Aviso de una sola vez: ya no hay flechas, el mes se cambia deslizando. */
  if (!lsGet(KEYS.hint)) {
    lsSet(KEYS.hint, '1');
    toast('Desliza sobre el mes para cambiarlo');
  }
}

function shiftMonth(delta) {
  const d = new Date(state.month.year, state.month.month + delta, 1);
  state.month = { year: d.getFullYear(), month: d.getMonth() };
  render();
  if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
    ['#list', '#s-amount', '#month-text'].forEach(sel => {
      const el = $(sel);
      if (el && el.animate) el.animate(
        [{ transform: `translateX(${delta * 28}px)`, opacity: .25 }, { transform: 'none', opacity: 1 }],
        { duration: 200, easing: 'ease-out' }
      );
    });
  }
}

document.addEventListener('click', async e => {
  const t = e.target.closest('[data-action]');
  if (!t) return;
  const a = t.dataset.action;
  switch (a) {
    case 'backdrop': if (e.target === t) requestClose(); break;
    case 'close-sheet': requestClose(); break;
    case 'share-month': shareMonth(); break;
    case 'share-month-pdf': shareMonth(true); break;
    case 'fondo': shareFondo(t.dataset); break;
    case 'fondo-apartar': shareFondo(datosFondoApartar()); break;
    case 'invitar': openInvitar(); break;
    case 'alias': openAlias(); break;
    case 'pareja': openPareja(); break;
    case 'pareja-salir': closeSheet(); salirCompartir(); break;
    case 'pareja-quitar': { const em = t.dataset.email; closeSheet(); comp.quitarInvitacion(em).then(() => cargarCompartir()).catch(e => toast(e.message || 'No se pudo quitar')); break; }
    case 'sync-estado': { const c = sync.getCfg(); toast(c.error ? c.error : c.last ? `Sincronizado a las ${new Date(c.last).toLocaleTimeString('es-MX', { hour: 'numeric', minute: '2-digit' })}` : 'Aún no se ha sincronizado'); break; }
    case 'borrar-todo': borrarTodo(); break;
    case 'cerrar-sesion': cerrarSesion().then(() => { loginEl.hidden = false; }); break;
    case 'open-import': openImport(); break;
    case 'export-json':
      download(`finanzas-${toISO(HOY)}.json`, exportJSON(movimientos, metas), 'application/json');
      closeSheet(); toast(`Descargado: ${plural(movimientos.length + metas.length, 'pago', 'pagos')}`);
      break;
    case 'export-csv':
      download(`finanzas-${toISO(HOY)}.csv`, '\uFEFF' + exportCSV(movimientos, metas), 'text/csv');
      closeSheet(); toast(`Descargado: ${plural(movimientos.length + metas.length, 'pago', 'pagos')}`);
      break;
    case 'template': download('plantilla-finanzas.csv', '\uFEFF' + templateCSV(), 'text/csv'); break;
    case 'import-go': await applyImport(); break;
    case 'search-toggle': {
      const bar = $('#search-bar');
      bar.hidden = !bar.hidden;
      t.setAttribute('aria-expanded', String(!bar.hidden));
      if (!bar.hidden) $('#search').focus();
      else if (state.search) { state.search = ''; $('#search').value = ''; render(); }
      break;
    }
    case 'view': if (t.dataset.view !== state.view) setView(t.dataset.view); break;
    case 'cal-corto': state.provCorto = !state.provCorto; render(); break;
    case 'pr-sort': { const k = t.dataset.col, o = state.provSort; state.provSort = { col: k, asc: o.col === k ? !o.asc : false }; render(); break; }
    case 'pr-toggle': case 'pr-mk': case 'pr-mk-si': case 'pr-qa': case 'pr-qa-si': case 'pr-det': case 'pr-edit': provAccion(a, t); break;
    case 'add': openRapido(); break;
    case 'r-cat': { const c = sheet.ctx; c.cat = t.dataset.cat; c.catElegida = true; pintarRapido(); break; }
    case 'r-catpanel': sheet.ctx.panel = !sheet.ctx.panel; pintarRapido(); break;
    case 'r-fecha': { const c = sheet.ctx; c.off = c.off === 0 ? -1 : c.off === -1 ? 1 : 0; pintarRapido(); break; }
    case 'r-pag': sheet.ctx.pagado = !sheet.ctx.pagado; pintarRapido(); break;
    case 'r-resp': { const c = sheet.ctx, ks = Object.keys(PERSONAS); c.resp = ks[(ks.indexOf(c.resp) + 1) % ks.length]; pintarRapido(); break; }
    case 'r-fr': { const i = $('#r-linea'); i.value = t.dataset.linea; i.focus(); pintarRapido(); break; }
    case 'r-mas': {
      const { conc, imp } = parsearLinea($('#r-linea').value);
      openForm(null);
      if (imp > 0) $('#f-imp').value = String(imp);
      if (conc) { const f = $('#f-conc'); f.value = conc; f.dispatchEvent(new Event('input', { bubbles: true })); }
      break;
    }
    case 'f-date': { $('#f-fecha').value = addDays(+t.dataset.off); pintarFecha(); break; }
    case 'discard-no': dismissDiscard(); break;
    case 'discard-yes': { const go = sheet.discard; $('#discard').remove(); if (go) go(); break; }
    case 'group': setGrouping(t.dataset.group); break;
    case 'month-picker': openMonthPicker(); break;
    case 'pick-month': state.month = { year: +t.dataset.year, month: +t.dataset.month }; closeSheet(); render(); break;
    case 'pick-today': state.month = { year: HOY.getFullYear(), month: HOY.getMonth() }; closeSheet(); render(); break;
    case 'resumen': state.calDia = ''; state.filter = []; state.sort = { col: 'fecha', asc: true }; render(); break;
    case 'sort': { const k = t.dataset.col, key = 'sort'; state[key] = { col: k, asc: state[key].col === k ? !state[key].asc : true }; render(); break; }
    case 'filter': { state.calDia = ''; const f = t.dataset.filter; state.filter = state.filter.includes(f) ? state.filter.filter(x => x !== f) : [...state.filter, f]; render(); break; }
    case 'prov-f': {
      /* Pagado, Pendiente (por vencer) y Atrasados se encienden y apagan cada uno por su lado; Total no hace nada. */
      state.calDia = '';
      const f = t.dataset.f === 'pend' ? 'porvencer' : t.dataset.f, F = state.provF;
      state.provF = F.includes(f) ? F.filter(x => x !== f) : [...F, f];
      render(); break;
    }
    case 'prov-prev': state.provPrev = !state.provPrev; render(); break;
    case 'prov-per': state.provPer = state.provPer === t.dataset.per ? '' : t.dataset.per; render(); break;
    case 'prov-mes': state.provMes = !state.provMes; state.calDia = ''; render(); break;
    case 'cal-modo': state.provMes = t.dataset.m === 'mes'; state.calDia = ''; render(); break;
    case 'cal-hoy': state.month = { year: HOY.getFullYear(), month: HOY.getMonth() }; state.provOff = 0; state.calDia = toISO(HOY); render(); break;
    case 'prov-sem': state.provOff += Number(t.dataset.d); state.calDia = ''; render(); break;
    case 'cal-dia': {
      /* General (v306): el día elegido deja en la tabla única solo ese día (lo que vence y lo que se aparta); tocarlo otra vez, o «Quitar filtro», vuelve al mes. */
      state.calDia = state.calDia === t.dataset.dia ? '' : t.dataset.dia;
      render();  /* v312: sin deslizamiento automático al tocar un día */
      break;
    }
    case 'shift-month': shiftMonth(Number(t.dataset.d)); break;
    case 'toggle-group': {
      const sec = t.closest('.group');
      const open = !sec.classList.contains('open');
      sec.classList.toggle('open', open);
      t.setAttribute('aria-expanded', String(open));
      state.open[t.dataset.gkey] = open;
      break;
    }
    case 'open': openDetail(t.dataset.id); break;
    case 'acc': {
      const open = t.getAttribute('aria-expanded') !== 'true';
      t.setAttribute('aria-expanded', String(open));
      $('#' + t.getAttribute('aria-controls')).hidden = !open;
      break;
    }
    case 'an-mes': { const ix = Number(t.dataset.idx); state.month = { year: Math.floor(ix / 12), month: ix % 12 }; state.conceptosTodos = false; render(); break; }
    case 'conc-todos': state.conceptosTodos = !state.conceptosTodos; render(); break;
    case 'sync-card': { const sm = $('small', t); if (sm) sm.textContent = 'Sincronizando…'; await syncRapido(t); break; }
    case 'resp': { const ya = t.getAttribute('aria-pressed') === 'true'; $$('button', t.parentElement).forEach(b => b.setAttribute('aria-pressed', String(b === t && !ya))); break; }
    case 'quien':
      $$('button', t.parentElement).forEach(b => b.setAttribute('aria-pressed', String(b === t)));
      if (sheet.ctx && sheet.ctx.type === 'detail') lsSet('finanzas_quien', t.dataset.q);
      break;
    case 'abono-edit': openAbonoEdit(sheet.ctx.id, +t.dataset.idx); break;
    case 'abono-back': openDetail(sheet.ctx.id); break;
    case 'abono-del': {
      const { id, idx } = sheet.ctx;
      const m = movimientos.find(x => x.id === id);
      if (m && m.pagos && m.pagos[idx]) { const [q] = m.pagos.splice(idx, 1); if (q.t) sync.marcarBorrado(`p:${q.t}`); syncAbo(m); finish(m, 'Abono eliminado'); }
      break;
    }
    case 'reopen': {
      const m = movimientos.find(x => x.id === sheet.ctx.id);
      if (m && m.pagos && m.pagos.length) { const q = m.pagos.pop(); if (q.t) sync.marcarBorrado(`p:${q.t}`); syncAbo(m); const ok = await persist(m); closeSheet(); render(); toast(ok ? 'Último abono deshecho' : 'No se pudo guardar en este dispositivo'); }
      break;
    }
    case 'edit': openForm(sheet.ctx.id); break;
    case 'delete': {
      const id = sheet.ctx.id;
      const item = movimientos.find(m => m.id === id);
      if (!item) break;
      /* Eliminar una copia solo salta ese mes: la serie sigue (para detenerla se apaga «Se repite» al editar o se pone «Termina»). */
      const hermanos = item.serie ? movimientos.filter(m => m.serie === item.serie && m.id !== id) : [];
      const previo = hermanos.length && item.repite ? hermanos : null;
      if (previo) for (const h of previo) { h.omitidos = [...new Set([...(h.omitidos || []), item.fecha])]; await persist(h); }
      movimientos = movimientos.filter(m => m.id !== id);
      await unpersist(id);
      closeSheet(); render();
      toast(previo ? 'Eliminado · se salta ese mes' : 'Eliminado', { label: 'Deshacer', run: async () => {
        movimientos.push(item);
        movimientos.sort(byFecha);
        if (previo) for (const h of previo) { h.omitidos = (h.omitidos || []).filter(f => f !== item.fecha); if (!h.omitidos.length) delete h.omitidos; await persist(h); }
        await persist(item); reveal(item); render();
        toast('Restaurado');
      } });
      break;
    }
  }
});

document.addEventListener('input', e => {
  if (e.target.id === 'abono') {
    e.target.value = e.target.value.replace(/[^\d.,]/g, '');
    const v = peso(parseFloat(e.target.value.replace(',', '.')) || 0), pend = sheet.ctx.pend;
    $('#abono-btn').textContent = v >= pend ? `Pagar ${fmtMoney(pend)}` : v > 0 ? `Abonar ${fmtMoney(v)}` : 'Abonar';
  }
  if (e.target.id === 'f-imp') { e.target.value = e.target.value.replace(/[^\d.,]/g, ''); e.target.style.width = Math.max(1, e.target.value.length) + 'ch'; }
  /* Si el nombre ya existe, se marca la categoría que ya tenía. */
  if (e.target.id === 'f-conc' && sheet.ctx && !sheet.ctx.id) {
    const x = sugerencias(e.target.value).find(y => llave(y.nombre) === llave(e.target.value));
    const r = x && $(`input[name=f-cat][value="${catOf(x.cat).id}"]`);
    if (r && !r.checked) { r.checked = true; r.dispatchEvent(new Event('change', { bubbles: true })); }
  }
  if (e.target.id === 'f-fecha') pintarFecha();
});
/* Enter en el monto pasa al concepto; Enter en el concepto guarda. */
document.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.id === 'f-imp') { e.preventDefault(); $('#f-conc').focus(); } });

document.addEventListener('change', e => {
  if (e.target.id === 'f-paid') { sheet.ctx.pagadoManual = true; pintarFecha(); }
  else if (e.target.id === 'f-fecha') pintarFecha();
  else if (['f-rep', 'f-fin', 'f-imp'].includes(e.target.id) || e.target.name === 'f-freq') actualizarFin();
  if (e.target.name === 'f-cat' && sheet.ctx) { const c = CATS.find(x => x.id === e.target.value); if (c) sheet.ctx.cat = catString(c); }
  if (e.target.id === 'imp-file') readImportFile(e.target.files[0]);
  if (e.target.name === 'imp-mode') {
    const replace = e.target.value === 'replace', go = $('#imp-go');
    go.textContent = replace ? 'Reemplazar todo' : go.dataset.label;
    go.className = `btn ${replace ? 'btn-danger' : 'btn-primary'}`;
  }
});

document.addEventListener('submit', e => {
  if (e.target.id === 'form') { e.preventDefault(); submitForm(); }
  else if (e.target.id === 'abono-form') { e.preventDefault(); submitAbono(); }
  else if (e.target.id === 'rapido-form') { e.preventDefault(); guardarRapido(); }
  else if (e.target.id === 'invitar-form') { e.preventDefault(); submitInvitar(); }
  else if (e.target.id === 'alias-form') { e.preventDefault(); submitAlias(); }
  else if (e.target.id === 'abono-edit-form') { e.preventDefault(); submitAbonoEdit(); }
});

$('#search').addEventListener('input', e => { state.search = e.target.value; render(); });
document.addEventListener('input', e => {
  if (e.target.id === 'r-linea') pintarRapido();
  if (e.target.getAttribute('aria-invalid')) {
    e.target.removeAttribute('aria-invalid');
    const m = $('#' + e.target.getAttribute('aria-describedby'));
    if (m) m.textContent = '';
  }
});
document.addEventListener('keydown', e => {
  if (e.key === 'Escape') { requestClose(); return; }
  /* Tab da la vuelta dentro de la hoja abierta */
  if (e.key === 'Tab' && !sheet.el.hidden) {
    const f = $$('button, input, [tabindex]:not([tabindex="-1"])', sheet.panel).filter(el => !el.disabled && el.offsetParent !== null);
    if (!f.length) return;
    const first = f[0], last = f[f.length - 1], cur = document.activeElement;
    if (e.shiftKey && (cur === first || cur === sheet.panel)) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && cur === last) { e.preventDefault(); first.focus(); }
    return;
  }
  /* Alternativa con teclado al swipe: flechas sobre el nombre del mes */
  const label = $('#month-label');
  if ((e.key === 'ArrowLeft' || e.key === 'ArrowRight') && document.activeElement === label && !label.disabled) {
    e.preventDefault();
    shiftMonth(e.key === 'ArrowRight' ? 1 : -1);
  }
});

/* Swipe horizontal para cambiar de mes (gastos agrupados por categoría) */
(() => {
  let sx = 0, sy = 0, t0 = 0, tracking = false;
  const zone = el => el && el.closest && el.closest('.header-title-row, .pt-mes');
  document.addEventListener('touchstart', e => {
    tracking = e.touches.length === 1 && !!zone(e.target);
    if (!tracking) return;
    sx = e.touches[0].clientX; sy = e.touches[0].clientY; t0 = Date.now();
  }, { passive: true });
  document.addEventListener('touchend', e => {
    if (!tracking) return;
    tracking = false;
    if (state.view !== 'gastos' || !sheet.el.hidden) return;
    const t = e.changedTouches[0];
    const dx = t.clientX - sx, dy = t.clientY - sy;
    if (Date.now() - t0 > 700 || Math.abs(dx) < 60 || Math.abs(dx) < Math.abs(dy) * 1.6) return;
    shiftMonth(dx < 0 ? 1 : -1);
  }, { passive: true });
})();

/* Deslizar de lado cambia de mes en Inicio, Calendario y Análisis (en cualquier parte de la pantalla; en la vista Semana del Calendario cambia de semana). */
(() => {
  let sx = 0, sy = 0, t0 = 0, on = false;
  const VISTAS = ['provisional', 'calendario', 'provision', 'analisis'];
  document.addEventListener('touchstart', e => {
    on = e.touches.length === 1 && VISTAS.includes(state.view) && sheet.el.hidden && !!(e.target.closest && e.target.closest('#kpi-dash, #list'));
    if (!on) return;
    sx = e.touches[0].clientX; sy = e.touches[0].clientY; t0 = Date.now();
  }, { passive: true });
  document.addEventListener('touchend', e => {
    if (!on) return;
    on = false;
    if (!sheet.el.hidden) return;
    const t = e.changedTouches[0], dx = t.clientX - sx, dy = t.clientY - sy;
    if (Date.now() - t0 > 700 || Math.abs(dx) < 50 || Math.abs(dx) < Math.abs(dy) * 1.4) return;
    const delta = dx < 0 ? 1 : -1;
    if (state.view === 'calendario' && !state.provMes) { state.provOff += delta; state.calDia = ''; render(); return; }
    shiftMonth(delta);
  }, { passive: true });
})();

/* =========================================================
   Inicio
   ========================================================= */
document.addEventListener('visibilitychange', () => { if (!document.hidden) { if (refrescarHoy()) render(); recargarDatos(); autoSincronizar(); revisarInvitaciones(); refrescarPersonas(); } });
setInterval(autoSincronizar, 120000);
addEventListener('online', autoSincronizar);
setTimeout(autoSincronizar, 2000);
(function programarMedianoche() {
  const sig = new Date(); sig.setHours(24, 0, 5, 0);
  setTimeout(() => { if (refrescarHoy()) render(); programarMedianoche(); }, sig - Date.now());
})();
/* Portada de login (Supabase Auth con Google, `auth.js`). Sin sesión se ve la portada; con #login en la dirección también (para probarla). */
const errLogin = procesarRetorno();
const loginEl = $('#login');
function mostrarLogin() { loginEl.hidden = haySesion() && location.hash !== '#login'; }
$('#login-google').addEventListener('click', iniciarGoogle);
addEventListener('hashchange', mostrarLogin);
mostrarLogin();
/* Cada cuenta de Google tiene sus propios datos en este teléfono: si entra otra, se vacía lo de la anterior (sigue en la nube) para no
   mezclar pagos ni la lista de «borrados» de una cuenta con los de otra. La primera vez con esta versión solo se descarta la lista
   vieja de borrados (la nube trae la buena). */
async function verificarCuenta() {
  const u = usuario();
  if (!u) return;
  const yo = u.email.toLowerCase(), antes = lsGet('finanzas_cuenta');
  lsSet('finanzas_cuenta', yo);
  if (antes === yo) return;
  try { localStorage.removeItem('finanzas_borrados'); } catch (e) { /* sin almacenamiento */ }
  if (!antes) return;
  try { ['finanzas_sync', KEY_PERSONAS, 'finanzas_quien', 'finanzas_provision'].forEach(k => localStorage.removeItem(k)); } catch (e) { /* sin almacenamiento */ }
  aplicarPersonas({});
  await dbBatch({ movimientos: { clear: true }, metas: { clear: true } });
  movimientos = []; metas = [];
  render();
}
await verificarCuenta();
renovar();
setTimeout(revisarInvitaciones, 1500);
refrescarPersonas();
if (errLogin) toast('No se pudo iniciar sesión: ' + errLogin);
/* Tema por horario (v319): sin activar, el tema sigue al teléfono (claro/oscuro automático). Con «Cambio por horario» el tema es oscuro entre «Oscuro desde» y «Claro desde»
   y claro el resto del día. Como el CSS usa `@media (prefers-color-scheme: light)`, se fuerza cambiando el texto de esas reglas: `all` = claro, `not all` = oscuro,
   el original = automático. */
const TEMA_KEY = 'finanzas_tema_horario';
const TEMA_BASE = { on: false, oscuro: '19:00', claro: '06:00' };
function temaCfg() {
  try { return { ...TEMA_BASE, ...JSON.parse(localStorage.getItem(TEMA_KEY)) }; } catch (e) { return { ...TEMA_BASE }; }
}
function temaGuardar(patch) { try { localStorage.setItem(TEMA_KEY, JSON.stringify({ ...temaCfg(), ...patch })); } catch (e) { /* sin almacenamiento */ } aplicarTema(); }
function temaOscuroAhora(c, d = new Date()) {
  const min = s => { const [h, m] = String(s).split(':').map(Number); return (h || 0) * 60 + (m || 0); };
  const n = d.getHours() * 60 + d.getMinutes(), osc = min(c.oscuro), cla = min(c.claro);
  return osc === cla ? false : osc < cla ? n >= osc && n < cla : n >= osc || n < cla;
}
const temaOriginal = new WeakMap();
function aplicarTema() {
  const c = temaCfg(), modo = c.on ? (temaOscuroAhora(c) ? 'dark' : 'light') : 'auto';
  for (const sh of document.styleSheets) {
    let reglas; try { reglas = sh.cssRules; } catch (e) { continue; }
    for (const r of reglas) {
      if (r.type !== CSSRule.MEDIA_RULE) continue;
      if (!temaOriginal.has(r)) temaOriginal.set(r, r.media.mediaText);
      const orig = temaOriginal.get(r);
      if (/prefers-color-scheme:\s*light/.test(orig)) r.media.mediaText = modo === 'auto' ? orig : modo === 'dark' ? 'not all' : 'all';
    }
  }
  document.querySelectorAll('meta[name="theme-color"]').forEach(m => { if (!m.dataset.orig) m.dataset.orig = m.content; m.content = modo === 'auto' ? m.dataset.orig : modo === 'dark' ? '#0C0C10' : '#F4F4EF'; });
}
function temaHTML() {
  const c = temaCfg();
  return `<div class="aj-grp aj-tema"><label class="aj-sw" for="tema-on"><span><b>Cambio por horario</b><small>${c.on ? 'Oscuro y claro a las horas que elijas' : 'Apagado: sigue el ajuste del teléfono'}</small></span><input type="checkbox" class="switch" id="tema-on" role="switch"${c.on ? ' checked' : ''}></label>${c.on ? `<div class="aj-hrs"><label for="tema-osc"><span>Oscuro desde</span><input type="time" id="tema-osc" value="${c.oscuro}"></label><label for="tema-cla"><span>Claro desde</span><input type="time" id="tema-cla" value="${c.claro}"></label></div>` : ''}</div>`;
}
aplicarTema();
setInterval(aplicarTema, 30000);
document.addEventListener('visibilitychange', () => { if (!document.hidden) aplicarTema(); });
$('#perfil').addEventListener('change', e => {
  const t = e.target;
  if (t.id === 'tema-on') { temaGuardar({ on: t.checked }); renderPerfil(); }
  else if ((t.id === 'tema-osc' || t.id === 'tema-cla') && t.value) temaGuardar(t.id === 'tema-osc' ? { oscuro: t.value } : { claro: t.value });
});
$('#app-ver').textContent = `Finanzas ${APP_VERSION}`;
/* Todo lo que se deja en pantalla se guarda y se recupera al recargar: mes, mosaicos encendidos, formato de la tabla, calendario contraído, días abiertos, día elegido y posición del scroll. */
const KEY_UI = 'finanzas_ui', KEY_SCROLL = 'finanzas_scroll';
function uiGuardar() {
  lsSet(KEY_UI, JSON.stringify({ month: state.month, provF: state.provF, provCorto: state.provCorto, provPrev: !!state.provPrev, abiertos: [...provAbierto], mes: provIniciado, calDia: state.calDia, conceptosTodos: !!state.conceptosTodos }));
}
(function uiRestaurar() {
  let u; try { u = JSON.parse(lsGet(KEY_UI)); } catch (e) { u = null; }
  if (!u || typeof u !== 'object') return;
  if (u.month && Number.isInteger(u.month.year) && Number.isInteger(u.month.month) && u.month.month >= 0 && u.month.month < 12) state.month = { year: u.month.year, month: u.month.month };
  if (Array.isArray(u.provF)) state.provF = u.provF.filter(x => ['pagado', 'porvencer', 'ya'].includes(x));
  state.provCorto = !!u.provCorto; state.provPrev = !!u.provPrev; state.conceptosTodos = !!u.conceptosTodos;
  if (Array.isArray(u.abiertos) && typeof u.mes === 'string') { provIniciado = u.mes; u.abiertos.filter(x => /^d:\d+$/.test(x)).forEach(x => provAbierto.add(x)); }
})();
await absorberPlanes();
render();
(function restaurarScroll() {
  let sc; try { sc = JSON.parse(lsGet(KEY_SCROLL)); } catch (e) { sc = null; }
  const y = sc && sc.v === state.view ? Number(sc.y) || 0 : 0;
  if (y > 0) { requestAnimationFrame(() => window.scrollTo(0, y)); setTimeout(() => window.scrollTo(0, y), 250); }
  let t; addEventListener('scroll', () => { clearTimeout(t); t = setTimeout(() => lsSet(KEY_SCROLL, JSON.stringify({ v: state.view, y: Math.round(window.scrollY) })), 150); }, { passive: true });
})();
if (!dbOk) toast('No se pudo abrir el almacenamiento de este dispositivo');

/* Enlaces desde Inicio y el buscador: finanzas/#gasto-ID (o #meta-ID, de los planes viejos) abren ese pago. */
const deep = location.hash.match(/^#(?:gasto|meta)-(.+)$/);
if (deep) {
  history.replaceState(null, '', location.pathname);
  const id = decodeURIComponent(deep[1]);
  if (movimientos.some(m => m.id === id)) openDetail(id);
}
