/* Provisión: apartado diario por concepto (lo calcula la app a partir de los pagos pendientes), sobres extra por día
   y apartados «provisionales». Lógica pura, sin DOM. Se guarda en localStorage de este teléfono (`finanzas_provision`):
   solo las marcas de «ya aparté», los sobres extra y los provisionales; no lleva datos personales por defecto. */
const KEY = 'finanzas_provision';
const r2 = n => Math.round(n * 100) / 100;
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
export const montoDe = v => { const n = parseFloat(String(v).replace(',', '.')); return Number.isFinite(n) && n > 0 ? r2(n) : 0; };

const vacio = () => ({ meses: {}, marcas: {}, prov: [] });
export function cargar() {
  try {
    const d = JSON.parse(localStorage.getItem(KEY));
    if (d && typeof d === 'object') return { ...vacio(), ...d, meses: d.meses || {}, marcas: d.marcas || {}, prov: Array.isArray(d.prov) ? d.prov : [] };
  } catch (e) { /* sin almacenamiento o dato dañado */ }
  return vacio();
}
export function guardar(d) { try { localStorage.setItem(KEY, JSON.stringify(d)); return true; } catch (e) { return false; } }
export const mesKey = (y, m) => `${y}-${String(m + 1).padStart(2, '0')}`;

/* Reparto de un pago pendiente entre sus días de apartado: partes enteras hacia arriba, la última lleva lo que falte. */
export function repartir(pendiente, dias) {
  let acc = 0;
  return dias.map((d, i) => {
    const s = i === dias.length - 1 ? r2(pendiente - acc) : Math.min(r2(pendiente - acc), Math.ceil(pendiente / dias.length));
    acc = r2(acc + s);
    return { dia: d, parte: Math.max(0, s) };
  });
}

/* Marcas de los conceptos: «<día>|<id del pago>». */
export const marcada = (d, k, dia, id) => !!(d.marcas[k] && d.marcas[k][dia + '|' + id]);
export function marcar(d, k, dia, id, on) {
  const m = (d.marcas[k] ||= {}), key = dia + '|' + id;
  if (on) m[key] = 1; else delete m[key];
}

/* Sobres extra de un día (los que se agregan a mano). */
export const sobre = (t = '', m = 0) => ({ id: uid(), t, m: r2(m), ok: false });
export const sobresDe = (d, k, dia) => (d.meses[k] && d.meses[k].dias && d.meses[k].dias[dia]) || [];
export function lista(d, k, dia) {
  const mes = (d.meses[k] ||= { dias: {} });
  mes.dias ||= {};
  return (mes.dias[dia] ||= []);
}
export const total = l => r2(l.reduce((t, s) => t + (s.m || 0), 0));
export const marcado = l => r2(l.filter(s => s.ok).reduce((t, s) => t + (s.m || 0), 0));

/* Provisionales: grupos {id, t, items:[sobre]}. */
export const nuevoProv = t => ({ id: uid(), t: t || 'Provisional', items: [] });
export function moverADia(d, k, grupoId, dia) {
  const g = d.prov.find(x => x.id === grupoId);
  if (!g || !g.items.length) return 0;
  const l = lista(d, k, dia), n = g.items.length;
  g.items.forEach(s => l.push({ ...s, id: uid() }));
  g.items = [];
  return n;
}
