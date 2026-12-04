# memory.md — Memoria del repo (PWA-Finance)

Enlazada desde `CLAUDE.md`. Aquí van las instrucciones y bitácoras que deben persistir entre sesiones. **El repo es público: nada de correos, pagos ni saldos personales.** Esto aplica al hogar de la cuenta que indique el usuario; nunca mezclar hogares.

## Combustible (GLP, Didi)
- Rendimiento supuesto: 8 km/L (se corrige con la bitácora). Meta: gas ≤ 25 % de lo generado (tope 30 % en días flojos).
- **Cada vez que el usuario reporte un pago de combustible**, preguntar odómetro, precio por litro y litros; agregar el renglón de abajo y responder km recorridos, km/L y costo por km contra la carga anterior. Registrar la carga en la app como **abono al pago «Gas $300/Mant $200» del día** (ver abajo), con el importe **redondeado** (copia de la nube del hogar, `copias`); ver «Pagos mensuales».
- **Al cierre de cada turno**, con lo generado: carga = 20–25 % de lo generado, sin pasar de los litros que necesita el siguiente turno (km esperados ÷ km/L); el resto se aparta para pagos. Responder corto: litros, monto y cuánto queda para apartar.
- Rendimiento real = (odómetro de la carga siguiente − odómetro de esta) ÷ litros de la carga siguiente (mismo nivel de llenado).

### Bitácora de cargas
| Fecha | Odómetro | Litros | $/L | Total (redondeado) |
|---|---|---|---|---|
| 2026-11-29 | 94316 | 16 | 12.11 | 194 |
| 2026-11-30 | 94465 | 25 | 13 | 325 (NO lleno: se detuvo a los 25 L; km/L provisional 149 ÷ 25 = 6.0, no confiable) |
| 2026-12-01 | 94613 | 25 | 13 | 325 (NO lleno; 148 km desde la carga anterior, no confiable) |
| 2026-12-02 | 94740 (asumido: al cierre) | 25 | 13 | 325 (NO lleno; 127 km desde la anterior, no confiable) |
| 2026-12-03 | 94816 (cierre 9 pm) | 25 | 13 | 325 (NO lleno; 76 km desde la anterior, no confiable; generado 690 → gas 47.1 %) |

## Gas $300/Mant $200 (4-dic-2026, antes «Gasto Operativo»; reemplaza los pagos mensuales de abajo)
- Combustible y mantenimiento van **unidos en un pago diario «Gas $300/Mant $200» de $500** (🚗 Transporte), lun–sáb, un pago por día hábil con vencimiento ese día (ids `comb-AAAAMMDD`). Son **$300 de combustible + $200 de mantenimiento**. Nombre corto a propósito: el celular corta los largos.
- Diciembre 2026: 26 pagos, $13,000. Los días 1–3 dic ya llevan abonado $325 de combustible (quedan $175 pendientes cada uno). Sin domingos ni 25-dic.
- Cada carga de GLP se abona al pago del día (las cargas reales son de $325, 25 L). Si el reparto cambia, renombrar los pagos que falten. **Ene–sep 2027 ya creados igual (4-dic-2026)**: 233 pagos diarios de $500, sin domingos ni 1-ene; los pagos mensuales «Combustible/Mantenimiento x N Días» se quitaron (anotados en `borrados`). Para meses después de sep 2027, crear los pagos diarios igual.
- La tabla de General junta estos pagos en un solo renglón «N días» que se abre al tocarlo (v325); el cálculo de Diario/Semanal no cambia.

## Pagos mensuales de combustible y mantenimiento (2-dic-2026; reemplazados por Gas $300/Mant $200)
- De dic 2026 a sep 2027 hay dos pagos por mes, categoría «🚗 Transporte», con vencimiento el **último día hábil** (lun–sáb):
  - **«Combustible»** = $325 × días hábiles del mes (reemplaza a «Combustible 1/3–3/3»).
  - **«Mantenimiento»** = $220 × días hábiles (bolsa intocable; abonar = apartar).
- No son días hábiles: domingos, 25-dic-2026 y 1-ene-2027.
- Base de mantenimiento: ~$1.10/km con ~200 km por día. Desglose diario: afinación y fluidos $70, llantas y frenos $80, reparaciones e imprevistos (incluye equipo GLP) $70.
- Corte semanal: sábado. Si los km reales difieren, ajustar el monto de mantenimiento al cierre del mes.
- Datos móviles: se quedan en su pago mensual «Saldo», sin apartado aparte.

## Dónde dispersar lo que sobra
- Cuando el usuario diga cuánto dinero le sobró (después del gas), **sugerir a qué pagos mandarlo, con lógica**, mirando sus pagos pendientes (copia de la nube del hogar). No esperar que cubra todo: a veces trabaja pocas horas.
- **Orden elegido por el usuario (29-nov-2026): de menor a mayor monto pendiente** (bola de nieve: cerrar primero los pagos chicos). Reemplaza al orden por costo de atrasarse; usarlo siempre al sugerir. **Siempre se priorizan los próximos pagos**: lo que vence hoy o en los próximos días va antes que lo atrasado de meses anteriores, y entre ellos el más chico primero. Con lo que sobra, cubrir completos los más chicos en ese orden y abonar el sobrante al siguiente.
- Responder corto: a quién y cuánto, y qué queda para el siguiente turno. Registrar como abonado en la app solo si el usuario confirma cuáles pagó.

## Metas y cálculos
- **Jornada (30-nov-2026): mínimo 8 h, máximo 10 h; los km no son tope.** Mínimo de cobro del usuario: **$10 por km**. **Precio del GLP: $13/L (actualizado 30-nov-2026)**; gas ≈ $1.63 por km (13 ÷ 8). Generado necesario = $1,600 netos + $1.63 × km (8 h/150 km ≈ $1,830; 10 h/190 km ≈ $1,885). Con $10/km solo se llega a $1,600 netos con ~189 km (~10 h a 19 km/h).
- **Medir km por turno**: anotar odómetro y hora al iniciar y al cerrar; km/h = km ÷ horas. Supuesto inicial 19 km/h; el 30-nov salió ~10 km/h (se corrige con la bitácora).
- Meta diaria del usuario: **$1,620 netos** (apartado diario, lun–sáb). Bruto necesario = neto ÷ (1 − % de gas); con gas a 25 % son ~$2,160.
- «Lo generado» = lo que le sobra después de cargar + lo que gastó en gas (ej.: sobraron $600 tras $194 de gas → generó $794). Cuando el usuario cuente su dinero al final del turno, sumar el gas para obtener lo generado; no asumir cifras.
- Si al dispersar el dinero ya no queda para un pago, el faltante es el pago completo (no restar lo que se fue a otros).
- Ritmo: preguntar o estimar las horas del turno para calcular $/hora y cuánto falta para la meta.

- **Regla vigente desde 3-dic-2026: cuenta DiDi + Uber juntos, parejo para ambas apps** (reemplaza la regla siguiente de «solo DiDi»; el % de gas, apartados y dinero disponible salen del total de las dos).
- **Regla de dinero disponible (30-nov-2026): solo cuenta lo de DiDi** (efectivo en mano + saldo en tarjeta de DiDi); **Uber y viajes por fuera no se cuentan** para calcular gas ni apartados (Uber cobra comisión si lo retira antes del lunes). El 30-nov a las 17:40: efectivo $750 + tarjeta DiDi $714 (ayer y hoy) = $1,464, menos $200 de viaje por fuera = $1,264 de DiDi (hoy $887 + $377 de ayer).

- **Carga al cerrar turno (30-nov-2026; cierre máx. 9 pm, haya o no llegado a la meta):** carga = lo menor entre los litros que necesita el día siguiente (150–190 km ÷ 8 = 19–24 L, $247–$311 a $13/L, menos lo que quede en el tanque) y el 25 % de lo generado en DiDi (objetivo 20 %; 30 % solo en días flojos). Al cerrar, pedir lo generado en DiDi y el nivel del tanque y dar el monto exacto.

- **Tanque GLP: capacidad 60 L; por seguridad lo llenan hasta 57 L (= lleno).** Método del usuario: pedir ~$300 (25 L) y que la bomba corte sola al llegar a 57 L; solo esas cargas «llenas» sirven para el km/L real (anotar odómetro, litros, precio y si cortó solo).

- **Regla de carga (30-nov-2026, decisión del usuario): siempre pide 25 L al cerrar turno, sea día bueno o flojo** (la bomba corta sola al llegar a 57 L). Reemplaza la fórmula 20–25 % / litros que necesita. Ya no calcular el monto de la carga; solo registrar odómetro, litros reales, precio y si cortó solo, y reportar el % de gas del día contra lo generado en DiDi.

### Bitácora de turnos
| Fecha | Horas | Generado | Gas | % gas |
|---|---|---|---|---|
| 2026-11-29 | ~3 | 794 | 194 | 24 % |
| 2026-11-30 | 6:30 → 21:00 (174 km, ~14.5 h con pausas) | 1,198 (DiDi) | 325 cargados (~284 consumidos) | 27 % cargado / ~24 % consumido |
| 2026-12-01 | 6:40 → 20:16 (13 h 36 min, 94495 → 94613 = 118 km) | 1,315 (corregido 3-dic) | 325 | 24.7 % |
| 2026-12-02 | cierre 21:00, 94613 → 94740 = 127 km | 1,315 | 325 | 24.7 % |
| 2026-11-30 | 6:30 → 12:00 (parcial, 5.5 h) | 437 − 50 café = 387 | — | 55 km (94321 → 94376), $70/h, $7.9/km |

Corte 30-nov 17:40 (Cancún): odo 94461 (+140 km desde 94321; +145 desde la carga 94316), generado $1,200 (DiDi 887 + Uber 113 + viaje por fuera 200) ≈ $8.6/km; va a cargar GLP.

Cierre 30-nov: 21:00 con odo 94495 (turno 6:30 → 21:00, 174 km desde 94321; 30 km después de la carga de 94465). Inicio 1-dic: 6:40 am, odo 94495. Generado final DiDi 30-nov: $1,198 (≈ $6.9/km sobre 174 km). No cargó al cerrar. Al iniciar el 1-dic el tanque marca 3/4 puntitos (~43 L), lo que contradice el estimado de 25–31 L: el indicador no es confiable para estimar; solo vale el lleno a 57 L.

Corte 30-nov tras cargar (odo 94465, 25 L, $325): efectivo DiDi $480 + tarjeta DiDi $714 intacta = $1,194 disponible (sin los $200 por fuera). Generado DiDi hoy ≈ $1,142 (1,194 − 377 de ayer + 325 de gas) ≈ $7.9/km sobre ~144 km; gas consumido ≈ $235 (~21 %), carga de $325 = 28 %. Tanque ≈ 29–35 L de 57. Turno aún abierto (cierre máx. 9 pm).

Inicio del turno 30-nov: odo 94321, GLP 2/4 de 57 L (~28 L).

**Km promedio por turno (3-dic-2026):** ~140 km/día (30-nov 174, 1-dic 118, 2-dic 127; 419 km en 3 días), por debajo de los 150–190 km planeados. Zona horaria del usuario: Cancún (UTC−5), usar siempre la fecha local. Inicio 3-dic: 10:00 am, odo 94740.
