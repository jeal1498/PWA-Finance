# memory.md — Memoria del repo (PWA-Finance)

Enlazada desde `CLAUDE.md`. Aquí van las instrucciones y bitácoras que deben persistir entre sesiones. **El repo es público: nada de correos, pagos ni saldos personales.** Esto aplica al hogar de la cuenta que indique el usuario; nunca mezclar hogares.

## Combustible (GLP, Didi)
- Rendimiento supuesto: 8 km/L (se corrige con la bitácora). Meta: gas ≤ 25 % de lo generado (tope 30 % en días flojos).
- **Cada vez que el usuario reporte un pago de combustible**, preguntar odómetro, precio por litro y litros; agregar el renglón de abajo y responder km recorridos, km/L y costo por km contra la carga anterior. Registrar el pago en la app como «Combustible», categoría «🚗 Transporte», pagado, con el importe **redondeado** (copia de la nube del hogar, `copias`).
- **Al cierre de cada turno**, con lo generado: carga = 20–25 % de lo generado, sin pasar de los litros que necesita el siguiente turno (km esperados ÷ km/L); el resto se aparta para pagos. Responder corto: litros, monto y cuánto queda para apartar.
- Rendimiento real = (odómetro de la carga siguiente − odómetro de esta) ÷ litros de la carga siguiente (mismo nivel de llenado).

### Bitácora de cargas
| Fecha | Odómetro | Litros | $/L | Total (redondeado) |
|---|---|---|---|---|
| 2026-11-29 | 94316 | 16 | 12.11 | 194 |

## Dónde dispersar lo que sobra
- Cuando el usuario diga cuánto dinero le sobró (después del gas), **sugerir a qué pagos mandarlo, con lógica**, mirando sus pagos pendientes (copia de la nube del hogar). No esperar que cubra todo: a veces trabaja pocas horas.
- **Orden elegido por el usuario (29-nov-2026): de menor a mayor monto pendiente** (bola de nieve: cerrar primero los pagos chicos). Reemplaza al orden por costo de atrasarse; usarlo siempre al sugerir. **Siempre se priorizan los próximos pagos**: lo que vence hoy o en los próximos días va antes que lo atrasado de meses anteriores, y entre ellos el más chico primero. Con lo que sobra, cubrir completos los más chicos en ese orden y abonar el sobrante al siguiente.
- Responder corto: a quién y cuánto, y qué queda para el siguiente turno. Registrar como abonado en la app solo si el usuario confirma cuáles pagó.

## Metas y cálculos
- Meta diaria del usuario: **$1,620 netos** (apartado diario, lun–sáb). Bruto necesario = neto ÷ (1 − % de gas); con gas a 25 % son ~$2,160.
- «Lo generado» = lo que le sobra después de cargar + lo que gastó en gas (ej.: sobraron $600 tras $194 de gas → generó $794). Cuando el usuario cuente su dinero al final del turno, sumar el gas para obtener lo generado; no asumir cifras.
- Si al dispersar el dinero ya no queda para un pago, el faltante es el pago completo (no restar lo que se fue a otros).
- Ritmo: preguntar o estimar las horas del turno para calcular $/hora y cuánto falta para la meta.

### Bitácora de turnos
| Fecha | Horas | Generado | Gas | % gas |
|---|---|---|---|---|
| 2026-11-29 | ~3 | 794 | 194 | 24 % |
