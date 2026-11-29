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
