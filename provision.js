/* Provisión: el apartado diario por concepto lo calcula la app (`calcularPlan()`); aquí solo se guardan, en localStorage de este teléfono
   (`finanzas_provision`), las marcas de «ya aparté» (cada una apunta al abono `t` que se registró en el pago) y los montos que se cambiaron a mano.
   Lógica pura, sin DOM; sin datos personales. */
const KEY = 'finanzas_provision';
const r2 = n => Math.round(n * 100) / 100;
export const montoDe = v => { const n = parseFloat(String(v).replace(',', '.')); return Number.isFinite(n) && n > 0 ? Math.ceil(r2(n)) : 0; };

const vacio = () => ({ marcas: {}, montos: {} });
export function cargar() {
  try {
    const d = JSON.parse(localStorage.getItem(KEY));
    if (d && typeof d === 'object') return { marcas: d.marcas || {}, montos: d.montos || {} };
  } catch (e) { /* sin almacenamiento o dato dañado */ }
  return vacio();
}
export function guardar(d) { try { localStorage.setItem(KEY, JSON.stringify(d)); return true; } catch (e) { return false; } }
export const mesKey = (y, m) => `${y}-${String(m + 1).padStart(2, '0')}`;
const kk = (dia, id) => dia + '|' + id;

/* Marca de un concepto en un día: {t, monto} (t = marca de tiempo del abono registrado) o null. */
export const marca = (d, k, dia, id) => { const x = d.marcas[k] && d.marcas[k][kk(dia, id)]; return x && typeof x === 'object' ? x : null; };
export function ponerMarca(d, k, dia, id, x) {
  const m = (d.marcas[k] ||= {});
  if (x) m[kk(dia, id)] = x; else delete m[kk(dia, id)];
}
/* Todas las marcas de un mes: [{dia, id, t, monto}]. */
export const marcasDe = (d, k) => Object.entries(d.marcas[k] || {}).filter(([, x]) => x && typeof x === 'object').map(([key, x]) => { const i = key.indexOf('|'); return { dia: +key.slice(0, i), id: key.slice(i + 1), t: x.t, monto: x.monto }; });

/* Montos cambiados a mano (día + pago). */
export const montoManual = (d, k, dia, id) => (d.montos[k] && d.montos[k][kk(dia, id)]) || 0;
export function ponerMonto(d, k, dia, id, v) {
  const n = montoDe(v), m = (d.montos[k] ||= {});
  if (n) m[kk(dia, id)] = n; else delete m[kk(dia, id)];
}
