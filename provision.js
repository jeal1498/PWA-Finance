/* Provisión: sobres por día del mes y apartados «provisionales». Lógica pura, sin DOM.
   Se guarda en localStorage de este teléfono (`finanzas_provision`); no lleva datos personales por defecto. */
const KEY = 'finanzas_provision';
export const META_DEFECTO = 1620;
const r2 = n => Math.round(n * 100) / 100;
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const num = v => { const n = parseFloat(String(v).replace(',', '.')); return Number.isFinite(n) && n > 0 ? r2(n) : 0; };

const vacio = () => ({ meta: META_DEFECTO, meses: {}, plantilla: null, prov: [] });
export function cargar() {
  try {
    const d = JSON.parse(localStorage.getItem(KEY));
    if (d && typeof d === 'object') return { ...vacio(), ...d, meses: d.meses || {}, prov: Array.isArray(d.prov) ? d.prov : [] };
  } catch (e) { /* sin almacenamiento o dato dañado */ }
  return vacio();
}
export function guardar(d) { try { localStorage.setItem(KEY, JSON.stringify(d)); return true; } catch (e) { return false; } }

export const mesKey = (y, m) => `${y}-${String(m + 1).padStart(2, '0')}`;
export const metaDe = (d, k) => (d.meses[k] && d.meses[k].meta > 0 ? d.meses[k].meta : d.meta);
export function ponerMeta(d, k, v) { const n = num(v); (d.meses[k] ||= { dias: {} }).meta = n || d.meta; return d; }

export const sobre = (t = '', m = 0) => ({ id: uid(), t, m: r2(m), ok: false });
/* Sobres de un día: los suyos, o la plantilla (si no hay, un solo sobre con la meta). Sin guardar hasta que se edita. */
export function sobresDe(d, k, dia) {
  const dias = d.meses[k] && d.meses[k].dias;
  if (dias && dias[dia]) return dias[dia];
  const base = d.plantilla && d.plantilla.length ? d.plantilla : [{ t: 'Sobre 1', m: metaDe(d, k) }];
  /* Ids fijos mientras el día no se edita, para que lo que se ve y lo que se guarda coincidan. */
  return base.map((s, i) => ({ ...sobre(s.t, s.m), id: `d${dia}_${i}` }));
}
/* Devuelve la lista editable del día (la crea desde la plantilla la primera vez). */
export function lista(d, k, dia) {
  const mes = (d.meses[k] ||= { dias: {} });
  mes.dias ||= {};
  return (mes.dias[dia] ||= sobresDe(d, k, dia));
}
export const total = l => r2(l.reduce((t, s) => t + (s.m || 0), 0));
export const marcado = l => r2(l.filter(s => s.ok).reduce((t, s) => t + (s.m || 0), 0));
/* Cuadre: 0 = cuadra; positivo = faltan; negativo = sobran. */
export const cuadre = (l, meta) => r2(meta - total(l));
export const montoDe = num;

export function copiarATodos(d, k, dia, dias) {
  const l = lista(d, k, dia);
  d.plantilla = l.map(s => ({ t: s.t, m: s.m }));
  const mes = d.meses[k];
  for (let i = 1; i <= dias; i++) if (i !== dia) mes.dias[i] = d.plantilla.map(s => sobre(s.t, s.m));
  return d;
}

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
