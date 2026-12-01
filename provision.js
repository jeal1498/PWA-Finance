/* Provisión: el apartado diario por concepto lo calcula la app (`calcularPlan()`); aquí solo se guardan las marcas de «ya aparté»
   en localStorage de este teléfono (`finanzas_provision`). Lógica pura, sin DOM; sin datos personales. */
const KEY = 'finanzas_provision';

const vacio = () => ({ marcas: {} });
export function cargar() {
  try {
    const d = JSON.parse(localStorage.getItem(KEY));
    if (d && typeof d === 'object') return { marcas: d.marcas || {} };
  } catch (e) { /* sin almacenamiento o dato dañado */ }
  return vacio();
}
export function guardar(d) { try { localStorage.setItem(KEY, JSON.stringify(d)); return true; } catch (e) { return false; } }
export const mesKey = (y, m) => `${y}-${String(m + 1).padStart(2, '0')}`;

/* Marcas de los conceptos: «<día>|<id del pago>». */
export const marcada = (d, k, dia, id) => !!(d.marcas[k] && d.marcas[k][dia + '|' + id]);
export function marcar(d, k, dia, id, on) {
  const m = (d.marcas[k] ||= {}), key = dia + '|' + id;
  if (on) m[key] = 1; else delete m[key];
}
